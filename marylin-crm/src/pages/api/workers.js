import { createWorker, getLeads, getWorkers, updateWorker } from '../../lib/database'
import { computeTeamWorkload } from '../../lib/team-directory'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [workers, leads] = await Promise.all([getWorkers(), getLeads()])
      const enriched = computeTeamWorkload(workers, leads).map(({ activeLeads, ...rest }) => ({
        ...rest,
        activeLeadCount: activeLeads?.length || 0,
      }))
      return res.status(200).json({ workers: enriched })
    }

    if (req.method === 'POST') {
      const worker = await createWorker(req.body || {})
      return res.status(201).json({ worker })
    }

    if (req.method === 'PUT') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant du collaborateur requis' })
      const updated = await updateWorker(id, updates)
      if (!updated) return res.status(404).json({ error: 'Collaborateur introuvable' })
      return res.status(200).json({ worker: updated })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PUT'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Workers Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur lors de la gestion de l’équipe' })
  }
}
