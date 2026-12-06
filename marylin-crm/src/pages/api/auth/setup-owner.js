import { getWorkspaceAuthStatus, setupOwnerWorkspace } from '../../../lib/database'
import { setSessionCookie } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const body = req.body || {}
    const owner = await setupOwnerWorkspace(body, {
      replaceDemo: body.replaceDemo === true,
    })
    const sessionToken = setSessionCookie(res, owner.id, req)
    const status = await getWorkspaceAuthStatus()
    return res.status(201).json({
      authenticated: true,
      initialized: status.initialized,
      boutiqueName: status.boutiqueName,
      boutiqueSubtitle: status.boutiqueSubtitle,
      member: owner,
      canManageTeam: true,
      sessionToken,
    })
  } catch (error) {
    console.error('API Auth Setup Owner Error:', error)
    return res.status(400).json({ error: error.message || 'Impossible de créer l’espace propriétaire.' })
  }
}
