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
  getOrganicStudioData,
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
import {
  AI_CRM_FUNCTION_DECLARATIONS,
  parseExplicitActionCommand,
  resolveAndStageAction,
} from '../../../lib/ai-actions'
import { generatePersonalMentorReply } from '../../../lib/mentor-engine'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash'

function buildFallbackStagedReply(stagedActions = []) {
  if (stagedActions.length === 0) return ''
  const validOnes = stagedActions.filter((a) => a.valid)
  const invalidOnes = stagedActions.filter((a) => !a.valid)

  const parts = []
  if (validOnes.length > 0) {
    parts.push(
      validOnes.length === 1
        ? `J’ai préparé l’action **${validOnes[0].title}** (${validOnes[0].categoryLabel}). Vérifie les détails ci-dessous et clique sur **Confirmer et exécuter** pour l’enregistrer dans le CRM.`
        : `J’ai préparé **${validOnes.length} actions** ci-dessous. Tu peux les vérifier et cliquer sur **Confirmer et exécuter** pour les appliquer au CRM.`
    )
  }
  if (invalidOnes.length > 0) {
    parts.push(invalidOnes.map((a) => `⚠️ **${a.title}** : ${a.validationError}`).join('\n'))
  }
  return parts.join('\n\n')
}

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

    const [workers, leads, stats, orders, meetings, messageThreads, inboxItems, notes, products, crmTasks, settings, mentorThread, organicStudio] = await Promise.all([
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
      getOrganicStudioData(),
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
      organicPosts: organicStudio.posts,
      organicAdBenchmark: organicStudio.benchmark,
      activeSpaceId: sessionMember.id,
      boutiqueName,
    })

    const apiKey = process.env.GEMINI_API_KEY
    let replyText = ''
    let usedModel = GEMINI_MODEL
    let proposedActions = []

    const runLocalExecutiveOrMentor = () => {
      usedModel = 'maryline-mentor-local'
      const explicitCalls = parseExplicitActionCommand({
        query: trimmedMessage,
        member: sessionMember,
        leads,
        orders,
      })
      if (explicitCalls.length > 0) {
        proposedActions = explicitCalls.map((functionCall, index) =>
          resolveAndStageAction({
            functionCall,
            member: sessionMember,
            leads,
            crmTasks,
            orders,
            workers,
            index,
          })
        )
        replyText = buildFallbackStagedReply(proposedActions)
        return
      }
      replyText = generatePersonalMentorReply({
        member: sessionMember,
        query: trimmedMessage,
        leads,
        orders,
        crmTasks,
        products,
        stats,
        workers,
        organicPosts: organicStudio.posts,
        organicAdBenchmark: organicStudio.benchmark,
        boutiqueName,
      })
    }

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
        const tools = [{ functionDeclarations: AI_CRM_FUNCTION_DECLARATIONS }]
        const response1 = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction,
            tools,
          },
        })

        const functionCalls = Array.isArray(response1?.functionCalls) ? response1.functionCalls : []
        if (functionCalls.length > 0) {
          proposedActions = functionCalls.map((functionCall, index) =>
            resolveAndStageAction({
              functionCall,
              member: sessionMember,
              leads,
              crmTasks,
              orders,
              workers,
              index,
            })
          )

          const previousContent = response1.candidates?.[0]?.content
          if (previousContent) {
            const functionResponseParts = functionCalls.map((call, idx) => {
              const staged = proposedActions[idx]
              return {
                functionResponse: {
                  id: call.id,
                  name: call.name,
                  response: staged?.valid
                    ? {
                        stagedForConfirmation: true,
                        title: staged.title,
                        summary: staged.summary,
                      }
                    : {
                        stagedForConfirmation: false,
                        error: staged?.validationError || 'Action impossible à préparer.',
                      },
                },
              }
            })

            try {
              const response2 = await ai.models.generateContent({
                model: GEMINI_MODEL,
                contents: [
                  ...contents,
                  previousContent,
                  { role: 'user', parts: functionResponseParts },
                ],
                config: {
                  systemInstruction,
                  tools,
                },
              })
              replyText = typeof response2?.text === 'string' ? response2.text.trim() : ''
            } catch (followUpErr) {
              console.warn('Gemini follow-up summary fallback:', followUpErr)
            }
          }

          if (!replyText) {
            replyText = buildFallbackStagedReply(proposedActions)
          }
        } else {
          replyText = typeof response1?.text === 'string' ? response1.text.trim() : ''
          if (!replyText) {
            throw new Error('Le modèle Gemini n’a retourné aucune réponse.')
          }
        }
      } catch (error) {
        const status = Number(error?.status)
        if (status === 401 || status === 403 || (status > 0 && status < 500 && status !== 429)) {
          throw error
        }

        console.error('Gemini indisponible, utilisation du mentor local:', error)
        runLocalExecutiveOrMentor()
      }
    } else {
      runLocalExecutiveOrMentor()
    }

    const assistantMessageId = `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const updatedThread = await appendMentorMessages(sessionMember.id, [
      { role: 'user', text: trimmedMessage },
      {
        id: assistantMessageId,
        role: 'assistant',
        text: replyText,
        model: usedModel,
        actions: proposedActions,
      },
    ])
    const savedAssistant = updatedThread.find((m) => m.id === assistantMessageId) || updatedThread[updatedThread.length - 1]

    return res.status(200).json({
      reply: replyText,
      model: usedModel,
      messageId: savedAssistant?.id || assistantMessageId,
      actions: savedAssistant?.actions || proposedActions,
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
