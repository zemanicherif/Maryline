import { randomUUID } from 'node:crypto'
import {
  getWhatsAppCustomerServiceWindow,
  getWhatsAppMonthStart,
  getWhatsAppQuotaState,
} from './whatsapp-rules'

const SERVICE_MESSAGE_LIMIT = 1000
const MAX_INCOMING_AUDIO_BYTES = 20 * 1024 * 1024

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !serviceKey) {
    throw new Error('Configure SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY pour activer WhatsApp.')
  }
  return { url: url.replace(/\/+$/, ''), serviceKey }
}

function getWhatsAppConfig() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim()
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  if (!token || !phoneNumberId) {
    throw new Error('Configure WHATSAPP_ACCESS_TOKEN et WHATSAPP_PHONE_NUMBER_ID.')
  }
  const version = process.env.WHATSAPP_API_VERSION?.trim() || 'v27.0'
  if (!/^v\d+\.\d+$/.test(version)) {
    throw new Error('WHATSAPP_API_VERSION doit avoir le format v27.0.')
  }
  return {
    token,
    phoneNumberId,
    version,
    graphUrl: `https://graph.facebook.com/${version}`,
  }
}

function tableUrl(config, table, params = {}) {
  const query = new URLSearchParams(params)
  const suffix = query.size ? `?${query}` : ''
  return `${config.url}/rest/v1/${table}${suffix}`
}

async function supabaseTableRequest(table, method, params = {}, body, prefer) {
  const config = getSupabaseConfig()
  const response = await fetch(tableUrl(config, table, params), {
    method,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: 'no-store',
  })

  if (!response.ok) {
    const detail = await response.text()
    const error = new Error(`Supabase ${method} ${table} a échoué (${response.status}): ${detail.slice(0, 250)}`)
    error.status = response.status
    throw error
  }

  if (response.status === 204) return []
  const text = await response.text()
  return text ? JSON.parse(text) : []
}

async function getExistingWhatsAppMessage(messageId) {
  const rows = await supabaseTableRequest('whatsapp_messages', 'GET', {
    select: 'id',
    whatsapp_message_id: `eq.${messageId}`,
    limit: '1',
  })
  return rows[0] || null
}

async function upsertWhatsAppCustomer({ senderId, phone, name, lastInboundAt }) {
  const rows = await supabaseTableRequest(
    'whatsapp_customers',
    'POST',
    { on_conflict: 'whatsapp_user_id' },
    {
      whatsapp_user_id: senderId,
      phone_number: phone || null,
      name: name || phone || senderId,
      whatsapp_opted_in: true,
      opted_in_at: new Date().toISOString(),
      last_inbound_at: lastInboundAt,
      updated_at: new Date().toISOString(),
    },
    'resolution=merge-duplicates,return=representation'
  )
  if (!rows[0]) throw new Error('Supabase n’a pas retourné le contact WhatsApp créé ou actualisé.')
  return rows[0]
}

