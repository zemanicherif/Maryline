import {
  getTeamChatSnapshot,
  getWorkspaceCounts,
  markTeamChannelRead,
  sendTeamChatMessage,
  uploadTeamAudio,
} from '../../lib/database'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4.5mb',
    },
  },
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const memberId = req.query.memberId || 'maryline'
      const [snapshot, counts] = await Promise.all([
        getTeamChatSnapshot(memberId),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ ...snapshot, counts })
    }

    if (req.method === 'POST') {
      const { senderId, channelId, recipientId, text, type, audioUrl, duration } = req.body || {}
      const cleanSenderId = String(senderId || '').trim().toLowerCase()
      let audioPath = null
      if (type === 'audio') {
        const sessionMemberId = getSessionMemberIdFromRequest(req)
        if (!sessionMemberId) {
          return res.status(401).json({ error: 'Connecte-toi avant d’envoyer un vocal.' })
        }
        if (sessionMemberId !== cleanSenderId) {
          return res.status(403).json({ error: 'La session ne correspond pas à l’expéditeur du vocal.' })
        }
        audioPath = await uploadTeamAudio(audioUrl)
      }

      const result = await sendTeamChatMessage({
        senderId: cleanSenderId,
        channelId,
        recipientId,
        text,
        type,
        audioUrl: audioPath ? null : audioUrl,
        audioPath,
        duration,
      })
      const [snapshot, counts] = await Promise.all([
        getTeamChatSnapshot(cleanSenderId || 'maryline'),
        getWorkspaceCounts(),
      ])
      return res.status(201).json({ ...result, snapshot, counts })
    }

    if (req.method === 'PATCH') {
      const { memberId, channelId, notificationId, markAllRead } = req.body || {}
      const unreadState = await markTeamChannelRead({
        memberId: memberId || 'maryline',
        channelId,
        notificationId,
        markAllRead,
      })
      const [snapshot, counts] = await Promise.all([
        getTeamChatSnapshot(memberId || 'maryline'),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ unreadState, snapshot, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Team Chat Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur messagerie équipe' })
  }
}
