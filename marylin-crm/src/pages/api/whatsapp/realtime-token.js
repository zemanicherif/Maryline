import {
  createWhatsAppRealtimeToken,
  getWhatsAppMemberFromRequest,
  getWhatsAppRealtimeClientConfig,
} from '../../../lib/whatsapp-auth'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })
    const clientConfig = getWhatsAppRealtimeClientConfig()
    return res.status(200).json({
      ...clientConfig,
      accessToken: createWhatsAppRealtimeToken(member.id),
    })
  } catch (error) {
    console.error('WhatsApp realtime token error:', error)
    return res.status(503).json({ error: error.message || 'Impossible de préparer la discussion en direct.' })
  }
}
