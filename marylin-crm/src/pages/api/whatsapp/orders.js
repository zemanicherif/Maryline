import {
  createWhatsAppOrder,
  getWhatsAppOrders,
  updateWhatsAppOrderStatus,
} from '../../../lib/whatsapp-service'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const customerId = String(req.query.customerId || '')
      const orders = isWhatsAppDemoMode()
        ? whatsAppDemoStore.getOrders(customerId || undefined)
        : await getWhatsAppOrders(customerId || undefined)
      return res.status(200).json({ orders, demo: isWhatsAppDemoMode() })
    }

    if (req.method === 'POST') {
      const order = isWhatsAppDemoMode()
        ? whatsAppDemoStore.createOrder(req.body || {})
        : await createWhatsAppOrder(req.body || {})
      return res.status(201).json({ order, demo: isWhatsAppDemoMode() })
    }

    if (req.method === 'PATCH') {
      const orderId = String(req.body?.id || '')
      const status = String(req.body?.status || '')
      if (!orderId) return res.status(400).json({ error: 'Identifiant de commande requis.' })
      const order = isWhatsAppDemoMode()
        ? whatsAppDemoStore.updateOrderStatus(orderId, status)
        : await updateWhatsAppOrderStatus(orderId, status)
      if (!order) return res.status(404).json({ error: 'Commande WhatsApp introuvable.' })
      return res.status(200).json({ order })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('WhatsApp orders API error:', error)
    return res.status(error.status || 400).json({ error: error.message || 'Impossible de gérer cette commande WhatsApp.' })
  }
}