async function downloadAndStoreWhatsAppAudio(mediaId, customerId, phoneNumberId) {
  const { token, graphUrl } = getWhatsAppConfig()
  const metadataUrl = new URL(`${graphUrl}/${encodeURIComponent(mediaId)}`)
  if (phoneNumberId) metadataUrl.searchParams.set('phone_number_id', phoneNumberId)

  const metadataResponse = await fetch(metadataUrl, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!metadataResponse.ok) {
    throw new Error(`Meta n’a pas pu fournir le lien du vocal (${metadataResponse.status}).`)
  }
  const metadata = await metadataResponse.json()
  if (!metadata.url) throw new Error('Meta n’a pas retourné de lien pour le vocal reçu.')

  const audioResponse = await fetch(metadata.url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!audioResponse.ok) throw new Error(`Meta n’a pas pu télécharger le vocal (${audioResponse.status}).`)

  const contentLength = Number(audioResponse.headers.get('content-length') || 0)
  if (contentLength > MAX_INCOMING_AUDIO_BYTES) {
    throw new Error('Le vocal reçu dépasse la taille maximale de stockage (20 Mo).')
  }
  const bytes = Buffer.from(await audioResponse.arrayBuffer())
  if (!bytes.length || bytes.length > MAX_INCOMING_AUDIO_BYTES) {
    throw new Error('Le vocal reçu est vide ou dépasse la taille maximale de stockage (20 Mo).')
  }

  const mimeType = String(metadata.mime_type || audioResponse.headers.get('content-type') || 'application/octet-stream')
    .split(';')[0]
    .toLowerCase()
  const extension = mimeType === 'audio/ogg' ? 'ogg'
    : mimeType === 'audio/mpeg' ? 'mp3'
      : mimeType === 'audio/mp4' ? 'm4a'
        : mimeType === 'audio/aac' ? 'aac'
          : mimeType === 'audio/amr' ? 'amr'
            : 'audio'
  const objectPath = `${customerId}/${randomUUID()}.${extension}`
  const config = getSupabaseConfig()
  const storageUrl = `${config.url}/storage/v1/object/maryline-whatsapp-media/${objectPath
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`
  const uploadResponse = await fetch(storageUrl, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': mimeType,
      'x-upsert': 'false',
      'cache-control': '3600',
    },
    body: bytes,
    cache: 'no-store',
  })
  if (!uploadResponse.ok) {
    const detail = await uploadResponse.text()
    throw new Error(`Le vocal n’a pas pu être stocké dans Supabase (${uploadResponse.status}): ${detail.slice(0, 200)}`)
  }
  return { objectPath, mimeType, bytes: bytes.length }
}

function messageText(message) {
  if (message.type === 'text') return String(message.text?.body || '')
  if (message.type === 'audio') return 'Message vocal WhatsApp'
  if (message.type === 'image') return message.image?.caption || 'Image reçue sur WhatsApp'
  if (message.type === 'document') return message.document?.caption || message.document?.filename || 'Document reçu sur WhatsApp'
  if (message.type === 'video') return message.video?.caption || 'Vidéo reçue sur WhatsApp'
  if (message.type === 'location') return 'Position reçue sur WhatsApp'
  return `Message WhatsApp (${String(message.type || 'inconnu')})`
}

function storedMessageType(type) {
  const supported = new Set(['text', 'audio', 'document', 'image', 'video', 'location'])
  return supported.has(type) ? type : 'unknown'
}

async function persistInboundMessage({ message, contact, senderId, phoneNumberId }) {
  if (await getExistingWhatsAppMessage(message.id)) return

  const timestamp = new Date(Number(message.timestamp) * 1000).toISOString()
  const phone = String(message.from || contact?.wa_id || '').trim()
  const customer = await upsertWhatsAppCustomer({
    senderId,
    phone,
    name: String(contact?.profile?.name || '').trim(),
    lastInboundAt: timestamp,
  })

  let audio = null
  if (message.type === 'audio' && message.audio?.id) {
    audio = await downloadAndStoreWhatsAppAudio(message.audio.id, customer.id, phoneNumberId)
  }

  await supabaseTableRequest(
    'whatsapp_messages',
    'POST',
    { on_conflict: 'whatsapp_message_id' },
    {
      customer_id: customer.id,
      whatsapp_message_id: message.id,
      direction: 'inbound',
      type: storedMessageType(String(message.type || 'unknown')),
      body: messageText(message),
      media_path: audio?.objectPath || null,
      mime_type: audio?.mimeType || message.audio?.mime_type || null,
      media_bytes: audio?.bytes || null,
      status: 'received',
      created_at: timestamp,
    },
    'resolution=ignore-duplicates,return=minimal'
  )
}

async function persistMessageStatus(status) {
  const patch = {
    status: String(status.status),
    status_updated_at: status.timestamp
      ? new Date(Number(status.timestamp) * 1000).toISOString()
      : new Date().toISOString(),
  }
  if (status.errors?.length) {
    patch.error_code = String(status.errors[0].code || '')
    patch.error_message = String(status.errors[0].title || status.errors[0].message || '')
  }
  await supabaseTableRequest(
    'whatsapp_messages',
    'PATCH',
    { whatsapp_message_id: `eq.${status.id}` },
    patch,
    'return=minimal'
  )
}

export async function persistWhatsAppWebhookEvents({ messages = [], statuses = [] }) {
  for (const message of messages) {
    await persistInboundMessage(message)
  }
  for (const status of statuses) {
    await persistMessageStatus(status)
  }
}

