import { GoogleGenAI } from '@google/genai'
import {
  getInboxItems,
  getLeadStats,
  getLeads,
  getMeetings,
  getMessageThreads,
  getNotes,
  getOrders,
  getProducts,
  getWorkers,
} from '../../../lib/database'
import {
  buildCrmSnapshot,
  buildGeminiSystemInstruction,
  sanitizeChatHistory,
} from '../../../lib/ai-context'
import { generateDeterministicBriefing } from '../../../lib/team-directory'

const GEMINI_MODEL = 'gemini-2.5-flash'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const { message, history = [], activeSpaceId = 'maryline' } = req.body || {}
    const trimmedMessage = String(message || '').trim()

    if (!trimmedMessage) {
      return res.status(400).json({ error: 'Veuillez saisir une question ou une demande pour l’assistant IA.' })
    }

    const [workers, leads, stats, orders, meetings, messageThreads, inboxItems, notes, products] = await Promise.all([
      getWorkers(),
      getLeads(),
      getLeadStats(),
      getOrders(),
      getMeetings(),
      getMessageThreads(),
      getInboxItems(),
      getNotes(),
      getProducts(),
    ])

    const snapshot = buildCrmSnapshot({
      workers,
      leads,
      stats,
      orders,
      meetings,
      messageThreads,
      inboxItems,
      notes,
      products,
      activeSpaceId,
    })

    const apiKey = process.env.GEMINI_API_KEY
    let replyText = ''

    if (apiKey) {
      try {
        const systemInstruction = buildGeminiSystemInstruction(snapshot)
        const contents = [
          ...sanitizeChatHistory(history),
          { role: 'user', parts: [{ text: trimmedMessage }] },
        ]

        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        })

        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction,
            temperature: 0.35,
            maxOutputTokens: 1200,
          },
        })

        replyText = typeof response?.text === 'string' ? response.text.trim() : ''
      } catch (geminiErr) {
        console.warn('Gemini API call failed, falling back to deterministic CRM briefing:', geminiErr?.message || geminiErr)
      }
    }

    // Fallback to deterministic expert assistant response if API key missing or call failed
    if (!replyText) {
      replyText = generateDeterministicBriefing({
        memberId: snapshot.activeMember?.id,
        query: trimmedMessage,
        leads,
        stats,
      })
    }

    return res.status(200).json({
      reply: replyText,
      model: apiKey ? GEMINI_MODEL : 'maryline-crm-expert-engine',
      activeSpaceId: snapshot.activeMember?.id || activeSpaceId,
      generatedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('API AI Chat Error:', error)
    return res.status(500).json({
      error: error?.message || 'Erreur interne lors du traitement de la requête IA.',
    })
  }
}
