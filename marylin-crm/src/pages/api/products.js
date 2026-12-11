import {
  createProduct,
  deleteProduct,
  getProducts,
  getWorkerPublicById,
  getWorkspaceCounts,
  updateProduct,
} from '../../lib/database'
import { canViewMargins } from '../../lib/auth-session'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '16mb',
    },
  },
}

export default async function handler(req, res) {
  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const sessionMember = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null
    const allowMargins = canViewMargins(sessionMember)

    if (req.method === 'GET') {
      const [products, counts] = await Promise.all([
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ products, counts, canViewMargins: allowMargins })
    }

    if (req.method === 'POST') {
      const product = await createProduct(req.body || {}, { allowCostEdit: allowMargins })
      const [products, counts] = await Promise.all([
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(201).json({ product, products, counts, canViewMargins: allowMargins })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant produit requis' })
      const product = await updateProduct(id, updates, { allowCostEdit: allowMargins })
      if (!product) return res.status(404).json({ error: 'Produit introuvable' })
      const [products, counts] = await Promise.all([
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ product, products, counts, canViewMargins: allowMargins })
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant produit requis' })
      await deleteProduct(id)
      const [products, counts] = await Promise.all([
        getProducts({ includeCosts: allowMargins }),
        getWorkspaceCounts(),
      ])
      return res.status(200).json({ products, counts, canViewMargins: allowMargins })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Products Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur produits' })
  }
}
