import {
  createSupportTicket,
  getSupportWhatsAppNumber,
  getSupportTickets,
  getWorkspaceCounts,
  getWorkerPublicById,
  updateSupportTicket,
  updateSupportWhatsAppNumber,
} from '../../lib/database'
import { buildSupportWhatsAppUrl } from '../../lib/support-whatsapp'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export default async function handler(req, res) {
  try {
    const memberId = getSessionMemberIdFromRequest(req)
    if (!memberId) {
      return res.status(401).json({ error: 'Veuillez vous connecter pour accéder au support.' })
    }
    const member = await getWorkerPublicById(memberId)
    if (!member) {
      return res.status(401).json({ error: 'Votre session a expiré. Veuillez vous reconnecter.' })
    }

    if (req.method === 'GET') {
      const [tickets, counts] = await Promise.all([getSupportTickets(), getWorkspaceCounts()])
      const response = { tickets, counts }
      if (member.space === 'proprietaire') {
        response.supportWhatsappNumber = await getSupportWhatsAppNumber()
      }
      return res.status(200).json(response)
    }

    if (req.method === 'PUT') {
      if (member.space !== 'proprietaire') {
        return res.status(403).json({ error: 'Seule la propriétaire peut modifier le numéro WhatsApp du support.' })
      }
      const supportWhatsappNumber = await updateSupportWhatsAppNumber(req.body?.supportWhatsappNumber)
      return res.status(200).json({ supportWhatsappNumber })
    }

    if (req.method === 'POST') {
      const author = [member.firstName, member.lastName].filter(Boolean).join(' ').trim() || member.name || 'Équipe Maryline'
      const ticket = await createSupportTicket({ ...(req.body || {}), author })
      const [tickets, counts] = await Promise.all([getSupportTickets(), getWorkspaceCounts()])
      const supportWhatsappNumber = await getSupportWhatsAppNumber()
      return res.status(201).json({
        ticket,
        tickets,
        counts,
        whatsappUrl: buildSupportWhatsAppUrl(ticket, supportWhatsappNumber),
      })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant ticket requis' })
      const ticket = await updateSupportTicket(id, updates)
      if (!ticket) return res.status(404).json({ error: 'Ticket introuvable' })
      const [tickets, counts] = await Promise.all([getSupportTickets(), getWorkspaceCounts()])
      return res.status(200).json({ ticket, tickets, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'PUT'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Support Error:', error)
    return res.status(error.status || 400).json({ error: error.message || 'Erreur support' })
  }
}
