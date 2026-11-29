import { getLeadStats, getWorkspaceCounts } from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [stats, workspaceCounts] = await Promise.all([getLeadStats(), getWorkspaceCounts()])
      return res.status(200).json({ ...stats, workspaceCounts })
    }

    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Stats Error:', error)
    return res.status(500).json({ error: 'Erreur interne du serveur' })
  }
}