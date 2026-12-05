import {
  createWhatsAppCustomer,
  getWhatsAppCustomer,
  getWhatsAppCustomers,
  getWhatsAppMessages,
  getWhatsAppUsage,
} from '../../../lib/whatsapp-service'
import { getWhatsAppSetupStatus } from '../../../lib/whatsapp-config'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const setup = getWhatsAppSetupStatus()
      if (isWhatsAppDemoMode()) {
        const customers = whatsAppDemoStore.getCustomers()
        const customerId = String(req.query.customerId || '')
        const selectedCustomer = customerId ? whatsAppDemoStore.getCustomer(customerId) : null
        if (customerId && !selectedCustomer) return res.status(404).json({ error: 'Client de démonstration introuvable.' })
        return res.status(200).json({
          configured: true,
          demo: true,
          setup,
          customers,
          messages: selectedCustomer
            ? whatsAppDemoStore.getMessages(customerId).map((message) => {
                if (!message.media_path) return message
                const audio = whatsAppDemoStore.getMedia(message.id)
                return audio
                  ? { ...message, demo_audio_url: `data:${audio.mimeType};base64,${audio.bytes.toString('base64')}` }
                  : message
              })
            : [],
          selectedCustomer,
          usage: whatsAppDemoStore.getUsage(),
        })
      }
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
      if (isWhatsAppDemoMode()) {
        if (req.body?.demoAction === 'receive') {
          const message = whatsAppDemoStore.receiveMessage({
            customerId: String(req.body.customerId || ''),
            body: req.body.body,
          })
          return res.status(201).json({ message, demo: true })
        }
        const customer = whatsAppDemoStore.addCustomer(req.body || {})
        return res.status(201).json({ customer, demo: true })
      }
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
