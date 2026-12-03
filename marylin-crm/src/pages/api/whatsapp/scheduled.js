import {
  cancelWhatsAppScheduledMessage,
  createWhatsAppScheduledMessage,
  getWhatsAppScheduledMessages,
} from '../../../lib/whatsapp-service'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const customerId = String(req.query.customerId || '')
      return res.status(200).json({
        scheduledMessages: await getWhatsAppScheduledMessages(customerId || undefined),
      })
    }

    if (req.method === 'POST') {
      const message = await createWhatsAppScheduledMessage({
        customerId: String(req.body?.customerId || ''),
        body: req.body?.body,
        scheduledFor: req.body?.scheduledFor,
        memberId: member.id,
      })
      return res.status(201).json({ scheduledMessage: message })
    }

    if (req.method === 'DELETE') {
      const id = String(req.body?.id || '')
      if (!id) return res.status(400).json({ error: 'Identifiant de programmation requis.' })
      const scheduledMessage = await cancelWhatsAppScheduledMessage(id)
      if (!scheduledMessage) return res.status(404).json({ error: 'Message programmé introuvable ou déjà traité.' })
      return res.status(200).json({ scheduledMessage })
    }

    res.setHeader('Allow', ['GET', 'POST', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('WhatsApp scheduled messages API error:', error)
    return res.status(error.status || 400).json({
      error: error.message || 'Impossible de gérer ce message programmé.',
    })
  }
}