export async function getWhatsAppCustomers() {
  return supabaseTableRequest('whatsapp_customers', 'GET', {
    select: '*',
    order: 'updated_at.desc',
    limit: '500',
  })
}

export async function getWhatsAppCustomer(customerId) {
  const rows = await supabaseTableRequest('whatsapp_customers', 'GET', {
    select: '*',
    id: `eq.${customerId}`,
    limit: '1',
  })
  return rows[0] || null
}

export async function createWhatsAppCustomer({
  name,
  phoneNumber,
  optedIn,
  assignedAgentId = null,
  assignedAgentName = null,
}) {
  const cleanPhone = String(phoneNumber || '').replace(/[^\d]/g, '')
  if (!/^[1-9]\d{6,14}$/.test(cleanPhone)) {
    throw new Error('Saisis un numéro WhatsApp international avec son indicatif, par exemple 2250700000000.')
  }
  if (optedIn !== true) {
    throw new Error('Confirme que cette personne a accepté de recevoir des messages WhatsApp.')
  }

  const nowIso = new Date().toISOString()
  const cleanAgentId = String(assignedAgentId || '').trim().toLowerCase() || null
  const cleanAgentName = cleanAgentId ? (String(assignedAgentName || '').trim() || cleanAgentId) : null

  const rows = await supabaseTableRequest(
    'whatsapp_customers',
    'POST',
    { on_conflict: 'whatsapp_user_id' },
    {
      whatsapp_user_id: cleanPhone,
      phone_number: cleanPhone,
      name: String(name || '').trim() || cleanPhone,
      whatsapp_opted_in: true,
      opted_in_at: nowIso,
      assigned_agent_id: cleanAgentId,
      assigned_agent_name: cleanAgentName,
      assigned_at: cleanAgentId ? nowIso : null,
      updated_at: nowIso,
    },
    'resolution=merge-duplicates,return=representation'
  )
  if (!rows[0]) throw new Error('Supabase n’a pas retourné le contact créé ou actualisé.')
  return rows[0]
}

export async function assignWhatsAppCustomer({ customerId, agentId = null, agentName = null }) {
  const cleanCustomerId = String(customerId || '').trim()
  if (!cleanCustomerId) throw new Error('Identifiant client WhatsApp requis.')
  const cleanAgentId = String(agentId || '').trim().toLowerCase() || null
  const cleanAgentName = cleanAgentId ? (String(agentName || '').trim() || cleanAgentId) : null
  const nowIso = new Date().toISOString()

  const rows = await supabaseTableRequest(
    'whatsapp_customers',
    'PATCH',
    { id: `eq.${cleanCustomerId}`, select: '*' },
    {
      assigned_agent_id: cleanAgentId,
      assigned_agent_name: cleanAgentName,
      assigned_at: cleanAgentId ? nowIso : null,
    },
    'return=representation'
  )
  if (!rows[0]) {
    const error = new Error('Le client WhatsApp sélectionné est introuvable.')
    error.status = 404
    throw error
  }
  return rows[0]
}

export async function getWhatsAppMessages(customerId) {
  return supabaseTableRequest('whatsapp_messages', 'GET', {
    select: '*',
    customer_id: `eq.${customerId}`,
    order: 'created_at.asc',
    limit: '500',
  })
}

export async function getWhatsAppMessageMedia(messageId) {
  const rows = await supabaseTableRequest('whatsapp_messages', 'GET', {
    select: 'media_path,mime_type',
    id: `eq.${messageId}`,
    limit: '1',
  })
  const objectPath = String(rows[0]?.media_path || '')
  if (!objectPath || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]+$/i.test(objectPath)) return null

  const config = getSupabaseConfig()
  const objectUrl = `${config.url}/storage/v1/object/maryline-whatsapp-media/${objectPath
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`
  const response = await fetch(objectUrl, {
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
    },
    cache: 'no-store',
  })
  if (!response.ok) {
    const detail = await response.text()
    const error = new Error(`Impossible de récupérer le vocal WhatsApp (${response.status}): ${detail.slice(0, 200)}`)
    error.status = response.status
    throw error
  }
  return {
    bytes: Buffer.from(await response.arrayBuffer()),
    mimeType: rows[0].mime_type || response.headers.get('content-type')?.split(';')[0] || 'application/octet-stream',
  }
}

