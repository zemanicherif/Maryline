import { getWorkerPublicById, getWorkers } from '../../../lib/database'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'
import { toPublicAgentSummary } from '../../../lib/whatsapp-routing'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  try {
    const memberId = getSessionMemberIdFromRequest(req)
    const sessionMember = memberId ? await getWorkerPublicById(memberId) : null
    if (!sessionMember || sessionMember.active === false) {
      return res.status(401).json({ error: 'Connexion requise.' })
    }

    const workers = await getWorkers()
    const agents = workers
      .filter((w) => w.active !== false)
      .map((w) => toPublicAgentSummary(w))

    return res.status(200).json({ agents })
  } catch (error) {
    console.error('API WhatsApp Agents Error:', error)
    return res.status(500).json({ error: 'Impossible de charger la liste des agents.' })
  }
}
