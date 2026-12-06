import { getWorkerPublicById, getWorkspaceAuthStatus, loadDemoWorkspace } from '../../../lib/database'
import { isOwnerMember } from '../../../lib/auth-session'
import { getSessionMemberIdFromRequest, setSessionCookie } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const status = await getWorkspaceAuthStatus()
    if (status.initialized) {
      const memberId = getSessionMemberIdFromRequest(req)
      const sessionMember = memberId ? await getWorkerPublicById(memberId) : null
      if (!isOwnerMember(sessionMember)) {
        return res.status(403).json({
          error: 'Seul le propriétaire connecté peut charger les données de démonstration.',
        })
      }
    }

    const owner = await loadDemoWorkspace()
    const sessionToken = setSessionCookie(res, owner.id, req)
    const nextStatus = await getWorkspaceAuthStatus()
    return res.status(200).json({
      authenticated: true,
      initialized: nextStatus.initialized,
      boutiqueName: nextStatus.boutiqueName,
      boutiqueSubtitle: nextStatus.boutiqueSubtitle,
      member: owner,
      canManageTeam: true,
      sessionToken,
    })
  } catch (error) {
    console.error('API Auth Demo Seed Error:', error)
    return res.status(500).json({ error: 'Impossible de charger les données de démonstration.' })
  }
}
