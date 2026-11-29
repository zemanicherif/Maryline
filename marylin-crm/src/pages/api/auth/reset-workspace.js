import { clearDemoActivityKeepCatalog, getWorkerPublicById } from '../../../lib/database'
import { isOwnerMember } from '../../../lib/auth-session'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const memberId = getSessionMemberIdFromRequest(req)
    const sessionMember = memberId ? await getWorkerPublicById(memberId) : null
    if (!sessionMember) {
      return res.status(401).json({ error: 'Connexion requise.' })
    }
    if (!isOwnerMember(sessionMember)) {
      return res.status(403).json({ error: 'Seule la propriétaire peut réinitialiser les données de démonstration.' })
    }

    const result = await clearDemoActivityKeepCatalog()
    return res.status(200).json({ ok: true, authenticated: true, initialized: true, ...result })
  } catch (error) {
    console.error('API Auth Reset Workspace Error:', error)
    return res.status(500).json({ error: 'Impossible de vider les données de démonstration.' })
  }
}
