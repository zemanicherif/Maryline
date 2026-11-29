import { clearMentorThread, getMentorThread, getWorkerPublicById } from '../../../lib/database'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

export default async function handler(req, res) {
  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const member = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null
    if (!member) {
      return res.status(401).json({ error: 'Authentification requise pour accéder à votre fil privé.' })
    }

    if (req.method === 'GET') {
      const messages = await getMentorThread(member.id)
      return res.status(200).json({ memberId: member.id, messages })
    }

    if (req.method === 'DELETE') {
      await clearMentorThread(member.id)
      return res.status(200).json({ memberId: member.id, messages: [] })
    }

    res.setHeader('Allow', ['GET', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API AI Threads Error:', error)
    return res.status(500).json({ error: 'Impossible de charger votre discussion privée.' })
  }
}
