import {
  createWhatsAppCustomer,
  getWhatsAppCustomer,
  getWhatsAppCustomers,
  getWhatsAppMessages,
  getWhatsAppUsage,
} from '../../../lib/whatsapp-service'
import { getWhatsAppSetupStatus } from '../../../lib/whatsapp-config'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const setup = getWhatsAppSetupStatus()
      if (!setup.ready) {
        return res.status(200).json({
          configured: false,
          setup,
          customers: [],
          messages: [],
          selectedCustomer: null,
          usage: null,
        })
      }

      const customers = await getWhatsAppCustomers()
      const customerId = String(req.query.customerId || '')
      if (!customerId) {
        return res.status(200).json({
          configured: true,
          setup,
          customers,
          messages: [],
          selectedCustomer: null,
          usage: await getWhatsAppUsage(),
        })
      }

      const selectedCustomer = await getWhatsAppCustomer(customerId)
      if (!selectedCustomer) return res.status(404).json({ error: 'Client WhatsApp introuvable.' })
      const [messages, usage] = await Promise.all([
        getWhatsAppMessages(customerId),
        getWhatsAppUsage(),
      ])
      return res.status(200).json({ configured: true, setup, customers, messages, selectedCustomer, usage })
    }

    if (req.method === 'POST') {
      const customer = await createWhatsAppCustomer(req.body || {})
      return res.status(201).json({ customer })
    }

    res.setHeader('Allow', ['GET', 'POST'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('WhatsApp conversations API error:', error)
    return res.status(error.status || 400).json({ error: error.message || 'Impossible de charger les conversations WhatsApp.' })
  }
}
