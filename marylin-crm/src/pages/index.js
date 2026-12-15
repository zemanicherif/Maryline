import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import CrmShell from '../components/CrmShell'
import {
  ArrowRightIcon,
  ClockIcon,
  CustomersIcon,
  MarylineHeroMark,
  SendIcon,
  SparklesIcon,
  TrendIcon,
} from '../components/Icons'
import AiActionCards from '../components/AiActionCards'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import TeamDirectoryModal from '../components/TeamDirectoryModal'
import { LeadCardsSkeleton } from '../components/LiquidSkeleton'
import {
  computeSourceBreakdown,
  formatCfa,
  formatCompactCfa,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  getStageMeta,
} from '../lib/crm-metrics'
import { isOwnerMember } from '../lib/auth-session'
import { matchWorkerResponsable } from '../lib/ai-context'
import { authFetch } from '../lib/client-auth'
import { useTeamSession } from '../lib/team-session-context'

function renderInlineFormattedText(line) {
  const parts = String(line || '').split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-800">
          {part.slice(1, -1)}
        </em>
      )
    }
    return <Fragment key={idx}>{part}</Fragment>
  })
}

function FormattedAssistantMessage({ text }) {
  const lines = String(text || '').split('\n')
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-slate-800">
      {lines.map((rawLine, index) => {
        const line = rawLine.trim()
        if (!line) {
          return <div key={index} className="h-1" aria-hidden="true" />
        }
        if (line.startsWith('### ') || line.startsWith('## ')) {
          const cleanHeading = line.replace(/^#{2,3}\s+/, '')
          return (
            <div key={index} className="pt-1 font-semibold text-slate-950 text-[13.5px]">
              {renderInlineFormattedText(cleanHeading)}
            </div>
          )
        }
        if (line.startsWith('- ') || line.startsWith('• ') || line.startsWith('* ')) {
          const itemText = line.replace(/^[-•*]\s+/, '')
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-700 font-semibold mt-[1px]" aria-hidden="true">•</span>
              <span className="flex-1">{renderInlineFormattedText(itemText)}</span>
            </div>
          )
        }
        return <p key={index}>{renderInlineFormattedText(line)}</p>
      })}
    </div>
  )
}

