import { getWhatsAppUsage, sendWhatsAppMessage } from '../../../lib/whatsapp-service'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb',
    },
  },
}

const MAX_OUTGOING_AUDIO_BYTES = 2.8 * 1024 * 1024
const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/aac',
  'audio/amr',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'audio/x-wav',
])

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    const customerId = String(req.body?.customerId || '').trim()
    if (!customerId) return res.status(400).json({ error: 'Sélectionne un client WhatsApp.' })

    let audio = null
    if (req.body?.audioBase64 !== undefined) {
      const base64 = String(req.body.audioBase64 || '')
      const mimeType = String(req.body.mimeType || '').split(';')[0].toLowerCase()
      if (!ALLOWED_AUDIO_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({ error: 'Le format de ce vocal n’est pas pris en charge.' })
      }
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
        return res.status(400).json({ error: 'Le fichier audio transmis est invalide.' })
      }
      const bytes = Buffer.from(base64, 'base64')
      if (!bytes.length || bytes.length > MAX_OUTGOING_AUDIO_BYTES) {
        return res.status(413).json({ error: 'Le vocal doit faire moins de 2,8 Mo. Enregistre un message plus court.' })
      }
      const requestedName = String(req.body.fileName || '')
      const extension = mimeType === 'audio/ogg' ? 'ogg'
        : mimeType === 'audio/wav' || mimeType === 'audio/x-wav' ? 'wav'
          : mimeType === 'audio/webm' ? 'webm'
            : mimeType === 'audio/mp4' ? 'm4a'
              : mimeType === 'audio/mpeg' ? 'mp3'
                : mimeType === 'audio/aac' ? 'aac'
                  : 'amr'
      const fileName = requestedName.toLowerCase().endsWith(`.${extension}`)
        ? requestedName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100)
        : `vocal.${extension}`
      audio = {
        bytes,
        mimeType: String(req.body.mimeType || mimeType).toLowerCase(),
        fileName,
        duration: Math.max(0, Math.min(3600, Number(req.body.duration) || 0)),
      }
    }

    const result = isWhatsAppDemoMode()
      ? whatsAppDemoStore.sendMessage({
          customerId,
          memberId: member.id,
          memberName: member.shortName || member.firstName || member.name,
          body: String(req.body?.text || ''),
          audio,
        })
      : {
          message: await sendWhatsAppMessage({
            customerId,
            memberId: member.id,
            body: String(req.body?.text || ''),
            audio,
          }),
          usage: await getWhatsAppUsage(),
        }
    const { message, usage } = result
    return res.status(201).json({ message, usage })
  } catch (error) {
    console.error('WhatsApp send message API error:', error)
    return res.status(error.status || 400).json({
      error: error.message || 'Impossible d’envoyer le message WhatsApp.',
      code: error.code || undefined,
    })
  }
}
