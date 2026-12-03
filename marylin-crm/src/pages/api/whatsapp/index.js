import {
  extractWhatsAppMessages,
  extractWhatsAppStatuses,
  getWhatsAppWebhookChallenge,
  verifyWhatsAppWebhookSignature,
} from '../../../lib/whatsapp-security'
import { persistWhatsAppWebhookEvents } from '../../../lib/whatsapp-service'
import { isWhatsAppDemoMode } from '../../../lib/whatsapp-demo'

export const config = {
  api: {
    bodyParser: false,
  },
}

const MAX_WEBHOOK_BODY_BYTES = 5 * 1024 * 1024

async function readRawBody(req) {
  const chunks = []
  let totalBytes = 0
  for await (const chunk of req) {
    totalBytes += chunk.length
    if (totalBytes > MAX_WEBHOOK_BODY_BYTES) {
      const error = new Error('Le webhook WhatsApp dépasse la taille maximale autorisée.')
      error.status = 413
      throw error
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export default async function handler(req, res) {
  if (isWhatsAppDemoMode()) {
    return res.status(404).json({ error: 'Le webhook Meta est désactivé en mode démo local.' })
  }

  if (req.method === 'GET') {
    const challenge = getWhatsAppWebhookChallenge(req.query, process.env.WHATSAPP_VERIFY_TOKEN)
    if (!challenge) return res.status(403).send('Vérification WhatsApp refusée.')
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    return res.status(200).send(challenge)
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim()
  if (!appSecret) {
    return res.status(503).json({ error: 'Le webhook WhatsApp n’est pas encore configuré.' })
  }

  try {
    const rawBody = await readRawBody(req)
    const signature = req.headers['x-hub-signature-256']
    if (!verifyWhatsAppWebhookSignature(rawBody, signature, appSecret)) {
      return res.status(401).json({ error: 'Signature du webhook WhatsApp invalide.' })
    }

    let payload
    try {
      payload = JSON.parse(rawBody.toString('utf8'))
    } catch {
      return res.status(400).json({ error: 'Le corps du webhook WhatsApp n’est pas un JSON valide.' })
    }

    if (payload?.object !== 'whatsapp_business_account') {
      return res.status(404).json({ error: 'Type de webhook non pris en charge.' })
    }

    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    if (!phoneNumberId) {
      return res.status(503).json({ error: 'Le numéro WhatsApp Cloud API n’est pas encore configuré.' })
    }

    await persistWhatsAppWebhookEvents({
      messages: extractWhatsAppMessages(payload).filter((event) => event.phoneNumberId === phoneNumberId),
      statuses: extractWhatsAppStatuses(payload).filter((event) => event.phoneNumberId === phoneNumberId),
    })
    return res.status(200).json({ received: true })
  } catch (error) {
    console.error('WhatsApp webhook error:', error)
    return res.status(error.status || 500).json({ error: error.message || 'Impossible de traiter le webhook WhatsApp.' })
  }
}
