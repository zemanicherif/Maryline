import {
  getTeamChatSnapshot,
  getWorkspaceCounts,
  markTeamChannelRead,
  sendTeamChatMessage,
} from '../../lib/database'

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
      const result = await sendTeamChatMessage({ senderId, channelId, recipientId, text, type, audioUrl, duration })
      const [snapshot, counts] = await Promise.all([
        getTeamChatSnapshot(senderId || 'maryline'),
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
