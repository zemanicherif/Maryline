import {
  createOrder,
  deleteOrder,
  getOrders,
  getProducts,
  getWorkspaceCounts,
  updateOrder,
} from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [orders, products, counts] = await Promise.all([
        getOrders(),
        getProducts(),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ orders, products, counts })
    }

    if (req.method === 'POST') {
      const order = await createOrder(req.body || {})
      const [orders, products, counts] = await Promise.all([
        getOrders(),
        getProducts(),
        getWorkspaceCounts(),
      ])
      return res.status(201).json({ order, orders, products, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant commande requis' })
      const order = await updateOrder(id, updates)
      if (!order) return res.status(404).json({ error: 'Commande introuvable' })
      const [orders, counts] = await Promise.all([getOrders(), getWorkspaceCounts()])
      return res.status(200).json({ order, orders, counts })
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant commande requis' })
      await deleteOrder(id)
      const [orders, counts] = await Promise.all([getOrders(), getWorkspaceCounts()])
      return res.status(200).json({ orders, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Orders Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur commandes' })
  }
}
