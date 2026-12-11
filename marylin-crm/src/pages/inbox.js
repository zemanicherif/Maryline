import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { motion } from 'framer-motion'
import CrmShell from '../components/CrmShell'
import TeamInboxPanel from '../components/TeamInboxPanel'
import {
  ArchiveIcon,
  BellIcon,
  CheckIcon,
  InboxIcon,
  SearchIcon,
  UsersGroupIcon,
} from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import { ListSkeleton } from '../components/LiquidSkeleton'
import {
  TEAM_GENERAL_CHANNEL_ID,
  filterInboxItems,
  formatCfa,
  formatRelativeActivity,
  getAvatarGradient,
  getInitials,
  getStageMeta,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

export default function InboxPage() {
  const router = useRouter()
  const teamSession = useTeamSession()
  const [sectionView, setSectionView] = useState('team')
  const [items, setItems] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [drawerLead, setDrawerLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.view === 'alerts') {
      setSectionView('alerts')
    } else if (router.query.view === 'team' || router.query.channel) {
      setSectionView('team')
    }
  }, [router.isReady, router.query.view, router.query.channel])

  async function loadData() {
    try {
      const [inboxRes, leadsRes] = await Promise.all([fetch('/api/inbox'), fetch('/api/leads')])
      if (inboxRes.ok) {
        const data = await inboxRes.json()
        setItems(data.items || [])
        setCounts(data.counts || null)
        if (!selectedId && data.items?.length) {
          setSelectedId(data.items[0].id)
        }
      }
      if (leadsRes.ok) {
        setLeads((await leadsRes.json()).leads || [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const visibleItems = useMemo(
    () => filterInboxItems(items, { tab, search }),
    [items, tab, search]
  )

  const selectedItem = visibleItems.find((i) => i.id === selectedId) || visibleItems[0] || null
  const linkedLead = selectedItem?.lead_id ? leads.find((l) => l.id === selectedItem.lead_id) : null

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2800)
  }

  async function updateItem(id, updates, msg) {
    const res = await fetch('/api/inbox', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...updates }),
    })
    if (res.ok) {
      const data = await res.json()
      setItems(data.items || [])
      setCounts(data.counts || null)
      if (msg) flash(msg)
    }
  }

  async function markAllRead() {
    const res = await fetch('/api/inbox', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAllRead: true }),
    })
    if (res.ok) {
      const data = await res.json()
      setItems(data.items || [])
      setCounts(data.counts || null)
      flash('Toutes les notifications ont été marquées comme lues.')
    }
  }

  const unreadCount = items.filter((i) => i.unread && !i.archived).length
  const teamUnreadCount = teamSession?.unreadState?.totalUnread ?? 0
  const requestedChannel = typeof router.query.channel === 'string'
    ? router.query.channel
    : TEAM_GENERAL_CHANNEL_ID

  const tabs = [
    { key: 'all', label: 'Tout', count: items.filter((i) => !i.archived).length },
    { key: 'unread', label: 'Non lus', count: unreadCount },
    { key: 'alerts', label: 'Relances & alertes', count: items.filter((i) => !i.archived && i.type === 'alert').length },
    { key: 'messages', label: 'Messages', count: items.filter((i) => !i.archived && (i.type === 'message' || i.type === 'email')).length },
    { key: 'orders', label: 'Commandes', count: items.filter((i) => !i.archived && i.type === 'order').length },
    { key: 'archived', label: 'Archives', count: items.filter((i) => i.archived).length },
  ]

  return (
    <CrmShell
      active="inbox"
      breadcrumb="Boîte de réception"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
      onSelectLead={(lead) => setDrawerLead(lead)}
    >
      {/* Primary Space Switcher inside Boîte de réception */}
      <div className="px-3.5 sm:px-6 min-h-[52px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto" role="tablist" aria-label="Espaces de la boîte de réception">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            role="tab"
            data-testid="inbox-tab-team"
            aria-selected={sectionView === 'team'}
            onClick={() => setSectionView('team')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 h-10 sm:h-9 rounded-xl text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              sectionView === 'team'
                ? 'bg-white/95 text-slate-950 shadow-sm border border-emerald-300/80 ring-1 ring-emerald-200/50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <UsersGroupIcon className="w-4 h-4 text-emerald-600" />
            <span>Équipe & Agents</span>
            {teamUnreadCount > 0 && (
              <span className="font-mono-num text-[10.5px] font-bold bg-emerald-600 text-white px-1.5 py-0.5 rounded-full leading-none">
                {teamUnreadCount}
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            role="tab"
            data-testid="inbox-tab-alerts"
            aria-selected={sectionView === 'alerts'}
            onClick={() => setSectionView('alerts')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 h-10 sm:h-9 rounded-xl text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              sectionView === 'alerts'
                ? 'bg-white/95 text-slate-950 shadow-sm border border-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <BellIcon className="w-4 h-4 text-slate-500" />
            <span>Alertes CRM</span>
            <span className="font-mono-num text-[10.5px] font-bold text-slate-500 bg-white/80 px-1.5 py-0.5 rounded-full leading-none">
              {unreadCount}
            </span>
          </motion.button>
        </div>

        {sectionView === 'team' ? (
          <div className="text-[12px] text-slate-500 flex items-center gap-2">
            <span>Canal général & messages directs entre propriétaire et commerciaux</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-700 hover:text-gray-900 disabled:opacity-45 whitespace-nowrap shrink-0 accordee-transition"
          >
            <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
            <span>Tout marquer comme lu</span>
          </button>
        )}
      </div>

      {sectionView === 'team' ? (
        <TeamInboxPanel initialChannel={requestedChannel} onStatusFlash={flash} />
      ) : (
        <>
          {/* Alerts Filter Strip */}
          <div className="px-4 md:px-6 py-2 border-b border-slate-900/[0.06] bg-white/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filtrer les alertes CRM">
              {tabs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  onClick={() => setTab(item.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                    tab === item.key ? 'bg-white/90 text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900 hover:bg-white/50'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono-num text-[11px] text-gray-400">{item.count}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="w-56 sm:w-64 flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input">
                <SearchIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher dans les alertes…"
                  className="w-full text-[12.5px] text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
                />
              </label>
              <span className="text-[12px] font-mono-num text-gray-500">
                {visibleItems.length} élément{visibleItems.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {/* Split View */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left List */}
        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] overflow-y-auto accordee-scroll divide-y divide-slate-900/[0.05]">
          {loading ? (
            <ListSkeleton rows={6} label="Chargement des notifications" />
          ) : visibleItems.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <InboxIcon className="w-7 h-7 text-gray-300 mx-auto" />
              <p className="text-[13px] text-gray-500">Aucun élément dans cette vue.</p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const isSelected = selectedItem?.id === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id)
                    if (item.unread) updateItem(item.id, { unread: false })
                  }}
                  className={`w-full px-4 py-3.5 text-left flex items-start gap-3 accordee-transition ${
                    isSelected ? 'bg-white/75' : 'hover:bg-white/45'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold text-gray-900 shrink-0 mt-0.5"
                    style={{ background: getAvatarGradient(item.lead_name || item.channel) }}
                  >
                    {getInitials(item.lead_name || item.channel)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[13px] truncate ${item.unread ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                        {item.title}
                      </span>
                      {item.unread && (
                        <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" aria-label="Non lu" />
                      )}
                    </div>
                    <p className="text-[12px] text-gray-500 line-clamp-2 mt-0.5 leading-relaxed">
                      {item.body}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-gray-400">
                      <span>{item.channel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeActivity(item.created_at)}</span>
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 p-5 md:p-7 flex flex-col justify-between bg-white/25">
          {selectedItem ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11.5px] text-gray-500 flex items-center gap-2">
                    <span>{selectedItem.channel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeActivity(selectedItem.created_at)}</span>
                  </div>
                  <h2 className="text-[18px] font-semibold text-gray-900">
                    {selectedItem.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateItem(selectedItem.id, { unread: !selectedItem.unread })}
                    className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-700 hover:text-gray-900 accordee-transition"
                  >
                    {selectedItem.unread ? 'Marquer lu' : 'Marquer non lu'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateItem(
                        selectedItem.id,
                        { archived: !selectedItem.archived },
                        selectedItem.archived ? 'Élément restauré.' : 'Élément archivé.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-700 hover:text-gray-900 accordee-transition"
                  >
                    <ArchiveIcon className="w-3.5 h-3.5" />
                    <span>{selectedItem.archived ? 'Restaurer' : 'Archiver'}</span>
                  </button>
                </div>
              </div>

              <div className="p-5 rounded-2xl liquid-glass-card text-[14px] text-gray-700 leading-relaxed">
                {selectedItem.body}
              </div>

              {linkedLead && (
                <div className="p-4 rounded-2xl liquid-glass-card flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[11.5px] text-gray-500">Prospect associé</div>
                    <div className="text-[14px] font-semibold text-gray-900 mt-0.5">
                      {linkedLead.nom} · {linkedLead.produit}
                    </div>
                    <div className="text-[12px] text-gray-500 mt-0.5 font-mono-num">
                      {formatCfa(linkedLead.montant_potentiel)} · {getStageMeta(linkedLead.statut).label}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/messages"
                      className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-700 inline-flex items-center"
                    >
                      Ouvrir la discussion
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDrawerLead(linkedLead)}
                      className="h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                    >
                      Voir la fiche
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[13px] text-gray-400">
              Sélectionnez une notification pour afficher son détail.
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-[12.5px] shadow-lg">
          {notice}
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

      <LeadEditorModal
        open={editorOpen}
        lead={null}
        onClose={() => setEditorOpen(false)}
        onSaved={loadData}
      />
    </CrmShell>
  )
}
