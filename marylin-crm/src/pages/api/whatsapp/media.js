import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'
import { getWhatsAppMessageMedia } from '../../../lib/whatsapp-service'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })
    const messageId = String(req.query.id || '')
    if (!/^[0-9a-f-]{36}$/i.test(messageId)) {
      return res.status(400).json({ error: 'Identifiant de vocal invalide.' })
    }

    const audio = isWhatsAppDemoMode()
      ? whatsAppDemoStore.getMedia(messageId)
      : await getWhatsAppMessageMedia(messageId)
    if (!audio) return res.status(404).json({ error: 'Ce vocal n’existe pas ou ne vous est pas accessible.' })
    res.setHeader('Content-Type', audio.mimeType)
    res.setHeader('Content-Length', audio.bytes.length)
    res.setHeader('Content-Disposition', 'inline')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    return res.status(200).send(audio.bytes)
  } catch (error) {
    console.error('WhatsApp media API error:', error)
    return res.status(500).json({ error: 'Impossible de récupérer ce vocal WhatsApp.' })
  }
}
