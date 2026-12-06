import { GoogleGenAI } from '@google/genai'
import {
  appendMentorMessages,
  getCrmTasks,
  getInboxItems,
  getLeadStats,
  getLeads,
  getMeetings,
  getMessageThreads,
  getNotes,
  getOrders,
  getProducts,
  getMentorThread,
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

const GEMINI_MODEL = 'gemini-3.6-flash'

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

    const { message } = req.body || {}
    const trimmedMessage = String(message || '').trim()

    if (!trimmedMessage) {
      return res.status(400).json({ error: 'Veuillez saisir une question ou un message pour votre mentor.' })
    }

    const [workers, leads, stats, orders, meetings, messageThreads, inboxItems, notes, products, crmTasks, settings, mentorThread] = await Promise.all([
      getWorkers(),
      getLeads(),
      getLeadStats(),
      getOrders(),
      getMeetings(),
      getMessageThreads(),
      getInboxItems(),
      getNotes(),
      getProducts(),
      getCrmTasks(),
      getSettings(),
      getMentorThread(sessionMember.id),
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
      crmTasks,
      activeSpaceId: sessionMember.id,
      boutiqueName,
    })

    const apiKey = process.env.GEMINI_API_KEY
    let replyText = ''
    let usedModel = GEMINI_MODEL

    if (apiKey) {
      const systemInstruction = buildGeminiSystemInstruction(snapshot)
      const contents = [
        ...sanitizeChatHistory(mentorThread),
        { role: 'user', parts: [{ text: trimmedMessage }] },
      ]

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
          timeout: 30000,
          retryOptions: { attempts: 1 },
        },
      })

      try {
        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction,
          },
        })

        replyText = typeof response?.text === 'string' ? response.text.trim() : ''
        if (!replyText) {
          throw new Error('Le modèle Gemini n’a retourné aucune réponse.')
        }
      } catch (error) {
        const status = Number(error?.status)
        if (status === 401 || status === 403 || (status > 0 && status < 500 && status !== 429)) {
          throw error
        }

        console.error('Gemini indisponible, utilisation du mentor local:', error)
        usedModel = 'maryline-mentor-local'
        replyText = generatePersonalMentorReply({
          member: sessionMember,
          query: trimmedMessage,
          leads,
          crmTasks,
          products,
          stats,
          workers,
          boutiqueName,
        })
      }
    } else {
      usedModel = 'maryline-mentor-local'
      replyText = generatePersonalMentorReply({
        member: sessionMember,
        query: trimmedMessage,
        leads,
        crmTasks,
        products,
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
    const message = String(error?.message || '')
    if (
      Number(error?.status) === 401 &&
      (message.includes('API key not valid') || message.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED'))
    ) {
      return res.status(401).json({
        error: 'La clé Gemini configurée est invalide. Créez une nouvelle clé API dans Google AI Studio, remplacez GEMINI_API_KEY dans marylin-crm/.env.local, puis redémarrez le serveur.',
      })
    }

    if (Number(error?.status) === 503) {
      return res.status(503).json({
        error: 'Le service Gemini est temporairement très sollicité. Attendez quelques instants, puis réessayez.',
      })
    }

    console.error('API AI Chat Error:', error)
    const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500
    return res.status(status).json({
      error: message || 'Erreur lors de l’échange avec votre mentor IA.',
    })
  }
}
