import {
  createOrder,
  deleteOrder,
  getOrders,
  getProducts,
  getWorkerPublicById,
  getWorkspaceCounts,
  updateOrder,
} from '../../lib/database'
import { canViewMargins } from '../../lib/auth-session'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export default async function handler(req, res) {
  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const sessionMember = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null
    const allowMargins = canViewMargins(sessionMember)

    if (req.method === 'GET') {
      const [orders, products, counts] = await Promise.all([
        getOrders(),
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ orders, products, counts, canViewMargins: allowMargins })
    }

    if (req.method === 'POST') {
      const allowBelowCost = Boolean(allowMargins && req.body?.confirmBelowCost)
      const order = await createOrder(
        {
          ...(req.body || {}),
          collected_by: sessionMember?.name || '',
        },
        {
          allowBelowCost,
          canSeeExactMargins: allowMargins,
        }
      )
      const [orders, products, counts] = await Promise.all([
        getOrders(),
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(201).json({ order, orders, products, counts, canViewMargins: allowMargins })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant commande requis' })
      const order = await updateOrder(id, {
        ...updates,
        collected_by: updates.collected_by || sessionMember?.name || '',
      })
      if (!order) return res.status(404).json({ error: 'Commande introuvable' })
      const [orders, products, counts] = await Promise.all([
        getOrders(),
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ order, orders, products, counts, canViewMargins: allowMargins })
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant commande requis' })
      await deleteOrder(id)
      const [orders, products, counts] = await Promise.all([
        getOrders(),
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ orders, products, counts, canViewMargins: allowMargins })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Orders Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur commandes' })
  }
}
