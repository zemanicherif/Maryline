import { getSettings, getWorkspaceCounts, updateSettings } from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [settings, counts] = await Promise.all([getSettings(), getWorkspaceCounts()])
      return res.status(200).json({ settings, counts })
    }

    if (req.method === 'PATCH') {
      const settings = await updateSettings(req.body || {})
      const counts = await getWorkspaceCounts()
      return res.status(200).json({ settings, counts })
    }

    res.setHeader('Allow', ['GET', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Settings Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur paramètres' })
  }
}
