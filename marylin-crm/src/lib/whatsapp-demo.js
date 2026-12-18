import { randomUUID } from 'node:crypto'
import {
  getWhatsAppCustomerServiceWindow,
  getWhatsAppMonthStart,
  getWhatsAppQuotaState,
} from './whatsapp-rules.js'

const DEMO_PHONE_NUMBER_ID = 'demo-phone-number'
const DEMO_CUSTOMER_IDS = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003',
]
const DEMO_MESSAGE_IDS = [
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000104',
  '00000000-0000-4000-8000-000000000105',
]

export function isWhatsAppDemoMode(env = process.env) {
  const demoSetting = String(env.WHATSAPP_DEMO_MODE || '').trim().toLowerCase()
  if (demoSetting === 'true') return true
  if (demoSetting === 'false' || env.NODE_ENV !== 'production') return false

  const integrationVariables = [
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_VERIFY_TOKEN',
    'WHATSAPP_APP_SECRET',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_ANON_KEY',
    'SUPABASE_JWT_SECRET',
  ]
  return !integrationVariables.every((name) => String(env[name] || '').trim())
}

function makeCustomer(name, phone, lastInboundAt, id = randomUUID(), extra = {}) {
  const timestamp = new Date().toISOString()
  return {
    id,
    whatsapp_user_id: phone,
    phone_number: phone,
    name,
    whatsapp_opted_in: true,
    opted_in_at: timestamp,
    last_inbound_at: lastInboundAt,
    assigned_agent_id: extra.assigned_agent_id || null,
    assigned_agent_name: extra.assigned_agent_name || null,
    assigned_at: extra.assigned_agent_id ? timestamp : null,
    created_at: timestamp,
    updated_at: timestamp,
  }
}

function makeDemoAudio() {
  const sampleRate = 8000
  const sampleCount = 9600
  const data = Buffer.alloc(sampleCount * 2)
  const wav = Buffer.alloc(44 + data.length)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + data.length, 4)
  wav.write('WAVE', 8)
  wav.write('fmt ', 12)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(data.length, 40)
  for (let index = 0; index < sampleCount; index += 1) {
    const time = index / sampleRate
    const envelope = Math.min(1, time * 12) * Math.max(0, Math.min(1, (1.2 - time) * 5))
    const sample = Math.sin(2 * Math.PI * 440 * time) * envelope * 5000
    data.writeInt16LE(Math.round(sample), index * 2)
  }
  data.copy(wav, 44)
  return wav
}

function makeMessage(customerId, direction, body, createdAt, extra = {}) {
  return {
    id: randomUUID(),
    customer_id: customerId,
    whatsapp_message_id: `demo-${randomUUID()}`,
    direction,
    type: 'text',
    body,
    media_path: null,
    mime_type: null,
    media_bytes: null,
    status: direction === 'inbound' ? 'received' : 'delivered',
    status_updated_at: createdAt,
    sent_by: direction === 'outbound' ? 'demo-member' : null,
    created_at: createdAt,
    ...extra,
  }
}