export default function HomeCommandCenter() {
  const teamSession = useTeamSession()
  const activeWorker = teamSession?.activeMember || null
  const isOwner = isOwnerMember(activeWorker)

  const [leads, setLeads] = useState([])
  const [orders, setOrders] = useState([])
  const [stats, setStats] = useState(null)
  const [workers, setWorkers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [chatInput, setChatInput] = useState('')
  const [chatMessages, setChatMessages] = useState([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState('')
  const [lastFailedPrompt, setLastFailedPrompt] = useState('')
  const [busyActionKey, setBusyActionKey] = useState('')

  const [teamModalOpen, setTeamModalOpen] = useState(false)
  const [selectedLead, setSelectedLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)

  const threadEndRef = useRef(null)
  const chatInputRef = useRef(null)

  const loadData = useCallback(async () => {
    if (!activeWorker?.id) return
    setError('')
    try {
      const [leadsRes, statsRes, workersRes, ordersRes] = await Promise.all([
        authFetch('/api/leads'),
        authFetch('/api/stats'),
        authFetch('/api/workers'),
        authFetch('/api/orders'),
      ])
      if (!leadsRes.ok || !statsRes.ok) {
        throw new Error('Impossible de charger les données du CRM.')
      }
      const [leadsData, statsData, workersData, ordersData] = await Promise.all([
        leadsRes.json(),
        statsRes.json(),
        workersRes.ok ? workersRes.json() : Promise.resolve({ workers: [] }),
        ordersRes.ok ? ordersRes.json() : Promise.resolve({ orders: [] }),
      ])
      setLeads(leadsData.leads || [])
      setStats(statsData)
      setOrders(Array.isArray(ordersData.orders) ? ordersData.orders : [])
      if (Array.isArray(workersData.workers)) {
        setWorkers(workersData.workers)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [activeWorker?.id])

  const loadMentorThread = useCallback(async () => {
    if (!activeWorker?.id) return
    try {
      const res = await authFetch('/api/ai/threads')
      if (!res.ok) {
        setChatMessages([])
        return
      }
      const data = await res.json()
      setChatMessages(Array.isArray(data.messages) ? data.messages : [])
    } catch {
      setChatMessages([])
    }
  }, [activeWorker?.id])

  useEffect(() => {
    if (!activeWorker?.id) return
    loadData()
    loadMentorThread()
    setChatError('')
    setLastFailedPrompt('')
  }, [activeWorker?.id, loadData, loadMentorThread])

  useEffect(() => {
    if (chatMessages.length > 0 && threadEndRef.current) {
      threadEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [chatMessages, chatLoading])

  const myLeads = useMemo(() => {
    if (!activeWorker) return []
    if (isOwner) return leads
    return leads.filter((lead) => matchWorkerResponsable(lead.responsable, activeWorker))
  }, [leads, activeWorker, isOwner])

  const myOpenLeads = useMemo(
    () => myLeads.filter((l) => l.statut !== 'gagne' && l.statut !== 'perdu'),
    [myLeads]
  )

  const myPipelineTotal = useMemo(
    () => myOpenLeads.reduce((sum, l) => sum + (Number(l.montant_potentiel) || 0), 0),
    [myOpenLeads]
  )

  const recentLeads = useMemo(() => myLeads.slice(0, 4), [myLeads])
  const channels = useMemo(() => computeSourceBreakdown(myLeads).slice(0, 4), [myLeads])

  async function handleQuickUpdate(id, updates) {
    const res = await authFetch(`/api/leads/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    })
    if (res.ok) {
      await loadData()
      const refreshed = await authFetch(`/api/leads/${id}`)
      if (refreshed.ok) setSelectedLead(await refreshed.json())
    }
  }

  async function handleDelete(lead) {
    if (lead.demo) return
    const res = await authFetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
    if (res.ok) {
      setSelectedLead(null)
      await loadData()
    }
  }

  async function handleClearThread() {
    setChatMessages([])
    setChatError('')
    setLastFailedPrompt('')
    try {
      await authFetch('/api/ai/threads', { method: 'DELETE' })
    } catch {
      // ignore reset network issue
    }
  }

  async function sendChatMessage(rawPrompt, { skipAppendUser = false } = {}) {
    const prompt = String(rawPrompt || '').trim()
    if (!prompt || chatLoading) return

    setChatError('')
    setLastFailedPrompt('')

    if (!skipAppendUser) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: 'user',
          text: prompt,
        },
      ])
      setChatInput('')
    }

    setChatLoading(true)
    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
        }),
      })

      const contentType = res.headers.get('content-type') || ''
      let data = {}
      if (contentType.includes('application/json')) {
        data = await res.json()
      } else {
        const rawText = await res.text()
        throw new Error(`Erreur serveur (${res.status}) : ${rawText.slice(0, 100) || 'Réponse non JSON'}`)
      }

      if (!res.ok) {
        throw new Error(data.error || 'Votre mentor IA n’a pas pu répondre.')
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: data.messageId || `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          model: data.model,
          actions: Array.isArray(data.actions) ? data.actions : [],
        },
      ])
    } catch (err) {
      setChatError(err.message || 'Erreur lors de l’échange avec votre mentor IA.')
      setLastFailedPrompt(prompt)
    } finally {
      setChatLoading(false)
    }
  }

  async function handleActionDecision(messageId, actionId, decision) {
    if (!messageId || busyActionKey) return
    const key = `${messageId}::${decision === 'confirm_all' ? 'all' : actionId}`
    setBusyActionKey(key)
    setChatError('')
    try {
      const res = await authFetch('/api/ai/execute-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, actionId, decision }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de valider cette action CRM.')
      }
      setChatMessages((prev) =>
        prev.map((msg) =>
          msg.id === messageId
            ? { ...msg, actions: Array.isArray(data.actions) ? data.actions : msg.actions }
            : msg
        )
      )
      if (data.refreshRequired) {
        await loadData()
      }
    } catch (err) {
      setChatError(err.message || 'Erreur lors de l’exécution de l’action CRM.')
    } finally {
      setBusyActionKey('')
    }
  }

  function applyCommandStarter(template) {
    setChatInput(template)
    requestAnimationFrame(() => {
      chatInputRef.current?.focus()
    })
  }

  function handleFormSubmit(event) {
    event.preventDefault()
    sendChatMessage(chatInput)
  }

  function handleTextareaKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendChatMessage(chatInput)
    }
  }

  const firstName = activeWorker?.firstName || activeWorker?.shortName || teamSession?.boutiqueName || 'Mon Espace'

  const quickPrompts = isOwner
    ? [
        {
          key: 'fantomes',
          label: 'Clients fantômes',
          icon: ClockIcon,
          prompt: 'Montre-moi les clients fantômes à relancer aujourd’hui',
        },
        {
          key: 'briefing',
          label: 'Débriefing & Bilan',
          icon: TrendIcon,
          prompt: `Fais-moi un débriefing complet et précis de mon activité (${firstName}) en dressant clairement le bilan de ce qui a déjà été fait (ventes gagnées, dossiers clôturés) et de ce qui n’a pas été fait / reste en attente (relances en retard, pipeline ouvert, commandes).`,
        },
        {
          key: 'vip',
          label: 'Fidélité & Proches VIP',
          icon: SparklesIcon,
          prompt: 'Quels clients réguliers sont proches du palier VIP et méritent un geste commercial ou un cadeau ?',
        },
        {
          key: 'debrief',
          label: 'Point équipe',
          icon: CustomersIcon,
          prompt: 'Fais-moi le point sur l’activité de l’équipe et la charge de travail actuelle en comparant ce qui a été réalisé et ce qui est en retard.',
        },
        {
          key: 'adaptation',
          label: 'Ce qui marche vs bloque',
          icon: TrendIcon,
          prompt: 'Analyse mes résultats de la semaine : qu’est-ce qui cartonne à cloner (produits, accroches, plateformes) et qu’est-ce qui bloque à mettre en pause ?',
        },
        {
          key: 'relances',
          label: 'Relances urgentes',
          icon: ClockIcon,
          prompt: 'Quelles sont exactement les relances urgentes à effectuer aujourd’hui dans mon CRM et par quelle action prioritaire commencer ?',
        },
      ]
    : [
        {
          key: 'fantomes',
          label: 'Clients fantômes',
          icon: ClockIcon,
          prompt: 'Montre-moi les clients fantômes à relancer aujourd’hui',
        },
        {
          key: 'briefing',
          label: 'Mon débriefing',
          icon: TrendIcon,
          prompt: `Fais-moi mon débriefing personnel (${firstName}) en listant ce que j'ai déjà accompli et ce qu'il me reste à faire sur mes dossiers aujourd'hui.`,
        },
        {
          key: 'vip',
          label: 'Style & Proches VIP',
          icon: SparklesIcon,
          prompt: 'Quels clients réguliers ou profils Style méritent un message personal shopper aujourd’hui ?',
        },
        {
          key: 'relances',
          label: 'Mes relances urgentes',
          icon: ClockIcon,
          prompt: 'Quelles sont mes relances urgentes à effectuer aujourd’hui dans mes dossiers et quel message envoyer ?',
        },
      ]

  return (
    <CrmShell
      active="home"
      breadcrumb="Accueil/IA"
      leadCount={stats?.total ?? leads.length}
      overdueCount={stats?.alerte ?? 0}
      workspaceCounts={stats?.workspaceCounts}
      leads={myLeads}
      onSelectLead={(lead) => setSelectedLead(lead)}
    >
      <div className="flex-1 flex flex-col justify-between px-4 sm:px-8 py-6 md:py-10 max-w-[1120px] w-full mx-auto">
        {/* Centered Personal AI Mentor Hero Section */}
        <section className="pt-2 pb-8 flex flex-col items-center text-center">
          <div className="mb-4">
            <MarylineHeroMark className="w-10 h-10" />
          </div>
          <h1 className="font-display text-[32px] sm:text-[42px] font-bold tracking-tight text-slate-950 leading-[1.12] text-balance">
            Bonjour, {firstName}
          </h1>
          <p className="mt-2 text-[14.5px] text-slate-700 max-w-xl font-medium">
            Votre mentor personnel et assistant exécutif : posez librement toute question ou demandez une action CRM (tâche, prospect, commande, rendez-vous, note), validée en 1 clic.
          </p>

          {/* Owner-only Team & PIN Management Button (never visible to agents) */}
          {isOwner && (
            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setTeamModalOpen(true)}
                data-testid="owner-manage-team-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-pill text-[12px] font-semibold text-slate-800 hover:text-slate-950 hover:bg-white/85 whitespace-nowrap shrink-0 accordee-transition"
              >
                <CustomersIcon className="w-3.5 h-3.5 text-slate-600" />
                <span>Gérer l’équipe & PIN ({workers.length || 1})</span>
              </button>
            </div>
          )}

          {/* Interactive Liquid Glass Private AI Mentor Card */}
          <div className="mt-5 w-full max-w-[740px] rounded-2xl liquid-glass-card text-left overflow-hidden">
            {/* Top Context Strip (Scoped strictly to active user) */}
            <div className="px-4 py-2.5 bg-white/40 border-b border-white/75 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-700 tabular-nums">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-semibold text-slate-900 truncate">
                  {activeWorker?.name || firstName}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="truncate">{activeWorker?.spaceLabel || 'Espace personnel'}</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                {isOwner ? (
                  <>
                    <span>
                      Pipeline : <strong className="font-semibold text-slate-900">{formatCompactCfa(stats?.pipeline)}</strong>
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span>
                      Relances dues : <strong className="font-semibold text-slate-900">{stats?.alerte ?? 0}</strong>
                    </span>
                  </>
                ) : (
                  <span>
                    Mes dossiers ouverts : <strong className="font-semibold text-slate-900">{myOpenLeads.length}</strong> ·{' '}
                    <strong className="font-semibold text-slate-900">{formatCompactCfa(myPipelineTotal)}</strong>
                  </span>
                )}
              </div>

              {chatMessages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearThread}
                  className="text-[11.5px] font-medium text-slate-600 hover:text-slate-950 whitespace-nowrap shrink-0"
                >
                  Nouvelle discussion
                </button>
              )}
            </div>

            {/* Empty-Thread Executive Action Starters */}
            {chatMessages.length === 0 && !chatLoading && !chatError && (
              <div className="px-4 py-2.5 bg-white/20 border-b border-white/65 flex flex-wrap items-center gap-2 text-[11.5px]">
                <span className="font-semibold text-slate-600 mr-1">Actions directes :</span>
                <button
                  type="button"
                  onClick={() =>
                    applyCommandStarter(
                      myOpenLeads[0]?.nom
                        ? `Crée une tâche de relance WhatsApp pour ${myOpenLeads[0].nom} demain à 10h`
                        : 'Crée une tâche de relance client demain à 10h'
                    )
                  }
                  className="h-7 px-2.5 rounded-lg bg-white/75 hover:bg-white border border-white/90 text-slate-800 font-medium whitespace-nowrap shrink-0 accordee-transition"
                >
                  Planifier une tâche
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCommandStarter('Ajoute un prospect Fatimata Diop +226 70 12 34 56 pour 65000 CFA')
                  }
                  className="h-7 px-2.5 rounded-lg bg-white/75 hover:bg-white border border-white/90 text-slate-800 font-medium whitespace-nowrap shrink-0 accordee-transition"
                >
                  Nouveau prospect
                </button>
                {teamSession?.hasPermission?.('orders') && (
                  <button
                    type="button"
                    onClick={() =>
                      applyCommandStarter('Passe la commande CMD-2026-101 en retouche atelier')
                    }
                    className="h-7 px-2.5 rounded-lg bg-white/75 hover:bg-white border border-white/90 text-slate-800 font-medium whitespace-nowrap shrink-0 accordee-transition"
                  >
                    Avancer une commande
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    applyCommandStarter(
                      myOpenLeads[0]?.nom
                        ? `Ajoute une note pour ${myOpenLeads[0].nom} : Préfère le lin écru taille M`
                        : 'Ajoute une note : Préparer la sélection capsule lin de la semaine'
                    )
                  }
                  className="h-7 px-2.5 rounded-lg bg-white/75 hover:bg-white border border-white/90 text-slate-800 font-medium whitespace-nowrap shrink-0 accordee-transition"
                >
                  Enregistrer une note
                </button>
              </div>
            )}

            {/* Private Conversation History Area */}
            {(chatMessages.length > 0 || chatLoading || chatError) && (
              <div
                className="px-4 py-4 max-h-[380px] overflow-y-auto space-y-3.5 accordee-scroll bg-white/25 border-b border-white/70"
                aria-live="polite"
                data-testid="mentor-chat-thread"
              >
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'user' ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 liquid-glass-btn-primary text-white text-[13.5px] leading-relaxed">
                        {msg.text}
                      </div>
                    ) : (
                      <div className="max-w-[94%] rounded-2xl rounded-bl-md px-4 py-3 bg-white/75 border border-white/95 shadow-sm">
                        <div className="text-[11px] font-semibold text-emerald-800 mb-1.5">
                          Mentor IA · Espace privé de {firstName}
                        </div>
                        {msg.model === 'maryline-mentor-local' && (!Array.isArray(msg.actions) || msg.actions.length === 0) && (
                          <div className="mb-2 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900">
                            Mode de secours : le modèle généraliste est indisponible. Les salutations, les actions CRM directes et les données du CRM restent accessibles, mais les questions générales nécessitent la configuration de Gemini.
                          </div>
                        )}
                        <FormattedAssistantMessage text={msg.text} />
                        <AiActionCards
                          messageId={msg.id}
                          actions={msg.actions}
                          busyKey={busyActionKey}
                          onDecision={handleActionDecision}
                        />
                      </div>
                    )}
                  </div>
                ))}

                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white/70 border border-white/90 text-[13px] text-slate-600">
                      Réflexion de votre mentor en cours…
                    </div>
                  </div>
                )}

                {chatError && (
                  <div
                    className="p-3 rounded-xl bg-red-50/90 border border-red-200 text-red-800 text-[12.5px] flex items-center justify-between gap-3"
                    role="alert"
                  >
                    <span>{chatError}</span>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => sendChatMessage(lastFailedPrompt, { skipAppendUser: true })}
                        className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-900 font-medium text-[12px] whitespace-nowrap shrink-0 hover:bg-red-100/60"
                      >
                        Réessayer
                      </button>
                    )}
                  </div>
                )}

                <div ref={threadEndRef} />
              </div>
            )}

            {/* Open Mentor Chat Form */}
            <form onSubmit={handleFormSubmit} className="p-3.5 flex items-end gap-2.5 bg-white/30">
              <textarea
                ref={chatInputRef}
                rows={2}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Posez une question ou demandez une action (ex: Crée une tâche pour Aminata demain 10h)…"
                aria-label="Message pour votre mentor personnel IA"
                className="flex-1 text-[13.5px] text-slate-900 placeholder:text-slate-500 outline-none bg-transparent resize-none py-1 px-1.5 max-h-28 leading-snug"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Envoyer votre message au mentor IA"
                className="h-9 px-3.5 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 accordee-transition"
              >
                <span>Envoyer</span>
                <SendIcon className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* 4 Optional Mentor & CRM Quick-Prompt Buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {quickPrompts.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => sendChatMessage(item.prompt)}
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl liquid-glass-pill hover:bg-white/90 text-[12.5px] font-medium text-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50 accordee-transition"
                >
                  <Icon className="w-3.5 h-3.5 text-slate-600" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
        </section>

        {error && (
          <div className="mb-6 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[13px]" role="alert">
            {error}
          </div>
        )}

        {/* Bottom Dual Grid Sections (Scoped cleanly to active member) */}
        <div className="space-y-8 pt-2">
          {/* Recent Leads Grid */}
          <section aria-labelledby="recent-leads-heading">
            <div className="flex items-center justify-between mb-3">
              <h2 id="recent-leads-heading" className="text-[13px] font-semibold text-slate-900">
                {isOwner ? 'Prospects récents' : 'Mes dossiers récents'}
              </h2>
              <Link
                href="/leads"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-700 hover:text-slate-950 accordee-transition"
              >
                <span>Tout voir</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <LeadCardsSkeleton count={4} />
            ) : recentLeads.length === 0 ? (
              <div className="p-6 rounded-xl liquid-glass-card text-center space-y-3">
                <p className="text-[13px] text-slate-600">
                  {isOwner
                    ? 'Aucun prospect enregistré pour le moment. Ajoutez votre premier client ou prospect pour démarrer le pipeline.'
                    : 'Aucun dossier ne vous est encore assigné pour le moment.'}
                </p>
                {teamSession?.hasPermission?.('leads') && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLead(null)
                      setEditorOpen(true)
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl liquid-glass-btn-primary text-white text-[12px] font-medium"
                  >
                    <span>Ajouter un prospect</span>
                    <ArrowRightIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {recentLeads.map((lead) => {
                  const stage = getStageMeta(lead.statut)
                  const source = getSourceMeta(lead.source)
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => setSelectedLead(lead)}
                      className="group p-3.5 rounded-xl liquid-glass-card liquid-glass-card-hover text-left accordee-transition flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold text-gray-900 shrink-0"
                          style={{ background: getAvatarGradient(lead.nom || lead.telephone) }}
                        >
                          {getInitials(lead.nom, lead.telephone)}
                        </span>
                        <span className="text-[11.5px] font-mono-num font-medium text-gray-700">
                          {formatCompactCfa(lead.montant_potentiel)}
                        </span>
                      </div>
                      <div className="min-w-0 w-full">
                        <div className="text-[13px] font-medium text-gray-900 truncate group-hover:text-black">
                          {lead.nom || 'Nom à compléter'}
                        </div>
                        <div className="text-[11.5px] text-gray-500 truncate mt-0.5">
                          {lead.produit || source.short} · {stage.label}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Connected Channels Grid */}
          <section aria-labelledby="channels-heading">
            <div className="flex items-center justify-between mb-3">
              <h2 id="channels-heading" className="text-[13px] font-semibold text-slate-900">
                {isOwner ? 'Canaux d’acquisition' : 'Mes canaux d’acquisition'}
              </h2>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-700 hover:text-slate-950 accordee-transition"
              >
                <span>Voir la répartition</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {channels.map((channel) => (
                <Link
                  key={channel.value}
                  href={`/leads?source=${channel.value}`}
                  className="p-4 rounded-xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: channel.color }}
                        aria-hidden="true"
                      />
                      <span className="text-[13px] font-semibold text-gray-900 truncate">
                        {channel.label}
                      </span>
                    </div>
                    <span className="text-[11.5px] font-mono-num text-gray-500 shrink-0">
                      {channel.count} leads
                    </span>
                  </div>
                  <p className="text-[12px] text-gray-500 line-clamp-2 leading-relaxed">
                    {channel.desc}
                  </p>
                  <div className="text-[12px] font-mono-num font-medium text-gray-800 pt-1 border-t border-gray-100">
                    {formatCfa(channel.amount)}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      {isOwner && (
        <TeamDirectoryModal
          open={teamModalOpen}
          workers={workers}
          onClose={() => setTeamModalOpen(false)}
          onSaved={async () => {
            await loadData()
            if (teamSession?.refreshSession) await teamSession.refreshSession()
            if (teamSession?.refreshTeamChat) await teamSession.refreshTeamChat()
          }}
          onAskAboutWorker={(worker) =>
            sendChatMessage(
              `Fais-moi un briefing CRM sur ${worker.name} (${worker.role}) : ses dossiers en cours et ses relances prioritaires.`
            )
          }
        />
      )}

      <LeadDetailDrawer
        lead={selectedLead}
        orders={orders}
        onClose={() => setSelectedLead(null)}
        onEdit={(lead) => {
          setSelectedLead(null)
          setEditingLead(lead)
          setEditorOpen(true)
        }}
        onQuickUpdate={handleQuickUpdate}
        onDelete={handleDelete}
        onLeadUpdated={(updatedLead) => {
          setSelectedLead(updatedLead)
          loadData()
        }}
      />

      <LeadEditorModal
        open={editorOpen}
        lead={editingLead}
        onClose={() => setEditorOpen(false)}
        onSaved={async () => {
          await loadData()
        }}
      />
    </CrmShell>
  )
}
