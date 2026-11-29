import { getWorkspaceAuthStatus, setupOwnerWorkspace } from '../../../lib/database'
import { setSessionCookie } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const owner = await setupOwnerWorkspace(req.body || {})
    setSessionCookie(res, owner.id)
    const status = await getWorkspaceAuthStatus()
    return res.status(201).json({
      authenticated: true,
      initialized: status.initialized,
      boutiqueName: status.boutiqueName,
      boutiqueSubtitle: status.boutiqueSubtitle,
      member: owner,
      canManageTeam: true,
    })
  } catch (error) {
    console.error('API Auth Setup Owner Error:', error)
    return res.status(400).json({ error: error.message || 'Impossible de créer l’espace propriétaire.' })
  }
}