function createInitialState(now) {
  const currentTime = now()
  const recentCustomer = makeCustomer(
    'Awa Traoré (démo)',
    '2250700000011',
    new Date(currentTime - 5 * 60 * 1000).toISOString(),
    DEMO_CUSTOMER_IDS[0],
    { assigned_agent_id: 'fatou', assigned_agent_name: 'Fatou' }
  )
  const ownerAssignedCustomer = makeCustomer(
    'Sonia Kouassi (démo)',
    '2250500000010',
    new Date(currentTime - 18 * 60 * 1000).toISOString(),
    DEMO_CUSTOMER_IDS[2],
    { assigned_agent_id: 'maryline', assigned_agent_name: 'Maryline' }
  )
  ownerAssignedCustomer.updated_at = new Date(currentTime - 10 * 60 * 1000).toISOString()
  const expiredCustomer = makeCustomer(
    'Mariam Koné (fenêtre fermée)',
    '2250700000022',
    new Date(currentTime - 25 * 60 * 60 * 1000).toISOString(),
    DEMO_CUSTOMER_IDS[1]
  )
  expiredCustomer.updated_at = new Date(currentTime - 24 * 60 * 60 * 1000).toISOString()
  const firstInboundAt = recentCustomer.last_inbound_at
  const messages = [
    makeMessage(
      recentCustomer.id,
      'inbound',
      'Bonjour, est-ce que la robe en lin est disponible ?',
      firstInboundAt,
      { id: DEMO_MESSAGE_IDS[0] }
    ),
    makeMessage(
      recentCustomer.id,
      'outbound',
      'Bonjour Awa, oui ! Je vérifie les tailles et je reviens vers vous.',
      new Date(currentTime - 3 * 60 * 1000).toISOString(),
      { id: DEMO_MESSAGE_IDS[1], sent_by: 'fatou', sent_by_name: 'Fatou' }
    ),
    makeMessage(
      ownerAssignedCustomer.id,
      'inbound',
      'Bonsoir Maryline, est-ce que le caftan vert sauge taille L est prêt pour Abidjan ?',
      ownerAssignedCustomer.last_inbound_at,
      { id: DEMO_MESSAGE_IDS[4] }
    ),
    makeMessage(
      expiredCustomer.id,
      'inbound',
      'Merci, je vous recontacte plus tard.',
      expiredCustomer.last_inbound_at,
      { id: DEMO_MESSAGE_IDS[2] }
    ),
  ]
  const media = new Map()
  const sampleVoice = makeMessage(
    recentCustomer.id,
    'inbound',
    'Audio de démonstration — son de test',
    new Date(currentTime - 2 * 60 * 1000).toISOString(),
    {
      id: DEMO_MESSAGE_IDS[3],
      type: 'audio',
      media_path: `${recentCustomer.id}/${DEMO_MESSAGE_IDS[3]}.wav`,
      mime_type: 'audio/wav',
    }
  )
  messages.push(sampleVoice)
  media.set(sampleVoice.id, { bytes: makeDemoAudio(), mimeType: 'audio/wav' })

  return {
    customers: [recentCustomer, ownerAssignedCustomer, expiredCustomer],
    messages,
    orders: [],
    scheduledMessages: [],
    teamReminders: [],
    media,
    monthlyCount: 798,
  }
}

