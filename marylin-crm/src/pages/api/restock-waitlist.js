import {
  createRestockWaitlistEntry,
  deleteRestockWaitlistEntry,
  getRestockWaitlist,
  getWorkerPublicById,
  getWorkspaceCounts,
  updateRestockWaitlistEntry,
} from '../../lib/database'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export default async function handler(req, res) {
  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const sessionMember = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null

    if (req.method === 'GET') {
      const [waitlist, counts] = await Promise.all([
        getRestockWaitlist(),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ waitlist, counts })
    }

    if (req.method === 'POST') {
      const entry = await createRestockWaitlistEntry(req.body || {}, sessionMember)
      const [waitlist, counts] = await Promise.all([
        getRestockWaitlist(),
        getWorkspaceCounts(),
      ])
      return res.status(201).json({ entry, waitlist, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant liste d’attente requis' })
      const entry = await updateRestockWaitlistEntry(id, updates)
      if (!entry) return res.status(404).json({ error: 'Entrée introuvable' })
      const [waitlist, counts] = await Promise.all([
        getRestockWaitlist(),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ entry, waitlist, counts })
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant liste d’attente requis' })
      await deleteRestockWaitlistEntry(id)
      const [waitlist, counts] = await Promise.all([
        getRestockWaitlist(),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ waitlist, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Restock Waitlist Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur liste d’attente réassort' })
  }
}
