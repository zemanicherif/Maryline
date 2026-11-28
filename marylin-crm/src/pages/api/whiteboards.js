import {
  createWhiteboard,
  deleteWhiteboard,
  getWhiteboards,
  getWorkspaceCounts,
  updateWhiteboard,
} from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [whiteboards, counts] = await Promise.all([getWhiteboards(), getWorkspaceCounts()])
      return res.status(200).json({ whiteboards, counts })
    }

    if (req.method === 'POST') {
      const board = await createWhiteboard(req.body || {})
      const [whiteboards, counts] = await Promise.all([getWhiteboards(), getWorkspaceCounts()])
      return res.status(201).json({ board, whiteboards, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      const board = await updateWhiteboard(id, updates)
      const [whiteboards, counts] = await Promise.all([getWhiteboards(), getWorkspaceCounts()])
      return res.status(200).json({ board, whiteboards, counts })
    }

    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id
      await deleteWhiteboard(id)
      const [whiteboards, counts] = await Promise.all([getWhiteboards(), getWorkspaceCounts()])
      return res.status(200).json({ whiteboards, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Whiteboards Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur tableaux blancs' })
  }
}
