import {
  getIntegrations,
  getWorkspaceCounts,
  triggerIntegrationSync,
  updateIntegration,
} from '../../lib/database'
import { getWhatsAppSetupStatus } from '../../lib/whatsapp-config'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [integrations, counts] = await Promise.all([getIntegrations(), getWorkspaceCounts()])
      return res.status(200).json({ integrations, counts, whatsappSetup: getWhatsAppSetupStatus() })
    }

    if (req.method === 'PATCH') {
      const { id, connected } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant intégration requis' })
      const integration = await updateIntegration(id, { connected })
      if (!integration) return res.status(404).json({ error: 'Intégration introuvable' })
      const integrations = await getIntegrations()
      return res.status(200).json({ integration, integrations })
    }

    if (req.method === 'POST') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant intégration requis' })
      const integration = await triggerIntegrationSync(id)
      if (!integration) return res.status(404).json({ error: 'Intégration introuvable' })
      const integrations = await getIntegrations()
      return res.status(200).json({ integration, integrations })
    }

    res.setHeader('Allow', ['GET', 'PATCH', 'POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Integrations Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur intégrations' })
  }
}
