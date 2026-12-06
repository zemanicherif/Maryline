import {
  createCrmTask,
  getCrmTasks,
  updateCrmTaskStatus,
} from '../../lib/database'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export default async function handler(req, res) {
  try {
    if (!getSessionMemberIdFromRequest(req)) {
      return res.status(401).json({ error: 'Veuillez vous connecter pour gérer les relances et tâches.' })
    }

    if (req.method === 'GET') {
      return res.status(200).json({ tasks: await getCrmTasks() })
    }

    if (req.method === 'POST') {
      const task = await createCrmTask(req.body || {})
      return res.status(201).json({ task })
    }

    if (req.method === 'PATCH') {
      const id = Number(req.body?.id)
      const status = String(req.body?.status || '')
      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: 'Identifiant de tâche invalide.' })
      }
      const task = await updateCrmTaskStatus(id, status)
      if (!task) return res.status(404).json({ error: 'Tâche introuvable.' })
      return res.status(200).json({ task })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API CRM tasks error:', error)
    return res.status(error.status || 400).json({
      error: error.message || 'Impossible de gérer cette tâche.',
    })
  }
}
