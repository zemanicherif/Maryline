import {
  addCustomerPerk,
  deleteCustomerPerk,
  deleteLead,
  getLeadById,
  getWorkerPublicById,
  updateLead,
} from '../../../lib/database'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

export default async function handler(req, res) {
  const { id } = req.query

  try {
    if (req.method === 'GET') {
      const lead = await getLeadById(id)
      if (!lead) return res.status(404).json({ error: 'Lead non trouvé' })
      return res.status(200).json(lead)
    }

    if (req.method === 'PUT') {
      const body = req.body || {}
      if (body.perkAction === 'add') {
        const sessionId = getSessionMemberIdFromRequest(req)
        const sessionMember = sessionId ? await getWorkerPublicById(sessionId) : null
        const updatedLead = await addCustomerPerk(id, {
          ...body,
          recorded_by: body.recorded_by || sessionMember?.firstName || sessionMember?.shortName || 'Équipe',
        })
        if (!updatedLead) return res.status(404).json({ error: 'Client introuvable' })
        return res.status(200).json({ message: 'Avantage enregistré', lead: updatedLead })
      }
      if (body.perkAction === 'remove') {
        const updatedLead = await deleteCustomerPerk(id, body.perkId)
        if (!updatedLead) return res.status(404).json({ error: 'Client introuvable' })
        return res.status(200).json({ message: 'Avantage supprimé', lead: updatedLead })
      }
      await updateLead(id, body)
      const updatedLead = await getLeadById(id)
      return res.status(200).json({ message: 'Lead mis à jour', lead: updatedLead })
    }

    if (req.method === 'DELETE') {
      await deleteLead(id)
      return res.status(200).json({ message: 'Lead supprimé' })
    }

    res.setHeader('Allow', ['GET', 'PUT', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Lead ID Error:', error)
    if (
      error.message === 'Source de prospect invalide' ||
      error.message === 'Étape de vente invalide' ||
      error.message === 'Aucune information modifiable fournie' ||
      error.message === 'Le libellé du cadeau ou de la remise est requis'
    ) {
      return res.status(400).json({ error: error.message })
    }
    return res.status(500).json({ error: 'Erreur interne du serveur' })
  }
}