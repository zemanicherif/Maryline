import { createNote, deleteNote, getNotes, getWorkspaceCounts, updateNote } from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [notes, counts] = await Promise.all([getNotes(), getWorkspaceCounts()])
      return res.status(200).json({ notes, counts })
    }

    if (req.method === 'POST') {
      const note = await createNote(req.body || {})
      const [notes, counts] = await Promise.all([getNotes(), getWorkspaceCounts()])
      return res.status(201).json({ note, notes, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      const note = await updateNote(id, updates)
      const [notes, counts] = await Promise.all([getNotes(), getWorkspaceCounts()])
      return res.status(200).json({ note, notes, counts })
    }

    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id
      await deleteNote(id)
      const [notes, counts] = await Promise.all([getNotes(), getWorkspaceCounts()])
      return res.status(200).json({ notes, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Notes Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur notes' })
  }
}
