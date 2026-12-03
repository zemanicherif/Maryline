import { randomUUID } from 'node:crypto'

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
      type: String(message.type || 'unknown'),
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

export {
  MAX_INCOMING_AUDIO_BYTES,
  SERVICE_MESSAGE_LIMIT,
  getSupabaseConfig,
  getWhatsAppConfig,
  supabaseTableRequest,
  tableUrl,
}