export async function getWhatsAppUsage() {
  const { phoneNumberId } = getWhatsAppConfig()
  const monthStart = getWhatsAppMonthStart()
  const rows = await supabaseTableRequest('whatsapp_monthly_usage', 'GET', {
    select: 'message_count',
    phone_number_id: `eq.${phoneNumberId}`,
    month_start: `eq.${monthStart}`,
    limit: '1',
  })
  return { monthStart, ...getWhatsAppQuotaState(rows[0]?.message_count || 0) }
}

export async function getWhatsAppOrders(customerId) {
  const params = {
    select: '*',
    order: 'created_at.desc',
    limit: '200',
  }
  if (customerId) params.customer_id = `eq.${customerId}`
  return supabaseTableRequest('whatsapp_orders', 'GET', params)
}

export async function createWhatsAppOrder(data) {
  const customer = await getWhatsAppCustomer(data.customerId)
  if (!customer) throw new Error('Le client WhatsApp sélectionné est introuvable.')

  const totalAmount = Number(data.totalAmount)
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw new Error('Le montant de la commande doit être un nombre positif ou nul.')
  }
  const items = Array.isArray(data.items) ? data.items.slice(0, 100) : []
  const rows = await supabaseTableRequest(
    'whatsapp_orders',
    'POST',
    {},
    {
      customer_id: customer.id,
      order_number: `WA-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      status: 'pending',
      items,
      total_amount: totalAmount,
      currency: String(data.currency || 'XOF').slice(0, 3).toUpperCase(),
      notes: String(data.notes || '').trim().slice(0, 2000),
    },
    'return=representation'
  )
  if (!rows[0]) throw new Error('Supabase n’a pas retourné la commande créée.')
  return rows[0]
}

export async function updateWhatsAppOrderStatus(orderId, status) {
  const allowedStatuses = ['pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled']
  if (!allowedStatuses.includes(status)) throw new Error('Le statut de cette commande est invalide.')
  const rows = await supabaseTableRequest(
    'whatsapp_orders',
    'PATCH',
    { id: `eq.${orderId}`, select: '*' },
    { status, updated_at: new Date().toISOString() },
    'return=representation'
  )
  return rows[0] || null
}

export async function getWhatsAppScheduledMessages(customerId) {
  const params = {
    select: '*',
    order: 'scheduled_for.asc',
    limit: '200',
  }
  if (customerId) params.customer_id = `eq.${customerId}`
  return supabaseTableRequest('whatsapp_scheduled_messages', 'GET', params)
}

export async function createWhatsAppScheduledMessage({ customerId, body, scheduledFor, memberId, audio = null }) {
  const customer = await getWhatsAppCustomer(customerId)
  if (!customer) throw new Error('Le client WhatsApp sélectionné est introuvable.')

  const messageBody = String(body || '').trim()
  if ((!messageBody && !audio) || (messageBody && messageBody.length > 4096)) {
    throw new Error('Le message programmé doit contenir du texte ou un vocal valide.')
  }
  const scheduleTime = new Date(scheduledFor).getTime()
  const serviceWindow = getWhatsAppCustomerServiceWindow(customer.last_inbound_at)
  if (!serviceWindow.open || !Number.isFinite(scheduleTime) || scheduleTime <= Date.now()) {
    throw new Error('Choisis une heure future pendant la fenêtre client de 24 h.')
  }
  if (scheduleTime >= new Date(serviceWindow.closesAt).getTime()) {
    throw new Error('Cette heure dépasse la fenêtre de 24 h. Le message ne peut pas être programmé.')
  }

  let mediaPath = null
  let mimeType = null
  let mediaBytes = null
  let duration = null

  if (audio && audio.bytes && audio.bytes.length) {
    mediaPath = await uploadOutgoingAudioToStorage(customer.id, audio.bytes, audio.mimeType, audio.fileName)
    mimeType = audio.mimeType
    mediaBytes = audio.bytes.length
    duration = audio.duration || 0
  }

  const rows = await supabaseTableRequest(
    'whatsapp_scheduled_messages',
    'POST',
    {},
    {
      customer_id: customerId,
      body: messageBody || (audio ? `Message vocal (${duration}s)` : ''),
      scheduled_for: new Date(scheduleTime).toISOString(),
      status: 'pending',
      media_path: mediaPath,
      mime_type: mimeType,
      media_bytes: mediaBytes,
      duration,
      created_by: String(memberId || '').slice(0, 120),
    },
    'return=representation'
  )
  if (!rows[0]) throw new Error('Supabase n’a pas retourné le message programmé.')
  return rows[0]
}

export async function cancelWhatsAppScheduledMessage(id) {
  const rows = await supabaseTableRequest(
    'whatsapp_scheduled_messages',
    'PATCH',
    { id: `eq.${id}`, status: 'eq.pending', select: '*' },
    { status: 'cancelled', updated_at: new Date().toISOString() },
    'return=representation'
  )
  return rows[0] || null
}

export async function getWhatsAppTeamReminders(customerId) {
  const params = {
    select: '*',
    order: 'remind_at.asc',
    limit: '500',
  }
  if (customerId) params.customer_id = `eq.${customerId}`
  const [reminders, customers] = await Promise.all([
    supabaseTableRequest('whatsapp_team_reminders', 'GET', params),
    getWhatsAppCustomers(),
  ])
  const customerById = new Map(customers.map((customer) => [customer.id, customer]))
  return reminders.map((reminder) => ({
    ...reminder,
    customer_name: customerById.get(reminder.customer_id)?.name || 'Client WhatsApp',
    customer_phone: customerById.get(reminder.customer_id)?.phone_number || '',
  }))
}

export async function createWhatsAppTeamReminder({ customerId, title, remindAt, memberId }) {
  const customer = await getWhatsAppCustomer(customerId)
  if (!customer) throw new Error('Le client WhatsApp sélectionné est introuvable.')

  const cleanTitle = String(title || '').trim()
  const remindTime = new Date(remindAt).getTime()
  if (!cleanTitle || cleanTitle.length > 200) {
    throw new Error('Le rappel doit avoir un titre de 1 à 200 caractères.')
  }
  if (!Number.isFinite(remindTime) || remindTime <= Date.now()) {
    throw new Error('Choisis une date et une heure futures pour ce rappel.')
  }

  const rows = await supabaseTableRequest(
    'whatsapp_team_reminders',
    'POST',
    {},
    {
      customer_id: customerId,
      title: cleanTitle,
      remind_at: new Date(remindTime).toISOString(),
      status: 'pending',
      created_by: String(memberId || '').slice(0, 120),
    },
    'return=representation'
  )
  if (!rows[0]) throw new Error('Supabase n’a pas retourné le rappel créé.')
  return { ...rows[0], customer_name: customer.name, customer_phone: customer.phone_number || '' }
}

export async function updateWhatsAppTeamReminderStatus(id, status) {
  if (!['done', 'cancelled'].includes(status)) {
    throw new Error('Le statut du rappel doit être terminé ou annulé.')
  }
  const now = new Date().toISOString()
  const rows = await supabaseTableRequest(
    'whatsapp_team_reminders',
    'PATCH',
    { id: `eq.${id}`, status: 'eq.pending', select: '*' },
    {
      status,
      completed_at: status === 'done' ? now : null,
      updated_at: now,
    },
    'return=representation'
  )
  return rows[0] || null
}

async function callWhatsAppRpc(name, body) {
  const config = getSupabaseConfig()
  const response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`Supabase RPC ${name} a échoué (${response.status}): ${detail.slice(0, 250)}`)
  }
  return response.status === 204 ? null : response.json()
}

async function uploadWhatsAppMediaToMeta({ bytes, mimeType, fileName, asDocument }) {
  const { token, phoneNumberId, graphUrl } = getWhatsAppConfig()
  const form = new FormData()
  form.append('messaging_product', 'whatsapp')
  form.append('type', asDocument ? 'application/octet-stream' : mimeType)
  form.append(
    'file',
    new Blob([bytes], { type: asDocument ? 'application/octet-stream' : mimeType }),
    fileName
  )
  const response = await fetch(`${graphUrl}/${encodeURIComponent(phoneNumberId)}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    cache: 'no-store',
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || !result.id) {
    throw new Error(result.error?.message || `Meta n’a pas accepté le fichier audio (${response.status}).`)
  }
  return result.id
}

