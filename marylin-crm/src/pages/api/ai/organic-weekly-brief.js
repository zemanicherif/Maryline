import { GoogleGenAI } from '@google/genai'
import { memberHasPermission } from '../../../lib/auth-session'
import {
  getLeads,
  getOrders,
  getOrganicStudioData,
  getProducts,
  getSettings,
  getWorkerPublicById,
} from '../../../lib/database'
import { buildWeeklyAdaptationBrief } from '../../../lib/organic-studio'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

const GEMINI_INTERACTION_MODEL = process.env.GEMINI_INTERACTION_MODEL || 'gemini-4-hydrogen'

const WEEKLY_BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    cloneAdvice: { type: 'string' },
    pauseAdvice: { type: 'string' },
    weeklyPlan: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['headline', 'cloneAdvice', 'pauseAdvice', 'weeklyPlan'],
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const memberId = getSessionMemberIdFromRequest(req)
    const member = memberId ? await getWorkerPublicById(memberId) : null
    if (!member) {
      return res.status(401).json({ error: 'Session non authentifiée' })
    }
    if (!memberHasPermission(member, 'organic')) {
      return res.status(403).json({ error: 'Accès non autorisé au module Contenus Organiques.' })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return res.status(503).json({
        error: 'Clé GEMINI_API_KEY non configurée sur le serveur pour la synthèse hebdomadaire du Mentor IA.',
      })
    }

    const [studio, products, leads, orders, settings] = await Promise.all([
      getOrganicStudioData(),
      getProducts(),
      getLeads(),
      getOrders(),
      getSettings(),
    ])

    const brief = buildWeeklyAdaptationBrief({
      posts: studio.posts,
      leads,
      orders,
      products,
      benchmark: studio.benchmark,
    })

    const boutiqueName = settings?.boutique_name || 'MARYLINE'
    const winnersText = brief.winners
      .map((w) => `- [${w.kindLabel}] ${w.title} (${w.metricSummary}) : ${w.reason}`)
      .join('\n') || '- Aucun gagnant clair encore mesuré'
    const blockersText = brief.blockers
      .map((b) => `- [${b.kindLabel}] ${b.title} (${b.metricSummary}) : ${b.reason}`)
      .join('\n') || '- Aucun canal ou format bloquant'

    const prompt = [
      `Tu es le Mentor IA business de ${boutiqueName} (mode homme & accessoires, Ouagadougou / Abidjan).`,
      `Analyse ce bilan réel (${brief.periodLabel}) et donne des décisions ultra-concrètes en français pour s'adapter dès cette semaine :`,
      `CA Organique : ${brief.impact.organicRevenueCfa.toLocaleString('fr-FR')} CFA · Ventes organiques : ${brief.impact.organicWonCount} · Taux conv. organique : ${brief.impact.organicConversionRate}%`,
      `Dépenses Meta Ads : ${brief.impact.metaSpendCfa.toLocaleString('fr-FR')} CFA · CPA Meta estimé : ${brief.impact.effectivePaidCpaCfa.toLocaleString('fr-FR')} CFA · Économie pub réalisée : ${brief.impact.estimatedAdSavingsCfa.toLocaleString('fr-FR')} CFA`,
      '',
      'CE QUI CARTONNE :',
      winnersText,
      '',
      'CE QUI BLOQUE / COÛTE CHER :',
      blockersText,
      '',
      'Consignes JSON :',
      '1. headline : 1 phrase courte résumant la priorité stratégique de la semaine avec des chiffres réels ci-dessus.',
      '2. cloneAdvice : 2 phrases précisant exactement quel produit, style d’accroche et réseau cloner dès aujourd’hui.',
      '3. pauseAdvice : 2 phrases précisant ce qu’il faut mettre en pause ou couper (pub Meta ou format peu convertissant).',
      '4. weeklyPlan : exactement 3 actions datées ou chiffrées pour l’équipe commerciale cette semaine.',
    ].join('\n')

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 30000,
        retryOptions: { attempts: 1 },
      },
    })

    const interaction = await ai.interactions.create({
      model: GEMINI_INTERACTION_MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: WEEKLY_BRIEF_SCHEMA,
      },
    })

    const textOut = String(interaction?.output_text || '').trim()
    if (!textOut) {
      throw new Error('Réponse vide retournée par le Mentor IA Gemini.')
    }

    const parsed = JSON.parse(textOut)
    return res.status(200).json({
      analysis: {
        headline: String(parsed?.headline || '').trim(),
        cloneAdvice: String(parsed?.cloneAdvice || '').trim(),
        pauseAdvice: String(parsed?.pauseAdvice || '').trim(),
        weeklyPlan: Array.isArray(parsed?.weeklyPlan)
          ? parsed.weeklyPlan.map((step) => String(step || '').trim()).filter(Boolean).slice(0, 4)
          : [],
      },
      generatedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Weekly Brief Gemini Error:', error)
    const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500
    return res.status(status).json({
      error: error?.message || 'Erreur lors de l’analyse hebdomadaire du Mentor IA.',
    })
  }
}
