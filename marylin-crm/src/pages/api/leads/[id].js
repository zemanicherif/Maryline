import { updateLead, deleteLead, getLeadById } from '../../../lib/database'

export default async function handler(req, res) {
  const { id } = req.query

  try {
    if (req.method === 'GET') {
      const lead = await getLeadById(id)
      if (!lead) return res.status(404).json({ error: 'Lead non trouvé' })
      return res.status(200).json(lead)
    }

    if (req.method === 'PUT') {
      await updateLead(id, req.body)
      return res.status(200).json({ message: 'Lead mis à jour' })
    }

    if (req.method === 'DELETE') {
      await deleteLead(id)
      return res.status(200).json({ message: 'Lead supprimé' })
    }

    res.setHeader('Allow', ['GET', 'PUT', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Lead ID Error:', error)
    if (error.message === 'Source de prospect invalide' || error.message === 'Étape de vente invalide' || error.message === 'Aucune information modifiable fournie') {
      return res.status(400).json({ error: error.message })
    }
    return res.status(500).json({ error: 'Erreur interne du serveur' })
  }
}