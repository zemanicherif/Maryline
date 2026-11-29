import {
  createMeeting,
  deleteMeeting,
  getMeetings,
  getWorkspaceCounts,
  updateMeeting,
} from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [meetings, counts] = await Promise.all([getMeetings(), getWorkspaceCounts()])
      return res.status(200).json({ meetings, counts })
    }

    if (req.method === 'POST') {
      const meeting = await createMeeting(req.body || {})
      const [meetings, counts] = await Promise.all([getMeetings(), getWorkspaceCounts()])
      return res.status(201).json({ meeting, meetings, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      const meeting = await updateMeeting(id, updates)
      const [meetings, counts] = await Promise.all([getMeetings(), getWorkspaceCounts()])
      return res.status(200).json({ meeting, meetings, counts })
    }

    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id
      await deleteMeeting(id)
      const [meetings, counts] = await Promise.all([getMeetings(), getWorkspaceCounts()])
      return res.status(200).json({ meetings, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Meetings Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur rendez-vous' })
  }
}