export function createWhatsAppDemoStore(now = () => Date.now()) {
  const state = createInitialState(now)

  function getCustomer(customerId) {
    return state.customers.find((customer) => customer.id === customerId) || null
  }

  function getUsage() {
    return {
      monthStart: getWhatsAppMonthStart(new Date(now())),
      ...getWhatsAppQuotaState(state.monthlyCount),
    }
  }

  function requireCustomer(customerId) {
    const customer = getCustomer(customerId)
    if (!customer) {
      const error = new Error('Ce client de démonstration est introuvable.')
      error.status = 404
      throw error
    }
    return customer
  }

  function sendMessage({ customerId, memberId, memberName = '', body, audio = null }) {
    const customer = requireCustomer(customerId)
    if (!getWhatsAppCustomerServiceWindow(customer.last_inbound_at, now()).open) {
      const error = new Error('Fenêtre de démonstration fermée : aucun message ne sera transmis à WhatsApp.')
      error.status = 409
      error.code = 'whatsapp_window_closed'
      throw error
    }
    if (state.monthlyCount >= 1000) {
      const error = new Error('Limite de démonstration atteinte. Aucun message réel n’est envoyé.')
      error.status = 429
      error.code = 'whatsapp_monthly_limit'
      throw error
    }

    const createdAt = new Date(now()).toISOString()
    const mediaPath = audio ? `${customer.id}/${randomUUID()}.demo` : null
    const message = makeMessage(
      customerId,
      'outbound',
      audio ? 'Vocal simulé — aucun envoi à Meta' : String(body || '').trim(),
      createdAt,
      {
        type: audio ? (audio.mimeType.includes('ogg') ? 'audio' : 'document') : 'text',
        media_path: mediaPath,
        mime_type: audio?.mimeType || null,
        media_bytes: audio?.bytes?.length || null,
        sent_by: String(memberId || 'demo-member'),
        sent_by_name: String(memberName || '').trim() || undefined,
      }
    )
    if (audio && mediaPath) state.media.set(message.id, { bytes: audio.bytes, mimeType: audio.mimeType })
    state.messages.push(message)
    state.monthlyCount += 1
    customer.updated_at = createdAt
    return { message, usage: getUsage() }
  }

  function receiveMessage({ customerId, body }) {
    const customer = requireCustomer(customerId)
    const text = String(body || 'Bonjour, je vous écris depuis la démo.').trim().slice(0, 4096)
    if (!text) throw new Error('Le message reçu de démonstration ne peut pas être vide.')
    const createdAt = new Date(now()).toISOString()
    customer.last_inbound_at = createdAt
    customer.updated_at = createdAt
    const message = makeMessage(customerId, 'inbound', text, createdAt)
    state.messages.push(message)
    return message
  }

  function addCustomer({ name, phoneNumber, optedIn, assignedAgentId = null, assignedAgentName = null }) {
    const cleanPhone = String(phoneNumber || '').replace(/[^\d]/g, '')
    if (!/^[1-9]\d{6,14}$/.test(cleanPhone)) {
      throw new Error('Saisis un numéro international valide pour la démonstration.')
    }
    if (optedIn !== true) throw new Error('Confirme le consentement du client.')
    if (state.customers.some((customer) => customer.phone_number === cleanPhone)) {
      throw new Error('Ce numéro existe déjà dans les clients de démonstration.')
    }
    const cleanAgentId = String(assignedAgentId || '').trim().toLowerCase() || null
    const cleanAgentName = cleanAgentId ? (String(assignedAgentName || '').trim() || cleanAgentId) : null
    const customer = makeCustomer(String(name || '').trim() || cleanPhone, cleanPhone, null, randomUUID(), {
      assigned_agent_id: cleanAgentId,
      assigned_agent_name: cleanAgentName,
    })
    customer.whatsapp_opted_in = true
    state.customers.push(customer)
    return customer
  }

  function assignCustomer({ customerId, agentId = null, agentName = null }) {
    const customer = requireCustomer(customerId)
    const cleanAgentId = String(agentId || '').trim().toLowerCase() || null
    const timestamp = new Date(now()).toISOString()
    customer.assigned_agent_id = cleanAgentId
    customer.assigned_agent_name = cleanAgentId ? (String(agentName || '').trim() || cleanAgentId) : null
    customer.assigned_at = cleanAgentId ? timestamp : null
    return customer
  }

  function createOrder(data) {
    const customer = requireCustomer(data.customerId)
    const totalAmount = Number(data.totalAmount)
    if (!Number.isFinite(totalAmount) || totalAmount < 0) throw new Error('Montant de commande invalide.')
    const timestamp = new Date(now()).toISOString()
    const order = {
      id: randomUUID(),
      customer_id: customer.id,
      order_number: `DEMO-${randomUUID().slice(0, 8).toUpperCase()}`,
      status: 'pending',
      items: Array.isArray(data.items) ? data.items.slice(0, 100) : [],
      total_amount: totalAmount,
      currency: String(data.currency || 'XOF').slice(0, 3).toUpperCase(),
      notes: String(data.notes || '').trim().slice(0, 2000),
      created_at: timestamp,
      updated_at: timestamp,
    }
    state.orders.push(order)
    return order
  }

  function updateOrderStatus(orderId, status) {
    if (!['pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled'].includes(status)) {
      throw new Error('Le statut de cette commande est invalide.')
    }
    const order = state.orders.find((item) => item.id === orderId)
    if (!order) return null
    order.status = status
    order.updated_at = new Date(now()).toISOString()
    return order
  }

  function createScheduledMessage({ customerId, body, scheduledFor, memberId, audio = null }) {
    const customer = requireCustomer(customerId)
    const text = String(body || '').trim()
    const scheduleTime = new Date(scheduledFor).getTime()
    const window = getWhatsAppCustomerServiceWindow(customer.last_inbound_at, now())
    if ((!text && !audio) || (text && text.length > 4096)) {
      throw new Error('Le message programmé doit contenir du texte ou un vocal valide.')
    }
    if (!window.open || !Number.isFinite(scheduleTime) || scheduleTime <= now()) {
      throw new Error('Choisis une heure future pendant la fenêtre client de 24 h.')
    }
    if (scheduleTime >= new Date(window.closesAt).getTime()) {
      throw new Error('Cette heure dépasse la fenêtre de 24 h.')
    }
    const timestamp = new Date(now()).toISOString()
    const message = {
      id: randomUUID(),
      customer_id: customerId,
      body: text || (audio ? `Message vocal (${audio.duration || 0}s)` : ''),
      scheduled_for: new Date(scheduleTime).toISOString(),
      status: 'pending',
      sent_at: null,
      error_message: null,
      created_by: memberId || 'demo-member',
      created_at: timestamp,
      updated_at: timestamp,
      audio: audio || null,
    }
    state.scheduledMessages.push(message)
    return message
  }

  function cancelScheduledMessage(id) {
    const message = state.scheduledMessages.find((item) => item.id === id && item.status === 'pending')
    if (!message) return null
    message.status = 'cancelled'
    message.updated_at = new Date(now()).toISOString()
    return message
  }

  function createTeamReminder({ customerId, title, remindAt, memberId }) {
    const customer = requireCustomer(customerId)
    const cleanTitle = String(title || '').trim()
    const remindTime = new Date(remindAt).getTime()
    if (!cleanTitle || cleanTitle.length > 200) {
      throw new Error('Le rappel doit avoir un titre de 1 à 200 caractères.')
    }
    if (!Number.isFinite(remindTime) || remindTime <= now()) {
      throw new Error('Choisis une date et une heure futures pour ce rappel.')
    }
    const timestamp = new Date(now()).toISOString()
    const reminder = {
      id: randomUUID(),
      customer_id: customerId,
      customer_name: customer.name,
      customer_phone: customer.phone_number,
      title: cleanTitle,
      remind_at: new Date(remindTime).toISOString(),
      status: 'pending',
      created_by: memberId || 'demo-member',
      completed_at: null,
      created_at: timestamp,
      updated_at: timestamp,
    }
    state.teamReminders.push(reminder)
    return reminder
  }

  function updateTeamReminderStatus(id, status) {
    if (!['done', 'cancelled'].includes(status)) {
      throw new Error('Le statut du rappel doit être terminé ou annulé.')
    }
    const reminder = state.teamReminders.find((item) => item.id === id && item.status === 'pending')
    if (!reminder) return null
    reminder.status = status
    reminder.completed_at = status === 'done' ? new Date(now()).toISOString() : null
    reminder.updated_at = new Date(now()).toISOString()
    return reminder
  }

  function processDueMessages({ force = false } = {}) {
    const due = state.scheduledMessages.filter((message) =>
      message.status === 'pending'
      && (force || new Date(message.scheduled_for).getTime() <= now())
    )
    for (const scheduled of due) {
      try {
        sendMessage({
          customerId: scheduled.customer_id,
          memberId: scheduled.created_by,
          body: scheduled.body,
          audio: scheduled.audio,
        })
        scheduled.status = 'sent'
        scheduled.sent_at = new Date(now()).toISOString()
        scheduled.error_message = null
      } catch (error) {
        scheduled.status = 'failed'
        scheduled.error_message = error.message
      }
      scheduled.updated_at = new Date(now()).toISOString()
    }
    return due
  }

  return {
    addCustomer,
    assignCustomer,
    cancelScheduledMessage,
    createOrder,
    createScheduledMessage,
    createTeamReminder,
    getCustomer,
    getCustomers: () => state.customers.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    getMedia: (messageId) => state.media.get(messageId) || null,
    getMessages: (customerId) => state.messages.filter((message) => message.customer_id === customerId),
    getOrders: (customerId) => state.orders
      .filter((order) => !customerId || order.customer_id === customerId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    getScheduledMessages: (customerId) => state.scheduledMessages
      .filter((message) => !customerId || message.customer_id === customerId)
      .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for)),
    getTeamReminders: (customerId) => state.teamReminders
      .filter((reminder) => !customerId || reminder.customer_id === customerId)
      .sort((a, b) => a.remind_at.localeCompare(b.remind_at)),
    getUsage,
    processDueMessages,
    receiveMessage,
    sendMessage,
    updateOrderStatus,
    updateTeamReminderStatus,
  }
}

export const whatsAppDemoStore = createWhatsAppDemoStore()
export { DEMO_PHONE_NUMBER_ID }
