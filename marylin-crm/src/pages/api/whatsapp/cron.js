import { constantTimeStringEqual } from '../../../lib/whatsapp-security'
import { processDueWhatsAppMessages } from '../../../lib/whatsapp-service'
import { isWhatsAppDemoMode } from '../../../lib/whatsapp-demo'

export default async function handler(req, res) {
  if (isWhatsAppDemoMode()) {
    return res.status(404).json({ error: 'Le worker externe est désactivé en mode démo local.' })
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const secret = process.env.WHATSAPP_CRON_SECRET?.trim()
  if (!secret) return res.status(503).json({ error: 'Le traitement des programmations WhatsApp n’est pas configuré.' })
  const authorization = String(req.headers.authorization || '')
  if (!constantTimeStringEqual(authorization, `Bearer ${secret}`)) {
    return res.status(401).json({ error: 'Authentification du planificateur refusée.' })
  }

  try {
    const results = await processDueWhatsAppMessages()
    return res.status(200).json({ processed: results.length, results })
  } catch (error) {
    console.error('WhatsApp scheduled worker error:', error)
    return res.status(500).json({ error: 'Impossible de traiter les messages WhatsApp programmés.' })
  }
}
