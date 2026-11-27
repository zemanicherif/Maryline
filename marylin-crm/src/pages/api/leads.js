import { getLeads, createLead } from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const { source, statut, search } = req.query
      const leads = await getLeads({ source, statut, search })
      return res.status(200).json({ leads })
    }

    if (req.method === 'POST') {
      const leadId = await createLead(req.body)
      return res.status(201).json({ id: leadId, message: 'Lead créé avec succès' })
    }

    res.setHeader('Allow', ['GET', 'POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Leads Error:', error)
    if (error.message === 'Source de prospect invalide' || error.message === 'Étape de vente invalide' || error.message === 'Un téléphone ou un e-mail est requis') {
      return res.status(400).json({ error: error.message })
    }
    return res.status(500).json({ error: 'Erreur interne du serveur' })
  }
}