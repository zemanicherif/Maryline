import crypto from 'node:crypto'

export function constantTimeStringEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ''))
  const rightBuffer = Buffer.from(String(right || ''))
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer)
}

export function verifyWhatsAppWebhookSignature(rawBody, signature, appSecret) {
  if (!rawBody || !signature || !appSecret || !/^sha256=[a-f0-9]{64}$/i.test(signature)) {
    return false
  }
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`
  return constantTimeStringEqual(signature.toLowerCase(), expected)
}

export function getWhatsAppWebhookChallenge(query, expectedToken) {
  const mode = query?.['hub.mode']
  const token = query?.['hub.verify_token']
  const challenge = query?.['hub.challenge']
  if (mode !== 'subscribe' || !expectedToken || !constantTimeStringEqual(token, expectedToken) || !challenge) {
    return null
  }
  return String(challenge)
}

export function extractWhatsAppMessages(payload) {
  const messages = []
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      if (change?.field !== 'messages') continue
      const value = change.value || {}
      const contacts = new Map((value.contacts || []).map((contact) => [
        String(contact.wa_id || contact.user_id || '').trim(),
        contact,
      ]))
      for (const message of value.messages || []) {
        const senderId = String(message.from_user_id || message.from || '').trim()
        if (!senderId || !message.id || !message.timestamp) continue
        const contact = contacts.get(String(message.from || message.from_user_id || '').trim())
        messages.push({
          message,
          contact: contact || null,
          senderId,
          phoneNumberId: String(value.metadata?.phone_number_id || ''),
        })
      }
    }
  }
  return messages
}

export function extractWhatsAppStatuses(payload) {
  const statuses = []
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      if (change?.field !== 'messages') continue
      for (const status of change.value?.statuses || []) {
        if (status?.id && status?.status) {
          statuses.push({
            ...status,
            phoneNumberId: String(change.value?.metadata?.phone_number_id || ''),
          })
        }
      }
    }
  }
  return statuses
}
