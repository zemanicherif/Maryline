import { GoogleGenAI } from '@google/genai'
import {
  appendMentorMessages,
  getInboxItems,
  getLeadStats,
  getLeads,
  getMeetings,
  getMessageThreads,
  getNotes,
  getOrders,
  getProducts,
  getSettings,
  getWorkerPublicById,
  getWorkers,
} from '../../../lib/database'
import {
  buildCrmSnapshot,
  buildGeminiSystemInstruction,
  sanitizeChatHistory,
} from '../../../lib/ai-context'
import { generatePersonalMentorReply } from '../../../lib/mentor-engine'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

const GEMINI_MODEL = 'gemini-4-hydrogen'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const sessionMember = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null
    if (!sessionMember) {
      return res.status(401).json({ error: 'Veuillez vous connecter avec votre code PIN personnel.' })
    }

    const { message, history = [] } = req.body || {}
    const trimmedMessage = String(message || '').trim()

    if (!trimmedMessage) {
      return res.status(400).json({ error: 'Veuillez saisir une question ou un message pour votre mentor.' })
    }

    const [workers, leads, stats, orders, meetings, messageThreads, inboxItems, notes, products, settings] = await Promise.all([
      getWorkers(),
      getLeads(),
      getLeadStats(),
      getOrders(),
      getMeetings(),
      getMessageThreads(),
      getInboxItems(),
      getNotes(),
      getProducts(),
      getSettings(),
    ])

    const boutiqueName = settings?.boutique_name || 'Votre Entreprise'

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
      activeSpaceId: sessionMember.id,
      boutiqueName,
    })

    const apiKey = process.env.GEMINI_API_KEY
    let replyText = ''
    let usedModel = GEMINI_MODEL

    if (apiKey) {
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
        },
      })

      replyText = typeof response?.text === 'string' ? response.text.trim() : ''
      if (!replyText) {
        return res.status(502).json({
          error: 'Le modèle Gemini n’a retourné aucune réponse. Réessayez dans un instant.',
        })
      }
    } else {
      usedModel = 'maryline-mentor-local'
      replyText = generatePersonalMentorReply({
        member: sessionMember,
        query: trimmedMessage,
        leads,
        stats,
        workers,
        boutiqueName,
      })
    }

    await appendMentorMessages(sessionMember.id, [
      { role: 'user', text: trimmedMessage },
      { role: 'assistant', text: replyText, model: usedModel },
    ])

    return res.status(200).json({
      reply: replyText,
      model: usedModel,
      activeSpaceId: sessionMember.id,
      generatedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('API AI Chat Error:', error)
    const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500
    return res.status(status).json({
      error: error?.message || 'Erreur lors de l’échange avec votre mentor IA.',
    })
  }
}
