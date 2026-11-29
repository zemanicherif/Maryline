import {
  createWorker,
  deleteWorker,
  getLeads,
  getWorkerPublicById,
  getWorkers,
  updateWorker,
} from '../../lib/database'
import { isOwnerMember } from '../../lib/auth-session'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'
import { computeTeamWorkload } from '../../lib/team-directory'

export default async function handler(req, res) {
  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const sessionMember = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null

    if (!sessionMember) {
      return res.status(401).json({ error: 'Connexion requise.' })
    }

    const isOwner = isOwnerMember(sessionMember)

    if (req.method === 'GET') {
      const [workers, leads] = await Promise.all([getWorkers(), getLeads()])
      const visibleWorkers = isOwner ? workers : workers.filter((w) => w.id === sessionMember.id)
      const enriched = computeTeamWorkload(visibleWorkers, leads).map(({ activeLeads, ...rest }) => ({
        ...rest,
        activeLeadCount: activeLeads?.length || 0,
      }))
      return res.status(200).json({ workers: enriched })
    }

    if (!isOwner) {
      return res.status(403).json({
        error: 'Seul le propriétaire peut ajouter, modifier ou supprimer les agents et codes PIN.',
      })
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

    if (req.method === 'DELETE') {
      const targetId = req.body?.id || req.query?.id
      if (!targetId) return res.status(400).json({ error: 'Identifiant du collaborateur requis' })
      const deleted = await deleteWorker(targetId)
      if (!deleted) return res.status(404).json({ error: 'Collaborateur introuvable' })
      return res.status(200).json({ deleted: true })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Workers Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur lors de la gestion de l’équipe' })
  }
}
