import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { motion, MotionConfig } from 'framer-motion'
import CrmShell from '../components/CrmShell'
import GhostCustomersPanel from '../components/GhostCustomersPanel'
import { PlusIcon, SearchIcon, WhatsappIcon } from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import WhatsappFollowUpModal from '../components/WhatsappFollowUpModal'
import { authFetch } from '../lib/client-auth'
import { safeNavigate } from '../lib/safe-navigation'
import { TableWorkspaceSkeleton } from '../components/LiquidSkeleton'
import {
  classifyGhostCustomers,
  computeCustomerLoyalty,
  computeLoyaltySummary,
  formatCfa,
  formatCompactCfa,
  formatShortDate,
  getAvatarGradient,
  getBuyingProfileMeta,
  getInitials,
  getSourceMeta,
  getStyleCategoryMeta,
  normalizeStyleProfile,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

export default function CustomersPage() {
  const router = useRouter()
  const teamSession = useTeamSession()

  const [leads, setLeads] = useState([])
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [tasks, setTasks] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  const [section, setSection] = useState('actifs') // 'actifs' | 'fantomes'
  const [search, setSearch] = useState('')
  const [loyaltyFilter, setLoyaltyFilter] = useState('all') // 'all' | 'vip' | 'near_vip' | 'regulier' | 'nouveau'

  // Ghost clients filters
  const [ghostGroup, setGhostGroup] = useState('all')
  const [ghostPreset, setGhostPreset] = useState('standard')
  const [ghostOnlyInStock, setGhostOnlyInStock] = useState(false)
  const [ghostSearch, setGhostSearch] = useState('')
  const [busyLeadId, setBusyLeadId] = useState(null)
  const [notice, setNotice] = useState('')

  const [selectedLead, setSelectedLead] = useState(null)
  const [whatsappLead, setWhatsappLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)

  const flashNotice = useCallback((msg) => {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 3400)
  }, [])

  const loadData = useCallback(async () => {
    try {
      const [leadsRes, statsRes, ordersRes, productsRes, tasksRes] = await Promise.all([
        authFetch('/api/leads'),
        authFetch('/api/stats'),
        authFetch('/api/orders'),
        authFetch('/api/products'),
        authFetch('/api/tasks'),
      ])
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
      if (statsRes.ok) setStats(await statsRes.json())
      if (ordersRes.ok) setOrders((await ordersRes.json()).orders || [])
      if (productsRes.ok) setProducts((await productsRes.json()).products || [])
      if (tasksRes.ok) setTasks((await tasksRes.json()).tasks || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.view === 'fantomes') setSection('fantomes')
    else if (router.query.view === 'actifs') setSection('actifs')
    if (router.query.group === 'disparus' || router.query.group === 'dormants') {
      setGhostGroup(router.query.group)
    }
  }, [router.isReady, router.query.view, router.query.group])

  const wonCustomersEnriched = useMemo(() => {
    return leads
      .filter((l) => l.statut === 'gagne')
      .map((l) => ({
        ...l,
        loyalty: computeCustomerLoyalty(l, orders),
        buyingProfileMeta: getBuyingProfileMeta(l.buying_profile),
        styleProfile: normalizeStyleProfile(l.style_profile),
      }))
      .sort((a, b) => (b.loyalty?.totalSpent || 0) - (a.loyalty?.totalSpent || 0))
  }, [leads, orders])

  const loyaltySummary = useMemo(() => computeLoyaltySummary(leads, orders), [leads, orders])

  const customers = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('fr')
    return wonCustomersEnriched
      .filter((l) => {
        if (loyaltyFilter === 'vip') return l.loyalty.tier === 'vip'
        if (loyaltyFilter === 'regulier') return l.loyalty.tier === 'regulier'
        if (loyaltyFilter === 'nouveau') return l.loyalty.tier === 'nouveau'
        if (loyaltyFilter === 'near_vip') return l.loyalty.nearVip
        return true
      })
      .filter((l) => {
        if (!q) return true
        return [
          l.nom,
          l.telephone,
          l.email,
          l.produit,
          l.ville,
          l.pays,
          l.styleProfile?.favorite_colors,
          l.styleProfile?.top_size,
        ].some((val) => val && String(val).toLocaleLowerCase('fr').includes(q))
      })
  }, [wonCustomersEnriched, loyaltyFilter, search])

  const ghostData = useMemo(
    () =>
      classifyGhostCustomers(leads, orders, products, {
        preset: ghostPreset,
        group: ghostGroup,
        search: ghostSearch,
        onlyInStock: ghostOnlyInStock,
      }),
    [leads, orders, products, ghostPreset, ghostGroup, ghostSearch, ghostOnlyInStock]
  )

  const scheduledLeadIds = useMemo(() => {
    const ids = new Set()
    for (const task of tasks) {
      if (task?.status === 'pending' && task?.lead_id != null) {
        ids.add(Number(task.lead_id))
      }
    }
    return ids
  }, [tasks])

  const totalRevenue = wonCustomersEnriched.reduce(
    (sum, c) => sum + Math.max(Number(c.loyalty?.totalSpent) || 0, Number(c.montant_potentiel) || 0),
    0
  )
  const averageOrder = wonCustomersEnriched.length ? Math.round(totalRevenue / wonCustomersEnriched.length) : 0

  async function handleMarkGhostContacted(lead) {
    if (!lead?.id) return
    setBusyLeadId(lead.id)
    try {
      const response = await authFetch(`/api/leads/${lead.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ touchContact: true }),
      })
      if (!response.ok) {
        const err = await response.json().catch(() => ({}))
        throw new Error(err.error || 'Impossible d’enregistrer la relance.')
      }
      await loadData()
      flashNotice(`Relance enregistrée pour ${lead.nom || 'ce client'}.`)
    } catch (err) {
      flashNotice(err.message || 'Impossible d’enregistrer la relance.')
    } finally {
      setBusyLeadId(null)
    }
  }

  async function handleScheduleGhostFollowUp(lead) {
    if (!lead?.id) return
    setBusyLeadId(lead.id)
    try {
      const tomorrow = new Date(Date.now() + 86400000)
      tomorrow.setHours(10, 0, 0, 0)
      const assignedTo =
        lead.responsable ||
        teamSession?.activeMember?.firstName ||
        teamSession?.activeMember?.shortName ||
        'MARYLINE'

      const response = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Relancer ${lead.nom || 'client'} (${lead.ghostGroup === 'dormants' ? 'client dormant' : 'prospect disparu'})`,
          description: lead.produit
            ? `Relance client fantôme · Article : ${lead.produit}${lead.variante ? ` (${lead.variante})` : ''}.`
            : 'Relance client fantôme depuis la section Clients.',
          leadId: lead.id,
          dueAt: tomorrow.toISOString(),
          assignedTo,
          kind: 'followup',
          channel: 'whatsapp',
          priority: lead.isCritical ? 'high' : 'normal',
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.error || 'Impossible de planifier la relance.')
      }
      await loadData()
      flashNotice(`Relance WhatsApp planifiée demain à 10h pour ${lead.nom || 'ce client'}.`)
    } catch (err) {
      flashNotice(err.message || 'Impossible de planifier la relance.')
    } finally {
      setBusyLeadId(null)
    }
  }

  function handleSectionChange(nextSection) {
    setSection(nextSection)
    safeNavigate(
      router,
      nextSection === 'fantomes' ? '/customers?view=fantomes' : '/customers',
      { replace: true, shallow: true }
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <CrmShell
        active="customers"
        breadcrumb={section === 'fantomes' ? 'Clients / Clients fantômes' : 'Clients'}
        leadCount={stats?.total ?? leads.length}
        overdueCount={stats?.alerte ?? 0}
        workspaceCounts={stats?.workspaceCounts}
        leads={leads}
        onSelectLead={(lead) => setSelectedLead(lead)}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col flex-1 min-h-0"
        >
          {/* Section Switcher Header */}
          <div className="px-4 md:px-6 py-3 border-b border-white/75 bg-white/30 backdrop-blur-lg flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Vues clients"
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/60 border border-white/85"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={section === 'actifs'}
                  onClick={() => handleSectionChange('actifs')}
                  className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold whitespace-nowrap shrink-0 accordee-transition ${
                    section === 'actifs'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                  }`}
                >
                  Clients gagnés{' '}
                  <span className="font-mono-num opacity-80 ml-1">{wonCustomersEnriched.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={section === 'fantomes'}
                  onClick={() => handleSectionChange('fantomes')}
                  className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold whitespace-nowrap shrink-0 accordee-transition ${
                    section === 'fantomes'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                  }`}
                >
                  Clients fantômes{' '}
                  <span className="font-mono-num opacity-80 ml-1">{ghostData.counts.total}</span>
                </button>
              </div>

              {notice && (
                <div
                  role="status"
                  className="text-[12px] font-medium text-emerald-800 bg-emerald-50/90 border border-emerald-200 px-3 py-1 rounded-lg"
                >
                  {notice}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingLead(null)
                setEditorOpen(true)
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Nouveau client</span>
            </button>
          </div>

          {section === 'fantomes' ? (
            <GhostCustomersPanel
              ghostData={ghostData}
              loading={loading}
              group={ghostGroup}
              onGroupChange={setGhostGroup}
              preset={ghostPreset}
              onPresetChange={setGhostPreset}
              onlyInStock={ghostOnlyInStock}
              onToggleOnlyInStock={() => setGhostOnlyInStock((prev) => !prev)}
              search={ghostSearch}
              onSearchChange={setGhostSearch}
              scheduledLeadIds={scheduledLeadIds}
              busyLeadId={busyLeadId}
              onSelectLead={(lead) => setSelectedLead(lead)}
              onOpenWhatsapp={(lead) => setWhatsappLead(lead)}
              onMarkContacted={handleMarkGhostContacted}
              onScheduleFollowUp={handleScheduleGhostFollowUp}
              onResetFilters={() => {
                setGhostGroup('all')
                setGhostOnlyInStock(false)
                setGhostSearch('')
              }}
            />
          ) : (
            <>
              {/* Summary Strip for Won Customers & VIP Loyalty */}
              <section
                aria-label="Résumé clients et fidélité"
                className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/75 bg-white/20 backdrop-blur-lg"
              >
                <div className="px-5 py-3.5 border-b lg:border-b-0 border-r border-white/65">
                  <div className="text-[11.5px] font-medium text-slate-600">Clients gagnés</div>
                  <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">
                    {wonCustomersEnriched.length}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-slate-500 font-mono-num">
                    {loyaltySummary.vipCount} VIP · {loyaltySummary.regulierCount} réguliers
                  </div>
                </div>
                <div className="px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-white/65">
                  <div className="text-[11.5px] font-medium text-slate-600">Chiffre d’affaires cumulé</div>
                  <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">
                    {formatCfa(totalRevenue)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-slate-500 font-mono-num">
                    Panier moy. {formatCfa(averageOrder)}
                  </div>
                </div>
                <div className="px-5 py-3.5 border-r border-white/65">
                  <div className="text-[11.5px] font-medium text-slate-600">Proches du palier VIP</div>
                  <button
                    type="button"
                    onClick={() => setLoyaltyFilter((prev) => (prev === 'near_vip' ? 'all' : 'near_vip'))}
                    className="mt-1 text-[20px] font-semibold font-mono-num text-emerald-700 hover:underline text-left"
                  >
                    {loyaltySummary.nearVipCount}
                  </button>
                  <div className="mt-0.5 text-[11.5px] text-slate-500">
                    Geste commercial conseillé (1 cmd)
                  </div>
                </div>
                <div className="px-5 py-3.5">
                  <div className="text-[11.5px] font-medium text-slate-600">Clients fantômes détectés</div>
                  <button
                    type="button"
                    onClick={() => handleSectionChange('fantomes')}
                    className="mt-1 text-[20px] font-semibold font-mono-num text-amber-700 hover:underline text-left"
                  >
                    {ghostData.counts.total}
                  </button>
                  <div className="mt-0.5 text-[11.5px] text-slate-500">
                    {ghostData.counts.disparus} disparus · {ghostData.counts.dormants} dormants
                  </div>
                </div>
              </section>

              <div className="px-4 md:px-6 py-2.5 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                  <label className="w-full sm:w-64 flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input focus-within:border-white shrink-0">
                    <SearchIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Rechercher nom, taille, ville…"
                      className="w-full text-[12.5px] text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
                    />
                  </label>

                  <div
                    role="group"
                    aria-label="Filtrer par fidélité"
                    className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/55 border border-white/85"
                  >
                    {[
                      { key: 'all', label: 'Tous', count: loyaltySummary.totalCustomers },
                      { key: 'vip', label: 'VIP / Ami', count: loyaltySummary.vipCount },
                      { key: 'near_vip', label: 'Proches VIP', count: loyaltySummary.nearVipCount },
                      { key: 'regulier', label: 'Réguliers', count: loyaltySummary.regulierCount },
                      { key: 'nouveau', label: 'Nouveaux', count: loyaltySummary.nouveauCount },
                    ].map((tab) => {
                      const active = loyaltyFilter === tab.key
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setLoyaltyFilter(tab.key)}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                            active
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                          }`}
                        >
                          {tab.label}{' '}
                          <span className="font-mono-num opacity-75">{tab.count}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <span className="text-[12px] font-mono-num text-gray-600 whitespace-nowrap shrink-0">
                  {customers.length} client{customers.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="flex-1 overflow-x-auto accordee-scroll">
                {loading ? (
                  <TableWorkspaceSkeleton rows={5} label="Chargement des clients" />
                ) : (
                  <table className="w-full min-w-[940px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-white/75 bg-white/35 text-[11.5px] font-medium text-slate-600">
                        <th className="w-12 pl-5 pr-2 py-2.5 font-mono-num">#</th>
                        <th className="px-3 py-2.5">Client & Profil</th>
                        <th className="px-3 py-2.5">Fidélité</th>
                        <th className="px-3 py-2.5">Carnet de style</th>
                        <th className="px-3 py-2.5">Cadeaux & Promos</th>
                        <th className="px-3 py-2.5">Total dépensé</th>
                        <th className="px-3 py-2.5">Dernier achat</th>
                        <th className="pr-5 pl-2 py-2.5 text-right">Relance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/60 text-[13px]">
                      {customers.map((c, idx) => {
                        const loy = c.loyalty
                        const sp = c.styleProfile
                        const styleMeta = getStyleCategoryMeta(sp?.style)
                        const sizeSummary = [
                          sp?.top_size ? `H:${sp.top_size}` : '',
                          sp?.bottom_size ? `B:${sp.bottom_size}` : '',
                          sp?.shoe_size ? `P:${sp.shoe_size}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                        const tierTextClass =
                          loy.tier === 'vip'
                            ? 'text-amber-800'
                            : loy.tier === 'regulier'
                              ? 'text-emerald-800'
                              : 'text-slate-700'

                        return (
                          <tr
                            key={c.id}
                            onClick={() => setSelectedLead(c)}
                            className="hover:bg-white/40 cursor-pointer accordee-transition"
                          >
                            <td className="pl-5 pr-2 py-2.5 font-mono-num text-[12px] text-gray-400">{idx + 1}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="w-7 h-7 rounded-md flex items-center justify-center text-[10.5px] font-semibold text-gray-900 shrink-0"
                                  style={{ background: getAvatarGradient(c.nom || c.telephone) }}
                                >
                                  {getInitials(c.nom, c.telephone)}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-medium text-gray-900">{c.nom || 'Client'}</div>
                                  <div className="text-[11px] text-gray-500">
                                    {c.buyingProfileMeta?.shortLabel || getSourceMeta(c.source).short}
                                    {c.ville ? ` · ${c.ville}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <div className={`font-semibold text-[12.5px] ${tierTextClass}`}>
                                {loy.tierMeta.shortLabel}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-num">
                                {loy.orderCount} cmd{loy.orderCount > 1 ? 's' : ''}
                                {loy.nearVip ? ' · Proche VIP' : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="text-[12.5px] text-slate-800 whitespace-nowrap">
                                {[styleMeta?.label, sizeSummary].filter(Boolean).join(' · ') || c.produit || '—'}
                              </div>
                              {sp?.favorite_colors && (
                                <div className="text-[11px] text-slate-500 truncate max-w-[190px]">
                                  {sp.favorite_colors}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {loy.perksCount > 0 ? (
                                <div>
                                  <div className="text-[12.5px] font-medium text-slate-900 font-mono-num">
                                    {loy.perksCount} avantage{loy.perksCount > 1 ? 's' : ''}
                                  </div>
                                  {loy.perksTotalValue > 0 && (
                                    <div className="text-[11px] text-slate-500 font-mono-num">
                                      {formatCompactCfa(loy.perksTotalValue)}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[12px] text-slate-400">Aucun</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono-num font-medium text-gray-900 whitespace-nowrap">
                              {formatCfa(loy.totalSpent)}
                            </td>
                            <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">
                              {formatShortDate(c.date_cloture || c.date_maj)}
                            </td>
                            <td className="pr-5 pl-2 py-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setWhatsappLead(c)
                                }}
                                aria-label={`Relancer ${c.nom || 'ce client'} sur WhatsApp`}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-emerald-800 hover:bg-white whitespace-nowrap shrink-0"
                              >
                                <WhatsappIcon className="w-3.5 h-3.5 text-emerald-600" />
                                <span>WhatsApp</span>
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                      {customers.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-[13px] text-gray-500">
                            Aucun client gagné ne correspond à ces filtres.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </motion.div>

        <LeadDetailDrawer
          lead={selectedLead}
          orders={orders}
          onClose={() => setSelectedLead(null)}
          onEdit={(lead) => {
            setSelectedLead(null)
            setEditingLead(lead)
            setEditorOpen(true)
          }}
          onQuickUpdate={async (id, updates) => {
            await authFetch(`/api/leads/${id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(updates),
            })
            await loadData()
            setSelectedLead(null)
          }}
          onDelete={async (lead) => {
            if (lead.demo) return
            await authFetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
            setSelectedLead(null)
            await loadData()
          }}
          onLeadUpdated={async (updatedLead) => {
            setSelectedLead(updatedLead)
            await loadData()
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

        {whatsappLead && (
          <WhatsappFollowUpModal
            lead={whatsappLead}
            onClose={() => setWhatsappLead(null)}
            onMarkFollowedUp={handleMarkGhostContacted}
          />
        )}
      </CrmShell>
    </MotionConfig>
  )
}