async function uploadOutgoingAudioToStorage(customerId, bytes, mimeType, fileName) {
  const config = getSupabaseConfig()
  const safeName = String(fileName || 'vocal.wav').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100)
  const extension = safeName.includes('.') ? safeName.split('.').pop().toLowerCase() : 'audio'
  const objectPath = `${customerId}/${randomUUID()}.${extension}`
  const storageUrl = `${config.url}/storage/v1/object/maryline-whatsapp-media/${objectPath
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`
  const response = await fetch(storageUrl, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': mimeType.split(';')[0],
      'x-upsert': 'false',
      'cache-control': '3600',
    },
    body: bytes,
    cache: 'no-store',
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`Le vocal envoyé n’a pas pu être archivé dans Supabase (${response.status}): ${detail.slice(0, 200)}`)
  }
  return objectPath
}

function customerRecipient(customer) {
  if (customer.phone_number) return { to: customer.phone_number }
  return { recipient: customer.whatsapp_user_id }
}

export async function sendWhatsAppMessage({ customerId, memberId, body, audio = null }) {
  const customer = await getWhatsAppCustomer(customerId)
  if (!customer) {
    const error = new Error('Ce client WhatsApp est introuvable.')
    error.status = 404
    throw error
  }
  if (customer.whatsapp_opted_in !== true) {
    const error = new Error('Ce client n’a pas encore accepté de recevoir des messages WhatsApp.')
    error.status = 403
    throw error
  }

  const serviceWindow = getWhatsAppCustomerServiceWindow(customer.last_inbound_at)
  if (!serviceWindow.open) {
    const error = new Error('La fenêtre WhatsApp de 24 h est fermée. Attends un nouveau message du client.')
    error.status = 409
    error.code = 'whatsapp_window_closed'
    throw error
  }

  const cleanBody = String(body || '').trim()
  if (!audio && (!cleanBody || cleanBody.length > 4096)) {
    throw new Error('Le message texte doit contenir entre 1 et 4 096 caractères.')
  }
  if (audio && (!Buffer.isBuffer(audio.bytes) || !audio.bytes.length || audio.bytes.length > 3 * 1024 * 1024)) {
    throw new Error('Le vocal est vide ou dépasse la limite de 3 Mo.')
  }

  const { phoneNumberId, token, graphUrl } = getWhatsAppConfig()
  const monthStart = getWhatsAppMonthStart()
  const reserved = await callWhatsAppRpc('reserve_whatsapp_monthly_message', {
    p_phone_number_id: phoneNumberId,
    p_month_start: monthStart,
  })
  if (reserved !== true) {
    const error = new Error('La limite gratuite de 1 000 messages ce mois-ci est atteinte. Aucun message n’a été envoyé.')
    error.status = 429
    error.code = 'whatsapp_monthly_limit'
    throw error
  }

  let acceptedByMeta = false
  let messageRequestStarted = false
  let messageResponseReceived = false
  try {
    const recipient = customerRecipient(customer)
    let payload
    let messageType = 'text'
    let messageBody = cleanBody
    let mediaPath = null
    let mimeType = null
    let mediaBytes = null

    if (audio) {
      const isOggOpus = audio.mimeType === 'audio/ogg;codecs=opus' || audio.mimeType === 'audio/ogg'
      const metaMediaId = await uploadWhatsAppMediaToMeta({
        bytes: audio.bytes,
        mimeType: isOggOpus ? 'audio/ogg' : audio.mimeType,
        fileName: audio.fileName,
        asDocument: !isOggOpus,
      })
      mediaPath = await uploadOutgoingAudioToStorage(customer.id, audio.bytes, audio.mimeType, audio.fileName)
      mimeType = audio.mimeType
      mediaBytes = audio.bytes.length
      messageType = isOggOpus ? 'audio' : 'document'
      messageBody = isOggOpus ? `Message vocal (${audio.duration || 0}s)` : 'Fichier audio joint'
      payload = isOggOpus
        ? { messaging_product: 'whatsapp', ...recipient, type: 'audio', audio: { id: metaMediaId, voice: true } }
        : {
            messaging_product: 'whatsapp',
            ...recipient,
            type: 'document',
            document: { id: metaMediaId, filename: audio.fileName },
          }
    } else {
      payload = {
        messaging_product: 'whatsapp',
        ...recipient,
        type: 'text',
        text: { body: cleanBody },
      }
    }

    messageRequestStarted = true
    const response = await fetch(`${graphUrl}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    })
    messageResponseReceived = true
    const result = await response.json().catch(() => ({}))
    if (!response.ok) {
      const error = new Error(result.error?.message || `Meta a refusé le message (${response.status}).`)
      error.status = response.status === 429 ? 429 : 502
      throw error
    }
    acceptedByMeta = true

    const whatsappMessageId = result.messages?.[0]?.id
    if (!whatsappMessageId) throw new Error('Meta a accepté le message, mais n’a pas retourné son identifiant.')
    const sentAt = new Date().toISOString()
    const rows = await supabaseTableRequest(
      'whatsapp_messages',
      'POST',
      {},
      {
        customer_id: customer.id,
        whatsapp_message_id: whatsappMessageId,
        direction: 'outbound',
        type: messageType,
        body: messageBody,
        media_path: mediaPath,
        mime_type: mimeType,
        media_bytes: mediaBytes,
        status: 'accepted',
        status_updated_at: sentAt,
        sent_by: String(memberId || '').slice(0, 120),
        created_at: sentAt,
      },
      'return=representation'
    )
    await supabaseTableRequest(
      'whatsapp_customers',
      'PATCH',
      { id: `eq.${customer.id}` },
      { updated_at: sentAt },
      'return=minimal'
    )
    return rows[0] || { whatsapp_message_id: whatsappMessageId, status: 'accepted' }
  } catch (error) {
    if (!acceptedByMeta && (!messageRequestStarted || messageResponseReceived)) {
      await callWhatsAppRpc('release_whatsapp_monthly_message', {
        p_phone_number_id: phoneNumberId,
        p_month_start: monthStart,
      })
    } else if (!acceptedByMeta) {
      error.message = `Meta n’a pas confirmé si le message a été accepté. Le compteur est conservé par prudence pour ne pas dépasser la limite gratuite : ${error.message}`
    } else {
      error.message = `Meta a accepté le message, mais son archivage dans le CRM a échoué : ${error.message}`
      error.status = 500
    }
    throw error
  }
}

async function updateScheduledMessage(id, updates) {
  await supabaseTableRequest(
    'whatsapp_scheduled_messages',
    'PATCH',
    { id: `eq.${id}` },
    { ...updates, updated_at: new Date().toISOString() },
    'return=minimal'
  )
}

export async function processDueWhatsAppMessages() {
  const rows = await callWhatsAppRpc('claim_due_whatsapp_messages', { p_limit: 20 })
  const results = []

  for (const scheduled of rows || []) {
    try {
      let audio = null
      if (scheduled.media_path) {
        const config = getSupabaseConfig()
        const storageUrl = `${config.url}/storage/v1/object/maryline-whatsapp-media/${scheduled.media_path}`
        const res = await fetch(storageUrl, {
          headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` },
          cache: 'no-store',
        })
        if (res.ok) {
          const bytes = Buffer.from(await res.arrayBuffer())
          audio = {
            bytes,
            mimeType: scheduled.mime_type || 'audio/wav',
            fileName: 'vocal.wav',
            duration: scheduled.duration || 0,
          }
        }
      }

      await sendWhatsAppMessage({
        customerId: scheduled.customer_id,
        memberId: scheduled.created_by,
        body: scheduled.body,
        audio,
      })
      await updateScheduledMessage(scheduled.id, {
        status: 'sent',
        sent_at: new Date().toISOString(),
        error_message: null,
      })
      results.push({ id: scheduled.id, status: 'sent' })
    } catch (error) {
      await updateScheduledMessage(scheduled.id, {
        status: 'failed',
        error_message: String(error.message || 'Échec de l’envoi').slice(0, 500),
      })
      results.push({ id: scheduled.id, status: 'failed' })
    }
  }

  return results
}

export {
  MAX_INCOMING_AUDIO_BYTES,
  SERVICE_MESSAGE_LIMIT,
  getSupabaseConfig,
  getWhatsAppConfig,
  supabaseTableRequest,
  tableUrl,
}
