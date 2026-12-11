import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { PlusIcon, SearchIcon, SendIcon } from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import { ListSkeleton } from '../components/LiquidSkeleton'
import {
  SOURCES,
  filterMessageThreads,
  formatCfa,
  formatRelativeActivity,
  buildWhatsappFollowUpUrl,
  getAvatarGradient,
  getInitials,
  normalizeWhatsappPhone,
  getSourceMeta,
  getStageMeta,
} from '../lib/crm-metrics'

const QUICK_REPLIES = [
  'Bonjour ! Votre pièce est bien disponible en showroom.',
  'La livraison est possible sous 24 à 48h. Quelle adresse souhaitez-vous ?',
  'Souhaitez-vous réserver un créneau d’essayage cette semaine ?',
]

export default function MessagesPage() {
  const [threads, setThreads] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [channel, setChannel] = useState('all')
  const [search, setSearch] = useState('')
  const [activeId, setActiveId] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [newForm, setNewForm] = useState({ contact_name: '', channel: 'whatsapp', context: '', initial_text: '' })
  const [drawerLead, setDrawerLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)

  async function loadData() {
    try {
      const [msgRes, leadsRes] = await Promise.all([fetch('/api/messages'), fetch('/api/leads')])
      if (msgRes.ok) {
        const data = await msgRes.json()
        setThreads(data.threads || [])
        setCounts(data.counts || null)
        if (!activeId && data.threads?.length) setActiveId(data.threads[0].id)
      }
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const visibleThreads = useMemo(
    () => filterMessageThreads(threads, { tab, channel, search }),
    [threads, tab, channel, search]
  )

  const activeThread = visibleThreads.find((t) => t.id === activeId) || visibleThreads[0] || null
  const linkedLead = activeThread?.lead_id ? leads.find((l) => l.id === activeThread.lead_id) : null
  const whatsappPhone = activeThread?.channel === 'whatsapp'
    ? normalizeWhatsappPhone(linkedLead?.telephone)
    : ''
  const whatsappDraftUrl = whatsappPhone && linkedLead
    ? buildWhatsappFollowUpUrl(linkedLead, replyText.trim() || undefined)
    : ''

  async function selectThread(thread) {
    setActiveId(thread.id)
    if (thread.unread_count > 0) {
      const res = await fetch('/api/messages', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId: thread.id }),
      })
      if (res.ok) {
        const data = await res.json()
        setThreads(data.threads || [])
        setCounts(data.counts || null)
      }
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault()
    if (!activeThread || !replyText.trim() || sending) return
    setSending(true)
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId: activeThread.id, text: replyText }),
      })
      if (res.ok) {
        const data = await res.json()
        setThreads(data.threads || [])
        setCounts(data.counts || null)
        setReplyText('')
      }
    } finally {
      setSending(false)
    }
  }

  async function handleCreateThread(e) {
    e.preventDefault()
    if (!newForm.contact_name.trim()) return
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_thread', ...newForm }),
    })
    if (res.ok) {
      const data = await res.json()
      setThreads(data.threads || [])
      setCounts(data.counts || null)
      setActiveId(data.thread.id)
      setNewOpen(false)
      setNewForm({ contact_name: '', channel: 'whatsapp', context: '', initial_text: '' })
    }
  }

  const unreadTotal = threads.reduce((sum, t) => sum + (Number(t.unread_count) || 0), 0)

  return (
    <CrmShell
      active="messages"
      breadcrumb="Messages"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
      onSelectLead={(lead) => setDrawerLead(lead)}
    >
      {/* Top Toolbar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Filtrer les discussions">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'all'}
            onClick={() => setTab('all')}
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-[12.5px] font-medium accordee-transition ${
              tab === 'all' ? 'bg-white/90 text-gray-900 shadow-sm' : 'text-gray-600 hover:bg-white/50'
            }`}
          >
            <span>Toutes</span>
            <span className="font-mono-num text-[11.5px] text-gray-400">{threads.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'unread'}
            onClick={() => setTab('unread')}
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-[12.5px] font-medium accordee-transition ${
              tab === 'unread' ? 'bg-white/90 text-gray-900 shadow-sm' : 'text-gray-600 hover:bg-white/50'
            }`}
          >
            <span>Non lues</span>
            <span className="font-mono-num text-[11.5px] text-gray-400">{unreadTotal}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            aria-label="Filtrer par canal"
            className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-gray-700 outline-none"
          >
            <option value="all">Tous les canaux</option>
            {SOURCES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white/90 whitespace-nowrap shrink-0 accordee-transition"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Nouveau message</span>
          </button>
        </div>
      </div>

      {/* 3-Column Chat Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Left: Threads List */}
        <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] flex flex-col min-h-0">
          <div className="p-2.5 border-b border-slate-900/[0.05]">
            <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input">
              <SearchIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Chercher une cliente…"
                className="w-full text-[12.5px] text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
              />
            </label>
          </div>

          <div className="flex-1 overflow-y-auto accordee-scroll divide-y divide-slate-900/[0.04]">
            {loading ? (
              <ListSkeleton rows={5} label="Chargement des messages" />
            ) : visibleThreads.length === 0 ? (
              <div className="p-6 text-center text-[12.5px] text-gray-500">Aucune conversation trouvée.</div>
            ) : (
              visibleThreads.map((thread) => {
                const last = thread.messages?.[thread.messages.length - 1]
                const isSelected = activeThread?.id === thread.id
                const src = getSourceMeta(thread.channel)
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => selectThread(thread)}
                    className={`w-full px-3.5 py-3 text-left flex items-start gap-2.5 accordee-transition ${
                      isSelected ? 'bg-white/80' : 'hover:bg-white/45'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold text-gray-900 shrink-0"
                      style={{ background: getAvatarGradient(thread.contact_name) }}
                    >
                      {getInitials(thread.contact_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-gray-900 truncate">
                          {thread.contact_name}
                        </span>
                        <span className="text-[11px] text-gray-400 shrink-0">
                          {last?.time || formatRelativeActivity(thread.updated_at)}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-gray-500 truncate">
                        {src.short} · {thread.context}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[12px] text-gray-600 truncate">
                          {last ? `${last.sender === 'team' ? 'Vous : ' : ''}${last.text}` : 'Aucun message'}
                        </span>
                        {thread.unread_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-mono-num leading-none shrink-0">
                            {thread.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Center: Conversation Stream */}
        <div className="lg:col-span-8 xl:col-span-6 flex flex-col min-h-[420px] bg-white/20">
          {activeThread ? (
            <>
              <div className="px-5 py-3 border-b border-slate-900/[0.06] bg-white/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold text-gray-900 shrink-0"
                    style={{ background: getAvatarGradient(activeThread.contact_name) }}
                  >
                    {getInitials(activeThread.contact_name)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-gray-900 truncate">
                      {activeThread.contact_name}
                    </div>
                    <div className="text-[11.5px] text-gray-500 truncate">
                      {getSourceMeta(activeThread.channel).label} · {activeThread.context}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activeThread.channel === 'whatsapp' && (
                    whatsappDraftUrl ? (
                      <a
                        href={whatsappDraftUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ouvre WhatsApp avec ce contact et le texte préparé. Tu devras appuyer sur Envoyer dans WhatsApp."
                        className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-[12px] font-medium inline-flex items-center"
                      >
                        Continuer sur WhatsApp
                      </a>
                    ) : (
                      <span
                        title="Ajoute un numéro de téléphone à la fiche du prospect pour ouvrir WhatsApp."
                        className="h-8 px-3 rounded-lg bg-slate-100 text-slate-500 text-[12px] inline-flex items-center"
                      >
                        Numéro WhatsApp manquant
                      </span>
                    )
                  )}
                  {linkedLead && (
                    <button
                      type="button"
                      onClick={() => setDrawerLead(linkedLead)}
                      className="xl:hidden h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 shrink-0"
                    >
                      Fiche prospect
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3.5 accordee-scroll">
                {activeThread.messages.map((msg) => {
                  const isTeam = msg.sender === 'team'
                  return (
                    <div key={msg.id} className={`flex flex-col ${isTeam ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed ${
                          isTeam
                            ? 'bg-[#111827] text-white shadow-sm'
                            : 'liquid-glass-card text-gray-800'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="mt-1 px-1 text-[10.5px] text-gray-400">
                        {msg.author} · {msg.time}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Quick Replies + Composer */}
              <div className="p-3.5 border-t border-slate-900/[0.06] bg-white/40 space-y-2.5">
                <p className="text-[11px] text-slate-500">
                  Cette boîte conserve les messages dans le CRM. Pour envoyer réellement sur WhatsApp, utilise « Continuer sur WhatsApp », puis appuie sur « Envoyer » dans WhatsApp.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_REPLIES.map((snippet) => (
                    <button
                      key={snippet}
                      type="button"
                      onClick={() => setReplyText(snippet)}
                      className="px-2.5 py-1 rounded-lg liquid-glass-pill text-[11.5px] text-gray-600 hover:text-gray-900 accordee-transition"
                    >
                      {snippet}
                    </button>
                  ))}
                </div>
                <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSendMessage(e)
                      }
                    }}
                    placeholder={`Répondre à ${activeThread.contact_name}…`}
                    aria-label="Message à envoyer"
                    className="flex-1 px-3 py-2 rounded-xl liquid-glass-input text-[13px] text-gray-900 placeholder:text-gray-400 outline-none resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    aria-label="Enregistrer le message dans le CRM"
                    className="h-10 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 accordee-transition"
                  >
                    <SendIcon className="w-3.5 h-3.5" />
                    <span>Enregistrer dans le CRM</span>
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[13px] text-gray-400">
              Sélectionnez une conversation.
            </div>
          )}
        </div>

        {/* Right: Linked Lead Context */}
        <aside className="hidden xl:flex xl:col-span-3 border-l border-slate-900/[0.06] p-4 flex-col gap-4 bg-white/30">
          {linkedLead ? (
            <>
              <div className="p-4 rounded-2xl liquid-glass-card space-y-2.5">
                <div className="text-[11px] font-medium text-gray-500">Prospect lié</div>
                <div className="text-[15px] font-semibold text-gray-900">{linkedLead.nom}</div>
                <div className="text-[12.5px] text-gray-600">
                  {linkedLead.produit || 'Article'} {linkedLead.variante ? `· ${linkedLead.variante}` : ''}
                </div>
                <div className="pt-2 border-t border-white/70 flex items-center justify-between text-[12.5px]">
                  <span className="text-gray-500">{getStageMeta(linkedLead.statut).label}</span>
                  <span className="font-mono-num font-semibold text-gray-900">
                    {formatCfa(linkedLead.montant_potentiel)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerLead(linkedLead)}
                  className="w-full h-8 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white/95 accordee-transition"
                >
                  Ouvrir la fiche complète
                </button>
              </div>
              <div className="p-4 rounded-2xl liquid-glass-card space-y-1.5 text-[12px]">
                <div className="font-medium text-gray-900">Prochaine action</div>
                <p className="text-gray-600 leading-relaxed">
                  {linkedLead.prochaine_action || 'Confirmer la disponibilité et le créneau.'}
                </p>
              </div>
            </>
          ) : (
            <div className="p-4 rounded-2xl liquid-glass-card text-[12.5px] text-gray-500">
              Aucun prospect CRM lié à cette discussion.
            </div>
          )}
        </aside>
      </div>

      {/* New Message Modal */}
      {newOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Nouveau message"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setNewOpen(false)
          }}
        >
          <form onSubmit={handleCreateThread} className="w-full max-w-md liquid-glass-modal rounded-2xl p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-gray-900">Démarrer une conversation</h2>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Nom du contact *</span>
              <input
                required
                value={newForm.contact_name}
                onChange={(e) => setNewForm({ ...newForm, contact_name: e.target.value })}
                placeholder="Ex. Fatoumata Touré"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Canal</span>
                <select
                  value={newForm.channel}
                  onChange={(e) => setNewForm({ ...newForm, channel: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  {SOURCES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Article</span>
                <input
                  value={newForm.context}
                  onChange={(e) => setNewForm({ ...newForm, context: e.target.value })}
                  placeholder="Robe en lin…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Premier message</span>
              <textarea
                rows={3}
                value={newForm.initial_text}
                onChange={(e) => setNewForm({ ...newForm, initial_text: e.target.value })}
                placeholder="Bonjour, voici les détails demandés…"
                className="w-full p-3 rounded-lg liquid-glass-input text-[13px] outline-none resize-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewOpen(false)} className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-gray-700">
                Annuler
              </button>
              <button type="submit" className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium">
                Créer la discussion
              </button>
            </div>
          </form>
        </div>
      )}

      <LeadDetailDrawer
        lead={drawerLead}
        onClose={() => setDrawerLead(null)}
        onEdit={() => {}}
        onQuickUpdate={async (id, updates) => {
          await fetch(`/api/leads/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates),
          })
          await loadData()
          setDrawerLead(null)
        }}
        onDelete={async () => {}}
      />

      <LeadEditorModal open={editorOpen} lead={null} onClose={() => setEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
