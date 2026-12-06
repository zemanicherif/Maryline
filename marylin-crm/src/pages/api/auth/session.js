import { getWorkerPublicById, getWorkspaceAuthStatus } from '../../../lib/database'
import {
  clearSessionCookie,
  getSessionMemberIdFromRequest,
  signSessionToken,
} from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const status = await getWorkspaceAuthStatus()
    const memberId = getSessionMemberIdFromRequest(req)

    if (!status.initialized || !memberId) {
      if (memberId && !status.initialized) {
        clearSessionCookie(res, req)
      }
      return res.status(200).json({
        authenticated: false,
        initialized: status.initialized,
        boutiqueName: status.boutiqueName,
        boutiqueSubtitle: status.boutiqueSubtitle,
        member: null,
        canManageTeam: false,
      })
    }

    const member = await getWorkerPublicById(memberId)
    if (!member || member.active === false) {
      clearSessionCookie(res, req)
      return res.status(200).json({
        authenticated: false,
        initialized: status.initialized,
        boutiqueName: status.boutiqueName,
        boutiqueSubtitle: status.boutiqueSubtitle,
        member: null,
        canManageTeam: false,
      })
    }

    return res.status(200).json({
      authenticated: true,
      initialized: status.initialized,
      boutiqueName: status.boutiqueName,
      boutiqueSubtitle: status.boutiqueSubtitle,
      member,
      canManageTeam: member.space === 'proprietaire',
      sessionToken: signSessionToken(member.id),
    })
  } catch (error) {
    console.error('API Auth Session Error:', error)
    return res.status(500).json({ error: 'Impossible de vérifier la session.' })
  }
}
