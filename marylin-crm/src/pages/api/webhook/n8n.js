import { timingSafeEqual } from 'node:crypto'
import { createLead } from '../../../lib/database'

const allowedSources = new Set([
  'whatsapp',
  'facebook_ads',
  'instagram_reels',
  'tiktok_reels'
])

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: 'Méthode non autorisée' })
  }

  const secret = process.env.N8N_WEBHOOK_SECRET
  if (!secret) {
    return res.status(503).json({ error: 'Webhook non configuré sur ce serveur' })
  }

  const authorization = req.headers.authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(authorization)
  const provided = match ? Buffer.from(match[1]) : Buffer.alloc(0)
  const expected = Buffer.from(secret)
  const authorized = provided.length === expected.length && timingSafeEqual(provided, expected)

  if (!authorized) {
    return res.status(401).json({ error: 'Non autorisé' })
  }

  const lead = req.body
  if (!lead || typeof lead !== 'object' || Array.isArray(lead)) {
    return res.status(400).json({ error: 'Le corps de la requête doit être un objet JSON' })
  }

  const { nom = '', telephone = '', email = '', source, notes = '', montant_potentiel = 0 } = lead
  if (typeof nom !== 'string' || typeof telephone !== 'string' || typeof email !== 'string' ||
      typeof notes !== 'string' || !allowedSources.has(source)) {
    return res.status(400).json({ error: 'Les champs du prospect ou sa source sont invalides' })
  }

  if (!telephone.trim() && !email.trim()) {
    return res.status(400).json({ error: 'Un téléphone ou un e-mail est requis' })
  }

  const amount = Number(montant_potentiel)
  if (!Number.isFinite(amount) || amount < 0) {
    return res.status(400).json({ error: 'Le montant potentiel doit être un nombre positif ou nul' })
  }

  try {
    const leadId = await createLead({
      nom,
      telephone,
      email,
      source,
      statut: 'nouveau',
      montant_potentiel: amount,
      notes: notes || 'Importé automatiquement'
    })

    return res.status(201).json({
      success: true,
      id: leadId,
      message: 'Prospect reçu et dédoublonné'
    })
  } catch (error) {
    console.error('Webhook n8n error:', error)
    if (error.message === 'Source de prospect invalide' || error.message === 'Un téléphone ou un e-mail est requis') {
      return res.status(400).json({ error: error.message })
    }
    return res.status(500).json({ error: 'Erreur lors du traitement du webhook' })
  }
}
