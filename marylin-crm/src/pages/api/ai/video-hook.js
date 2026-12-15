import { GoogleGenAI } from '@google/genai'
import {
  generateFallbackFashionCampaignHooks,
  generateFallbackFashionHooks,
} from '../../../lib/video-studio'
import { formatCfa } from '../../../lib/crm-metrics'

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  const campaignProducts = Array.isArray(req.body?.products)
    ? req.body.products.filter((item) => item && typeof item === 'object').slice(0, 20)
    : []
  const isCampaign = campaignProducts.length > 1
  const product = req.body?.product || req.body || {}
  const fallbackHooks = isCampaign
    ? generateFallbackFashionCampaignHooks(campaignProducts)
    : generateFallbackFashionHooks(product)
  const apiKey = process.env.GEMINI_API_KEY

  if (!apiKey) {
    return res.status(200).json({ hooks: fallbackHooks, source: 'preset' })
  }

  try {
    const ai = new GoogleGenAI({ apiKey })
    const prompt = [
      `Tu es directeur artistique mode pour la boutique MARYLINE · FP ONLINE STORE.`,
      `Écris exactement 3 phrases d'accroche marketing courtes et élégantes en français pour une vidéo Reel / TikTok / Statut WhatsApp (chacune maximum 52 caractères, sans guillemets ni emojis excessifs).`,
      isCampaign
        ? `Articles de la sélection :\n${campaignProducts.map((item) => `- ${item.name || 'Article'} · ${item.category || 'Mode'} · ${formatCfa(item.price || 0)} · ${item.description || ''}`).join('\n')}`
        : `Article : ${product.name || 'Pièce boutique'}`,
      ...(!isCampaign
        ? [
            `Catégorie : ${product.category || 'Mode'}`,
            `Prix : ${formatCfa(product.price || 0)}`,
            `Description : ${product.description || ''}`,
            `Variantes : ${product.variants || ''}`,
          ]
        : []),
      `Réponds uniquement par un tableau JSON de 3 chaînes, exemple : ["Accroche 1", "Accroche 2", "Accroche 3"].`,
    ].join('\n')

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: { temperature: 0.8 },
    })

    const rawText = String(response?.text || '').trim()
    const jsonMatch = rawText.match(/\[[\s\S]*\]/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      const cleanHooks = Array.isArray(parsed)
        ? parsed.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 3)
        : []
      if (cleanHooks.length > 0) {
        return res.status(200).json({ hooks: cleanHooks, source: 'gemini' })
      }
    }
  } catch (err) {
    console.warn('Video hook Gemini fallback:', err?.message || err)
  }

  return res.status(200).json({ hooks: fallbackHooks, source: 'preset' })
}
