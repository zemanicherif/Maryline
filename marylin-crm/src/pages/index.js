import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import CrmShell from '../components/CrmShell'
import {
  ArrowRightIcon,
  ClockIcon,
  CustomersIcon,
  DashboardIcon,
  MarylineHeroMark,
  SendIcon,
  SparklesIcon,
  TrendIcon,
} from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import TeamDirectoryModal from '../components/TeamDirectoryModal'
import {
  computeSourceBreakdown,
  formatCfa,
  formatCompactCfa,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  getStageMeta,
} from '../lib/crm-metrics'
import { TEAM_MEMBERS } from '../lib/team-directory'

function renderInlineFormattedText(line) {
  const parts = String(line || '').split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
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
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState(null)
  const [workers, setWorkers] = useState(TEAM_MEMBERS)
  const [activeSpaceId, setActiveSpaceId] = useState('maryline')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [chatInput, setChatInput] = useState('')
  const [chatMessages, setChatMessages] = useState([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState('')
  const [lastFailedPrompt, setLastFailedPrompt] = useState('')

  const [teamModalOpen, setTeamModalOpen] = useState(false)
  const [selectedLead, setSelectedLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)

  const threadEndRef = useRef(null)

  async function loadData() {
    setError('')
    try {
      const [leadsRes, statsRes, workersRes] = await Promise.all([
        fetch('/api/leads'),
        fetch('/api/stats'),
        fetch('/api/workers'),
      ])
      if (!leadsRes.ok || !statsRes.ok) {
        throw new Error('Impossible de charger les données du CRM.')
      }
      const [leadsData, statsData, workersData] = await Promise.all([
        leadsRes.json(),
        statsRes.json(),
        workersRes.ok ? workersRes.json() : Promise.resolve({ workers: TEAM_MEMBERS }),
      ])
      setLeads(leadsData.leads || [])
      setStats(statsData)
      if (Array.isArray(workersData.workers) && workersData.workers.length > 0) {
        setWorkers(workersData.workers)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (chatMessages.length > 0 && threadEndRef.current) {
      threadEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [chatMessages, chatLoading])

  const activeWorker = useMemo(() => {
    return workers.find((w) => w.id === activeSpaceId) || workers[0] || TEAM_MEMBERS[0]
  }, [workers, activeSpaceId])

  const recentLeads = useMemo(() => leads.slice(0, 4), [leads])
  const channels = useMemo(() => computeSourceBreakdown(leads).slice(0, 4), [leads])

  async function handleQuickUpdate(id, updates) {
    const res = await fetch(`/api/leads/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    })
    if (res.ok) {
      await loadData()
      const refreshed = await fetch(`/api/leads/${id}`)
      if (refreshed.ok) setSelectedLead(await refreshed.json())
    }
  }

  async function handleDelete(lead) {
    if (lead.demo) return
    const res = await fetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
    if (res.ok) {
      setSelectedLead(null)
      await loadData()
    }
  }

  async function sendChatMessage(rawPrompt, { skipAppendUser = false } = {}) {
    const prompt = String(rawPrompt || '').trim()
    if (!prompt || chatLoading) return

    setChatError('')
    setLastFailedPrompt('')

    const historySnapshot = chatMessages.map((msg) => ({
      role: msg.role,
      text: msg.text,
    }))

    if (!skipAppendUser) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: 'user',
          text: prompt,
          spaceName: activeWorker?.firstName || activeWorker?.shortName || 'Maryline',
        },
      ])
      setChatInput('')
    }

    setChatLoading(true)
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          history: historySnapshot,
          activeSpaceId: activeWorker?.id || activeSpaceId,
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
        throw new Error(data.error || 'L’assistant IA n’a pas pu répondre.')
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          model: data.model,
        },
      ])
    } catch (err) {
      setChatError(err.message || 'Erreur lors de l’échange avec l’assistant IA.')
      setLastFailedPrompt(prompt)
    } finally {
      setChatLoading(false)
    }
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

  const quickPrompts = [
    {
      key: 'briefing',
      label: 'Briefing du jour',
      icon: SparklesIcon,
      prompt: `Fais-moi un briefing complet de la journée pour ${activeWorker?.name || 'Maryline'} : priorités, rendez-vous du jour et dossiers clés.`,
    },
    {
      key: 'debrief',
      label: 'Débriefing équipe',
      icon: CustomersIcon,
      prompt: 'Donne-moi un débriefing détaillé de toute l’équipe (Maryline et chaque agent commercial) : qui gère quels dossiers, leurs performances et points d’attention.',
    },
    {
      key: 'relances',
      label: 'Relances urgentes',
      icon: ClockIcon,
      prompt: 'Quelles sont les relances urgentes à effectuer aujourd’hui, par quel agent commercial et avec quel message conseillé ?',
    },
    {
      key: 'temps',
      label: 'Optimiser mon temps',
      icon: TrendIcon,
      prompt: `Propose-moi un planning horodaté pour optimiser mon temps aujourd’hui dans l’espace de ${activeWorker?.name || 'Maryline'} en priorisant l’impact en CFA.`,
    },
  ]

  const firstName = activeWorker?.firstName || activeWorker?.shortName || 'Maryline'

  return (
    <CrmShell
      active="home"
      breadcrumb="Accueil/IA"
      leadCount={stats?.total ?? leads.length}
      overdueCount={stats?.alerte ?? 0}
      workspaceCounts={stats?.workspaceCounts}
      leads={leads}
      onSelectLead={(lead) => setSelectedLead(lead)}
    >
      <div className="flex-1 flex flex-col justify-between px-4 sm:px-8 py-6 md:py-10 max-w-[1120px] w-full mx-auto">
        {/* Centered AI Assistant Hero Section */}
        <section className="pt-2 pb-8 flex flex-col items-center text-center">
          <div className="mb-4">
            <MarylineHeroMark className="w-10 h-10" />
          </div>
          <h1 className="font-display text-[32px] sm:text-[42px] font-bold tracking-tight text-slate-950 leading-[1.12] text-balance">
            Bonjour, {firstName}
          </h1>
          <p className="mt-2 text-[14.5px] text-slate-700 max-w-xl font-medium">
            {activeWorker?.space === 'proprietaire'
              ? 'Assistant IA de direction : briefings, débriefings de chaque agent commercial, relances prioritaires et optimisation du temps.'
              : `${activeWorker?.role} · Assistant IA dédié à vos relances, rendez-vous et optimisation de journée.`}
          </p>

          {/* Active Space Switcher & Team Directory Trigger */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 max-w-[740px]">
            <div
              role="group"
              aria-label="Sélecteur d’espace équipe"
              className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl liquid-glass-pill"
            >
              {workers.map((worker) => {
                const isSelected = worker.id === activeWorker?.id
                return (
                  <button
                    key={worker.id}
                    type="button"
                    onClick={() => setActiveSpaceId(worker.id)}
                    aria-pressed={isSelected}
                    className={`h-8 px-3 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                      isSelected
                        ? 'liquid-glass-btn-primary text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950 hover:bg-white/65'
                    }`}
                  >
                    {worker.firstName || worker.shortName}
                    {worker.space === 'proprietaire' ? ' · Propriétaire' : ''}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl liquid-glass-pill text-[12px] font-semibold text-slate-800 hover:text-slate-950 hover:bg-white/85 whitespace-nowrap shrink-0 accordee-transition"
            >
              <CustomersIcon className="w-3.5 h-3.5 text-slate-600" />
              <span>Équipe ({workers.length})</span>
            </button>
          </div>

          {/* Interactive Liquid Glass AI Chat Card */}
          <div className="mt-5 w-full max-w-[740px] rounded-2xl liquid-glass-card text-left overflow-hidden">
            {/* Top Context Strip */}
            <div className="px-4 py-2.5 bg-white/40 border-b border-white/75 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-700 tabular-nums">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-semibold text-slate-900 truncate">
                  {activeWorker?.name}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="truncate">{activeWorker?.spaceLabel}</span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span>
                  Pipeline : <strong className="font-semibold text-slate-900">{formatCompactCfa(stats?.pipeline)}</strong>
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span>
                  Relances dues : <strong className="font-semibold text-slate-900">{stats?.alerte ?? 0}</strong>
                </span>
              </div>

              {chatMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setChatMessages([])
                    setChatError('')
                    setLastFailedPrompt('')
                  }}
                  className="text-[11.5px] font-medium text-slate-600 hover:text-slate-950 whitespace-nowrap shrink-0"
                >
                  Nouvelle discussion
                </button>
              )}
            </div>

            {/* Conversation History Area */}
            {(chatMessages.length > 0 || chatLoading || chatError) && (
              <div
                className="px-4 py-4 max-h-[360px] overflow-y-auto space-y-3.5 accordee-scroll bg-white/25 border-b border-white/70"
                aria-live="polite"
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
                          Assistant MARYLINE
                        </div>
                        <FormattedAssistantMessage text={msg.text} />
                      </div>
                    )}
                  </div>
                ))}

                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white/70 border border-white/90 text-[13px] text-slate-600">
                      Analyse de l’équipe, des relances et du pipeline en cours…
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

            {/* Chat Input Form */}
            <form onSubmit={handleFormSubmit} className="p-3.5 flex items-end gap-2.5 bg-white/30">
              <textarea
                rows={2}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Question sur l’équipe, briefing, relances ou planning…"
                aria-label="Message pour l’assistant IA MARYLINE"
                className="flex-1 text-[13.5px] text-slate-900 placeholder:text-slate-500 outline-none bg-transparent resize-none py-1 px-1.5 max-h-28 leading-snug"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Envoyer la question à l’assistant IA"
                className="h-9 px-3.5 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 accordee-transition"
              >
                <span>Envoyer</span>
                <SendIcon className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* 4 AI Quick-Prompt Action Buttons */}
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

        {/* Bottom Dual Grid Sections (Kept clean as requested) */}
        <div className="space-y-8 pt-2">
          {/* Recent Leads Grid */}
          <section aria-labelledby="recent-leads-heading">
            <div className="flex items-center justify-between mb-3">
              <h2 id="recent-leads-heading" className="text-[13px] font-semibold text-slate-900">
                Prospects récents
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-[92px] rounded-xl border border-gray-200 bg-gray-50/50 animate-pulse" />
                ))}
              </div>
            ) : recentLeads.length === 0 ? (
              <div className="p-6 rounded-xl border border-gray-200 text-center text-[13px] text-gray-500">
                Aucun prospect enregistré.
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
                Canaux d’acquisition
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

      <TeamDirectoryModal
        open={teamModalOpen}
        workers={workers}
        activeSpaceId={activeWorker?.id}
        onSelectSpace={(id) => setActiveSpaceId(id)}
        onClose={() => setTeamModalOpen(false)}
        onSaved={loadData}
        onAskAboutWorker={(worker) =>
          sendChatMessage(
            `Fais-moi un briefing complet sur ${worker.name} (${worker.role}) : ses dossiers en cours, ses relances prioritaires et comment optimiser son temps aujourd’hui.`
          )
        }
      />

      <LeadDetailDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onEdit={(lead) => {
          setSelectedLead(null)
          setEditingLead(lead)
          setEditorOpen(true)
        }}
        onQuickUpdate={handleQuickUpdate}
        onDelete={handleDelete}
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
