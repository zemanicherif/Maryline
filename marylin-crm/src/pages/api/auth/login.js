import { getWorkspaceAuthStatus, verifyWorkerCredentials } from '../../../lib/database'
import { setSessionCookie } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const { firstName, memberId, pin } = req.body || {}
    if ((!firstName && !memberId) || !pin) {
      return res.status(400).json({ error: 'Saisissez votre prénom et votre code PIN à 4 chiffres.' })
    }

    const result = await verifyWorkerCredentials({ firstName, memberId, pin })
    if (!result.ok) {
      return res.status(401).json({ error: result.error })
    }

    const sessionToken = setSessionCookie(res, result.member.id, req)
    const status = await getWorkspaceAuthStatus()
    return res.status(200).json({
      authenticated: true,
      initialized: status.initialized,
      boutiqueName: status.boutiqueName,
      boutiqueSubtitle: status.boutiqueSubtitle,
      member: result.member,
      canManageTeam: result.member.space === 'proprietaire',
      sessionToken,
    })
  } catch (error) {
    console.error('API Auth Login Error:', error)
    return res.status(500).json({ error: 'Erreur lors de la connexion.' })
  }
}
