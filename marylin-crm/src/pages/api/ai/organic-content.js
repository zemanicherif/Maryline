import { GoogleGenAI } from '@google/genai'
import { getWorkerPublicById } from '../../../lib/database'
import { memberHasPermission } from '../../../lib/auth-session'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'
import { formatCfa } from '../../../lib/crm-metrics'
import {
  extractAvailableProductStock,
  extractProductSizesSummary,
  getOrganicAngleMeta,
  getOrganicPlatformMeta,
} from '../../../lib/organic-studio'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const memberId = getSessionMemberIdFromRequest(req)
    const member = memberId ? await getWorkerPublicById(memberId) : null
    if (!member) {
      return res.status(401).json({ error: 'Veuillez vous connecter avec votre code PIN personnel.' })
    }
    if (!memberHasPermission(member, 'organic')) {
      return res.status(403).json({ error: 'Accès non autorisé.' })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return res.status(503).json({
        error: 'Clé API Gemini non configurée dans Settings > Secrets. Utilisez le générateur studio local ci-dessous.',
      })
    }

    const {
      product = {},
      platformId = 'tiktok',
      angleId = 'testimonial_proof',
      testimonial = null,
      trackingCode = '',
      boutiqueName = 'MARYLINE',
    } = req.body || {}

    const platform = getOrganicPlatformMeta(platformId)
    const angle = getOrganicAngleMeta(angleId)
    const stockAvail = extractAvailableProductStock(product)
    const sizesText = extractProductSizesSummary(product)
    const priceText = formatCfa(product?.price || 0)

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })

    const prompt = [
      `Crée un script vidéo court organique (12 à 18 secondes) optimisé pour la conversion sur ${platform.label} (sans budget publicitaire payant).`,
      `Boutique : ${boutiqueName} (Ouagadougou & livraison Abidjan/DHL).`,
      `Produit : ${product?.name || 'Pièce boutique'} · Prix : ${priceText} · Tailles disponibles : ${sizesText} · Stock disponible : ${stockAvail}.`,
      `Description : ${product?.description || 'Coupe atelier soignée.'}`,
      `Angle marketing choisi : ${angle.label} (${angle.description}).`,
      testimonial?.quote
        ? `Témoignage client vérifié à intégrer : "${testimonial.quote}" — ${testimonial.customerName || 'Client'} (${testimonial.city || 'Ouagadougou'}, ${testimonial.rating || 5}/5).`
        : `Pas de témoignage sélectionné : appuie-toi sur la preuve qualité, la coupe réelle et la confiance livraison/paiement.`,
      `Code de suivi WhatsApp à faire dire/écrire : ${trackingCode || `${platform.prefix}-ML`}.`,
      `Contraintes :`,
      `- hook : phrase d'accroche ultra percutante de maximum 52 caractères affichable sur la vidéo.`,
      `- scriptBeats : exactement 4 séquences chronologiques ("0–3s", "3–9s", "9–14s", "14–18s") avec label court, indication visuelle simple (filmable au smartphone) et texte parlé naturel en français d'Afrique de l'Ouest.`,
      `- caption : légende prête à poster incluant le prix en CFA, le témoignage ou la preuve, et l'appel à écrire "${trackingCode || `${platform.prefix}-ML`}" sur WhatsApp.`,
      `- hashtags : 5 hashtags pertinents.`,
    ].join('\n')

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction:
        'Tu es stratège Social Commerce pour MARYLINE à Ouagadougou. Tu conçois des scripts Reels/TikTok courts, authentiques, orientés ventes WhatsApp et zéro pub payante.',
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            hook: { type: 'string' },
            scriptBeats: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  time: { type: 'string' },
                  label: { type: 'string' },
                  visual: { type: 'string' },
                  voiceover: { type: 'string' },
                },
                required: ['time', 'label', 'visual', 'voiceover'],
              },
            },
            caption: { type: 'string' },
            hashtags: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['hook', 'scriptBeats', 'caption', 'hashtags'],
        },
      },
    })

    const rawText = String(interaction?.output_text || '').trim()
    const parsed = JSON.parse(rawText)
    if (!parsed || typeof parsed.hook !== 'string' || !Array.isArray(parsed.scriptBeats)) {
      return res.status(502).json({ error: 'Réponse Gemini incomplète. Réessayez.' })
    }

    return res.status(200).json({
      source: 'gemini',
      generated: {
        hook: String(parsed.hook).trim().slice(0, 68),
        scriptBeats: parsed.scriptBeats.slice(0, 4),
        caption: String(parsed.caption || '').trim(),
        hashtags: Array.isArray(parsed.hashtags)
          ? parsed.hashtags.map((h) => String(h).trim()).filter(Boolean).slice(0, 6)
          : platform.hashtags,
      },
    })
  } catch (error) {
    console.error('API Organic Content Gemini Error:', error)
    const status = Number(error?.status) || 500
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: error?.message || 'Erreur lors de la génération Gemini.',
    })
  }
}
