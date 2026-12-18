import {
  cancelWhatsAppScheduledMessage,
  createWhatsAppScheduledMessage,
  getWhatsAppScheduledMessages,
} from '../../../lib/whatsapp-service'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const customerId = String(req.query.customerId || '')
      return res.status(200).json({
        scheduledMessages: isWhatsAppDemoMode()
          ? whatsAppDemoStore.getScheduledMessages(customerId || undefined)
          : await getWhatsAppScheduledMessages(customerId || undefined),
        demo: isWhatsAppDemoMode(),
      })
    }

    if (req.method === 'POST') {
      if (isWhatsAppDemoMode() && req.body?.demoAction === 'run-due') {
        const messages = whatsAppDemoStore.processDueMessages({ force: true })
        return res.status(200).json({ processed: messages.length, scheduledMessages: messages, demo: true })
      }
      const audio = req.body?.audioBase64 ? {
        bytes: Buffer.from(req.body.audioBase64, 'base64'),
        mimeType: req.body.mimeType || 'audio/wav',
        duration: Number(req.body.duration || 0),
        fileName: 'vocal.wav',
      } : null

      const scheduledMessage = isWhatsAppDemoMode()
        ? whatsAppDemoStore.createScheduledMessage({
            customerId: String(req.body?.customerId || ''),
            body: req.body?.body,
            scheduledFor: req.body?.scheduledFor,
            memberId: member.id,
            audio: audio ? { ...audio, demoAudioUrl: req.body.demoAudioUrl } : null,
          })
        : await createWhatsAppScheduledMessage({
            customerId: String(req.body?.customerId || ''),
            body: req.body?.body,
            scheduledFor: req.body?.scheduledFor,
            memberId: member.id,
            audio,
          })
      return res.status(201).json({ scheduledMessage, demo: isWhatsAppDemoMode() })
    }

    if (req.method === 'DELETE') {
      const id = String(req.body?.id || '')
      if (!id) return res.status(400).json({ error: 'Identifiant de programmation requis.' })
      const scheduledMessage = isWhatsAppDemoMode()
        ? whatsAppDemoStore.cancelScheduledMessage(id)
        : await cancelWhatsAppScheduledMessage(id)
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
