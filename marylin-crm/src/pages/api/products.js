import {
  createProduct,
  deleteProduct,
  getProducts,
  getWorkspaceCounts,
  updateProduct,
} from '../../lib/database'

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '16mb',
    },
  },
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [products, counts] = await Promise.all([getProducts(), getWorkspaceCounts()])
      return res.status(200).json({ products, counts })
    }

    if (req.method === 'POST') {
      const product = await createProduct(req.body || {})
      const [products, counts] = await Promise.all([getProducts(), getWorkspaceCounts()])
      return res.status(201).json({ product, products, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant produit requis' })
      const product = await updateProduct(id, updates)
      if (!product) return res.status(404).json({ error: 'Produit introuvable' })
      const [products, counts] = await Promise.all([getProducts(), getWorkspaceCounts()])
      return res.status(200).json({ product, products, counts })
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Identifiant produit requis' })
      await deleteProduct(id)
      const [products, counts] = await Promise.all([getProducts(), getWorkspaceCounts()])
      return res.status(200).json({ products, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Products Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur produits' })
  }
}
