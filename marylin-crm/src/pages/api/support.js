import {
  createSupportTicket,
  getSupportTickets,
  getWorkspaceCounts,
  updateSupportTicket,
} from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [tickets, counts] = await Promise.all([getSupportTickets(), getWorkspaceCounts()])
      return res.status(200).json({ tickets, counts })
    }

    if (req.method === 'POST') {
      const ticket = await createSupportTicket(req.body || {})
      const [tickets, counts] = await Promise.all([getSupportTickets(), getWorkspaceCounts()])
      return res.status(201).json({ ticket, tickets, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant ticket requis' })
      const ticket = await updateSupportTicket(id, updates)
      if (!ticket) return res.status(404).json({ error: 'Ticket introuvable' })
      const [tickets, counts] = await Promise.all([getSupportTickets(), getWorkspaceCounts()])
      return res.status(200).json({ ticket, tickets, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Support Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur support' })
  }
}
