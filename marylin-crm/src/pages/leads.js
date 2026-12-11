import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import CrmShell from '../components/CrmShell'
import {
  DownloadIcon,
  KanbanIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
  TableIcon,
  TrendIcon,
  WhatsappIcon,
} from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import WhatsappFollowUpModal from '../components/WhatsappFollowUpModal'
import { TableWorkspaceSkeleton } from '../components/LiquidSkeleton'
import {
  SOURCES,
  STAGE_PROBABILITIES,
  STAGES,
  computeTabCounts,
  computeTableTotals,
  daysSince,
  filterLeads,
  formatCfa,
  formatRelativeActivity,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  getStageMeta,
  groupForecastLeads,
} from '../lib/crm-metrics'

const TABLE_COLUMNS = [
  { key: 'client', label: 'Client' },
  { key: 'stage', label: 'Étape' },
  { key: 'value', label: 'Montant' },
  { key: 'probability', label: 'Probabilité' },
  { key: 'expectedClose', label: 'Commande prévue' },
  { key: 'contact', label: 'Contact' },
  { key: 'nextStep', label: 'Prochaine action' },
  { key: 'source', label: 'Source' },
  { key: 'owner', label: 'Responsable' },
  { key: 'activity', label: 'Dernière activité' },
]

export default function LeadsWorkspacePage() {
  const router = useRouter()
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [tab, setTab] = useState('ouverts')
  const [layout, setLayout] = useState('table')
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [stageFilter, setStageFilter] = useState('all')
  const [selectedIds, setSelectedIds] = useState([])
  const [showViewMenu, setShowViewMenu] = useState(false)
  const viewMenuRef = useRef(null)
  const [visibleColumns, setVisibleColumns] = useState(TABLE_COLUMNS.map((c) => c.key))

  const [drawerLead, setDrawerLead] = useState(null)
  const [whatsappLead, setWhatsappLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)

  async function loadData() {
    setError('')
    try {
      const [leadsRes, statsRes] = await Promise.all([fetch('/api/leads'), fetch('/api/stats')])
      if (!leadsRes.ok || !statsRes.ok) throw new Error('Impossible de charger les prospects.')
      const leadsData = await leadsRes.json()
      const statsData = await statsRes.json()
      setLeads(leadsData.leads || [])
      setStats(statsData)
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
    if (!showViewMenu) return undefined

    function handlePointerDown(event) {
      if (!viewMenuRef.current?.contains(event.target)) setShowViewMenu(false)
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') setShowViewMenu(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [showViewMenu])

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.view === 'relances') setTab('relances')
    else if (router.query.view === 'gagne') setTab('gagne')
    else if (router.query.view === 'tous') setTab('tous')
    else if (router.query.view === 'perdu') setTab('perdu')

    if (router.query.layout === 'kanban' || router.query.layout === 'forecast') {
      setLayout(router.query.layout)
    }
    if (typeof router.query.source === 'string') {
      setSourceFilter(router.query.source)
    }
    if (typeof router.query.search === 'string') {
      setSearch(router.query.search)
    }
    if (router.query.new === '1') {
      setEditingLead(null)
      setEditorOpen(true)
    }
    if (router.query.lead && leads.length > 0) {
      const target = leads.find((l) => String(l.id) === String(router.query.lead))
      if (target) setDrawerLead(target)
    }
  }, [router.isReady, router.query, leads.length])

  const tabCounts = useMemo(() => computeTabCounts(leads), [leads])
  const visibleLeads = useMemo(
    () => filterLeads(leads, { tab, sourceFilter, stageFilter, search }),
    [leads, tab, sourceFilter, stageFilter, search]
  )
  const tableTotals = useMemo(() => computeTableTotals(visibleLeads), [visibleLeads])
  const forecastGroups = useMemo(() => groupForecastLeads(visibleLeads), [visibleLeads])
  const columns = TABLE_COLUMNS.filter((col) => visibleColumns.includes(col.key))

  function showToast(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 3200)
  }

  async function handleQuickUpdate(id, updates) {
    try {
      const res = await fetch(`/api/leads/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      })
      if (!res.ok) throw new Error('Mise à jour impossible.')
      await loadData()
      const refreshed = await fetch(`/api/leads/${id}`)
      if (refreshed.ok && drawerLead?.id === id) {
        setDrawerLead(await refreshed.json())
      }
      showToast('Prospect mis à jour.')
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleBulkStage(newStage) {
    if (selectedIds.length === 0) return
    await Promise.all(
      selectedIds.map((id) =>
        fetch(`/api/leads/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ statut: newStage }),
        })
      )
    )
    setSelectedIds([])
    await loadData()
    showToast(`${selectedIds.length} prospect(s) mis à jour.`)
  }

  async function handleDelete(lead) {
    if (lead.demo) return
    const res = await fetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
    if (res.ok) {
      setDrawerLead(null)
      await loadData()
      showToast('Prospect supprimé.')
    }
  }

  function exportCsv(list = visibleLeads) {
    const csvValue = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const headings = ['Client', 'Téléphone', 'E-mail', 'Étape', 'Montant CFA', 'Probabilité', 'Commande prévue', 'Article', 'Variante', 'Prochaine action', 'Source', 'Responsable', 'Dernière activité']
    const rows = list.map((l) => [
      l.nom,
      l.telephone,
      l.email,
      getStageMeta(l.statut).label,
      l.montant_potentiel,
      l.probabilite,
      l.date_cloture_prevue,
      l.produit,
      l.variante,
      l.prochaine_action,
      getSourceMeta(l.source).label,
      l.responsable,
      l.dernier_contact,
    ])
    const csv = `\uFEFF${[headings, ...rows].map((row) => row.map(csvValue).join(';')).join('\r\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'prospects-maryline.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const allVisibleSelected = visibleLeads.length > 0 && visibleLeads.every((l) => selectedIds.includes(l.id))
  const toggleAllVisible = () => {
    const ids = visibleLeads.map((l) => l.id)
    setSelectedIds((cur) =>
      ids.every((id) => cur.includes(id)) ? cur.filter((id) => !ids.includes(id)) : [...new Set([...cur, ...ids])]
    )
  }

  const tabs = [
    { key: 'ouverts', label: 'Ouverts', count: tabCounts.ouverts },
    { key: 'moi', label: 'Mes leads', count: tabCounts.moi },
    { key: 'gagne', label: 'Gagnés', count: tabCounts.gagne },
    { key: 'perdu', label: 'Perdus', count: tabCounts.perdu },
    { key: 'relances', label: 'Relances', count: tabCounts.relances },
    { key: 'tous', label: 'Tous', count: tabCounts.tous },
  ]

  return (
    <CrmShell
      active="leads"
      breadcrumb="Prospects"
      leadCount={stats?.total ?? leads.length}
      overdueCount={stats?.alerte ?? 0}
      workspaceCounts={stats?.workspaceCounts}
      leads={leads}
      onNewLead={() => {
        setEditingLead(null)
        setEditorOpen(true)
      }}
      onSelectLead={(lead) => setDrawerLead(lead)}
    >
      {/* Sub-header Tabs & View Controls (Exact Accordee /leads Toolbar) */}
      <div className={`px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3 ${showViewMenu ? 'relative z-40' : ''}`}>
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filtrer les prospects">
          {tabs.map((item) => {
            const activeTab = tab === item.key
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={activeTab}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                  activeTab ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-700 hover:text-slate-950 hover:bg-white/45'
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono-num text-[11.5px] text-slate-500">{item.count}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 rounded-xl liquid-glass-pill" role="group" aria-label="Disposition">
            <button
              type="button"
              onClick={() => setLayout('table')}
              aria-pressed={layout === 'table'}
              aria-label="Vue tableau"
              title="Tableau"
              className={`p-1.5 rounded-lg accordee-transition ${layout === 'table' ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950'}`}
            >
              <TableIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('kanban')}
              aria-pressed={layout === 'kanban'}
              aria-label="Vue Kanban"
              title="Kanban"
              className={`p-1.5 rounded-lg accordee-transition ${layout === 'kanban' ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950'}`}
            >
              <KanbanIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('forecast')}
              aria-pressed={layout === 'forecast'}
              aria-label="Vue prévision"
              title="Prévision"
              className={`p-1.5 rounded-lg accordee-transition ${layout === 'forecast' ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950'}`}
            >
              <TrendIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div ref={viewMenuRef} className={`relative ${showViewMenu ? 'z-50' : ''}`}>
            <button
              type="button"
              onClick={() => setShowViewMenu((prev) => !prev)}
              aria-expanded={showViewMenu}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 whitespace-nowrap shrink-0 accordee-transition"
            >
              <SlidersIcon className="w-3.5 h-3.5 text-slate-600" />
              <span>Colonnes</span>
            </button>
            {showViewMenu && (
              <div className="absolute right-0 mt-1.5 w-52 liquid-glass-modal rounded-xl p-3 z-50 space-y-1.5">
                <div className="text-[11.5px] font-semibold text-slate-900 pb-1 border-b border-white/75">
                  Colonnes visibles
                </div>
                {TABLE_COLUMNS.map((col) => (
                  <label key={col.key} className="flex items-center gap-2 text-[12.5px] text-gray-700 py-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibleColumns.includes(col.key)}
                      onChange={() =>
                        setVisibleColumns((cur) =>
                          cur.includes(col.key) ? cur.filter((k) => k !== col.key) : [...cur, col.key]
                        )
                      }
                      className="rounded border-gray-300 accent-gray-900"
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => exportCsv(visibleLeads)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 whitespace-nowrap shrink-0 accordee-transition"
          >
            <DownloadIcon className="w-3.5 h-3.5 text-slate-600" />
            <span>Exporter</span>
          </button>
        </div>
      </div>

      {/* Attached 4-Column Pipeline Summary Strip (Liquid Glass) */}
      <section aria-label="Résumé du pipeline" className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/75 bg-white/20 backdrop-blur-lg">
        <div className="px-5 py-3.5 border-b lg:border-b-0 border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Pipeline ouvert</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num tracking-tight text-slate-900">
            {formatCfa(stats?.pipeline)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {stats?.ouverts ?? 0} prospects ouverts
          </div>
        </div>
        <div className="px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Pondéré</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num tracking-tight text-slate-900">
            {formatCfa(stats?.pondere)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">Montant × probabilité</div>
        </div>
        <div className="px-5 py-3.5 border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Taux de signature</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num tracking-tight text-slate-900">
            {Math.round(stats?.taux_conversion ?? 0)}%
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {stats?.gagnes_90_jours ?? 0} sur {stats?.fermes_90_jours ?? 0} clos sur 90 jours
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[11.5px] font-medium text-slate-600">Délai avant signature</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num tracking-tight text-slate-900">
            {stats?.jours_signature ?? 0} jours
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">Moyenne des commandes gagnées</div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div className="px-4 md:px-6 py-2.5 border-b border-white/75 bg-white/15 backdrop-blur-md flex flex-wrap items-center gap-2.5">
        <label className="flex-1 min-w-[200px] flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input focus-within:border-white">
          <SearchIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un nom, téléphone, article, pays…"
            className="w-full text-[12.5px] text-slate-900 placeholder:text-slate-500 outline-none bg-transparent"
          />
        </label>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          aria-label="Filtrer par source"
          className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12.5px] text-slate-800 outline-none"
        >
          <option value="all">Toutes les sources</option>
          {SOURCES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          aria-label="Filtrer par étape"
          className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12.5px] text-slate-800 outline-none"
        >
          <option value="all">Toutes les étapes</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <span className="text-[12px] font-mono-num text-slate-700 ml-auto">
          {visibleLeads.length} résultat{visibleLeads.length > 1 ? 's' : ''}
        </span>
      </div>

      {error && (
        <div className="mx-6 mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[12.5px]" role="alert">
          {error}
        </div>
      )}

      {/* Main Content Area: Table / Kanban / Forecast */}
      {loading ? (
        <TableWorkspaceSkeleton rows={6} label="Chargement des prospects" />
      ) : layout === 'table' ? (
        <div className="flex-1 flex flex-col justify-between overflow-x-auto accordee-scroll">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-900/[0.06] bg-white/35 text-[11px] font-medium text-gray-500">
                <th className="w-7 pl-3 pr-1 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Sélectionner tous les prospects visibles"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="rounded border-gray-300 accent-gray-900 cursor-pointer"
                  />
                </th>
                <th className="w-6 px-1 py-2.5 font-mono-num">#</th>
                {columns.map((col) => (
                  <th key={col.key} className="px-1.5 py-2.5 whitespace-nowrap">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/60 text-[12.5px]">
              {visibleLeads.map((lead, idx) => {
                const stage = getStageMeta(lead.statut)
                const source = getSourceMeta(lead.source)
                const idleDays = daysSince(lead.dernier_contact || lead.date_creation) ?? 0
                const probability = Number(lead.probabilite ?? STAGE_PROBABILITIES[lead.statut] ?? 0)
                const isStale = idleDays >= 7 && lead.statut !== 'gagne' && lead.statut !== 'perdu'

                return (
                  <tr
                    key={lead.id}
                    onClick={() => setDrawerLead(lead)}
                    className="hover:bg-white/40 cursor-pointer accordee-transition"
                  >
                    <td className="pl-3 pr-1 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Sélectionner ${lead.nom || lead.telephone}`}
                        checked={selectedIds.includes(lead.id)}
                        onChange={() =>
                          setSelectedIds((cur) =>
                            cur.includes(lead.id) ? cur.filter((v) => v !== lead.id) : [...cur, lead.id]
                          )
                        }
                        className="rounded border-gray-300 accent-gray-900 cursor-pointer"
                      />
                    </td>
                    <td className="px-1 py-2.5 font-mono-num text-[11.5px] text-gray-400">
                      {idx + 1}
                    </td>
                    {columns.map((col) => {
                      if (col.key === 'client') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold text-gray-900 shrink-0"
                                style={{ background: getAvatarGradient(lead.nom || lead.telephone) }}
                              >
                                {getInitials(lead.nom, lead.telephone)}
                              </span>
                              <div className="min-w-0">
                                <div className="font-medium text-gray-900 leading-tight">{lead.nom || 'Nom à compléter'}</div>
                                {lead.produit && (
                                  <div className="text-[11px] text-gray-400 leading-tight truncate max-w-[115px]">{lead.produit}</div>
                                )}
                              </div>
                            </div>
                          </td>
                        )
                      }
                      if (col.key === 'stage') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 text-[12px]">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: stage.color }}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-gray-800">{stage.label}</span>
                              {isStale && (
                                <span className="text-[10.5px] font-medium text-amber-700 bg-amber-50 border border-amber-200/70 rounded px-1 py-0.5 leading-none">
                                  {idleDays}j
                                </span>
                              )}
                            </div>
                          </td>
                        )
                      }
                      if (col.key === 'value') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap font-mono-num font-medium text-gray-900">
                            {formatCfa(lead.montant_potentiel)}
                          </td>
                        )
                      }
                      if (col.key === 'probability') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 font-mono-num text-[11.5px] text-gray-700">
                              <span className="w-8 h-1.5 rounded-full bg-gray-200/70 overflow-hidden inline-block">
                                <span
                                  className="block h-full rounded-full bg-[#2563EB]"
                                  style={{ width: `${probability}%` }}
                                />
                              </span>
                              <span>{probability}%</span>
                            </div>
                          </td>
                        )
                      }
                      if (col.key === 'expectedClose') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap text-gray-600">
                            {formatShortDate(lead.date_cloture_prevue)}
                          </td>
                        )
                      }
                      if (col.key === 'contact') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-gray-900 leading-tight">{lead.telephone || lead.email || '—'}</div>
                                {lead.pays && <div className="text-[11px] text-gray-400 leading-tight">{lead.pays}</div>}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setWhatsappLead(lead)
                                }}
                                aria-label={`Relance WhatsApp pour ${lead.nom || lead.telephone}`}
                                title="Relance WhatsApp en un clic"
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-700 shrink-0 accordee-transition"
                              >
                                <WhatsappIcon className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )
                      }
                      if (col.key === 'nextStep') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 max-w-[115px] truncate text-gray-600">
                            {lead.prochaine_action || 'À planifier'}
                          </td>
                        )
                      }
                      if (col.key === 'source') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap text-gray-700">
                            {source.short}
                          </td>
                        )
                      }
                      if (col.key === 'owner') {
                        return (
                          <td key={col.key} className="px-1.5 py-2.5 whitespace-nowrap text-gray-700">
                            {lead.responsable || 'À attribuer'}
                          </td>
                        )
                      }
                      return (
                        <td
                          key={col.key}
                          className={`px-1.5 py-2.5 whitespace-nowrap ${isStale ? 'text-amber-700 font-medium' : 'text-gray-500'}`}
                        >
                          {formatRelativeActivity(lead.dernier_contact || lead.date_creation)}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
              {visibleLeads.length === 0 && (
                <tr>
                  <td colSpan={columns.length + 2} className="py-12 text-center text-[13px] text-gray-500">
                    <p>{tab === 'relances' ? 'Aucune relance en retard.' : 'Aucun prospect pour ces filtres.'}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLead(null)
                        setEditorOpen(true)
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                      <span>Ajouter un prospect</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Accordee-style Bottom Totals Bar */}
          <div className="border-t border-white/75 bg-white/30 backdrop-blur-md px-5 py-2.5 flex flex-wrap items-center justify-between gap-4 text-[12px] text-slate-700">
            <span className="font-mono-num">
              Total affiché : <strong className="text-slate-900">{tableTotals.count} prospects</strong>
            </span>
            <div className="flex flex-wrap items-center gap-5 font-mono-num">
              <span>
                Somme : <strong className="text-gray-900">{formatCfa(tableTotals.montantTotal)}</strong>
              </span>
              <span>
                Moy. probabilité : <strong className="text-gray-900">{tableTotals.avgProbability}%</strong>
              </span>
              <span>
                Pondéré : <strong className="text-gray-900">{formatCfa(tableTotals.pondereTotal)}</strong>
              </span>
            </div>
          </div>
        </div>
      ) : layout === 'kanban' ? (
        <div className="flex-1 overflow-x-auto p-4 md:p-6 bg-white/20 accordee-scroll">
          <div className="flex items-start gap-3 min-w-max">
            {STAGES.map((stage) => {
              const stageLeads = visibleLeads.filter((l) => l.statut === stage.value)
              return (
                <section
                  key={stage.value}
                  className="w-[240px] rounded-2xl liquid-glass-card p-2.5 space-y-2"
                >
                  <header className="flex items-center justify-between px-1.5 py-1">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gray-800">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: stage.color }} />
                      {stage.label}
                    </span>
                    <span className="text-[11.5px] font-mono-num text-gray-400">{stageLeads.length}</span>
                  </header>
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="p-3 rounded-xl liquid-glass-pill hover:bg-white/95 space-y-2 accordee-transition"
                    >
                      <button
                        type="button"
                        onClick={() => setDrawerLead(lead)}
                        className="w-full text-left"
                      >
                        <div className="text-[13px] font-medium text-gray-900 truncate">
                          {lead.nom || 'Nom à compléter'}
                        </div>
                        <div className="text-[11.5px] text-gray-500 truncate mt-0.5">
                          {lead.produit || lead.telephone}
                        </div>
                      </button>
                      <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-gray-500">{getSourceMeta(lead.source).short}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setWhatsappLead(lead)}
                            aria-label={`Relance WhatsApp pour ${lead.nom || lead.telephone}`}
                            title="Relance WhatsApp"
                            className="p-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 accordee-transition"
                          >
                            <WhatsappIcon className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono-num font-semibold text-gray-900">
                            {formatCfa(lead.montant_potentiel)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                  {stageLeads.length === 0 && (
                    <div className="py-6 text-center text-[11.5px] text-gray-400">Aucun prospect</div>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1 p-4 md:p-6 space-y-4 bg-white/15">
          {forecastGroups.map(([period, periodLeads]) => {
            const weighted = periodLeads.reduce(
              (sum, l) => sum + Number(l.montant_potentiel || 0) * (Number(l.probabilite ?? STAGE_PROBABILITIES[l.statut] ?? 0) / 100),
              0
            )
            const title =
              period === 'sans-date'
                ? 'Date prévue à définir'
                : new Date(`${period}-01T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
            return (
              <section key={period} className="rounded-2xl liquid-glass-card overflow-hidden">
                <div className="px-4 py-3 border-b border-white/75 flex items-center justify-between">
                  <div>
                    <div className="text-[13.5px] font-semibold text-slate-900 capitalize">{title}</div>
                    <div className="text-[11.5px] text-slate-500">{periodLeads.length} commandes potentielles</div>
                  </div>
                  <div className="text-[13px] font-mono-num font-semibold text-slate-900">
                    {formatCfa(weighted)} pondéré
                  </div>
                </div>
                <div className="divide-y divide-white/60">
                  {periodLeads.map((lead) => {
                    const stage = getStageMeta(lead.statut)
                    const weightedVal =
                      Number(lead.montant_potentiel || 0) * (Number(lead.probabilite ?? stage.prob) / 100)
                    return (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => setDrawerLead(lead)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-white/45 text-left accordee-transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-7 h-7 rounded-md flex items-center justify-center text-[10.5px] font-semibold text-gray-900 shrink-0"
                            style={{ background: getAvatarGradient(lead.nom || lead.telephone) }}
                          >
                            {getInitials(lead.nom, lead.telephone)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-gray-900 truncate">
                              {lead.nom || 'Nom à compléter'}
                            </div>
                            <div className="text-[11.5px] text-gray-500 truncate">
                              {lead.produit || lead.telephone} · {stage.label}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-num text-[12.5px] font-medium text-gray-900 shrink-0">
                          {formatCfa(weightedVal)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
          {forecastGroups.length === 0 && (
            <div className="py-12 text-center text-[13px] text-gray-500">
              Aucun prospect ouvert à prévoir pour cette vue.
            </div>
          )}
        </div>
      )}

      {/* Floating Bulk Action Bar when rows are selected */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#111827] text-white shadow-2xl border border-gray-800">
          <span className="text-[12.5px] font-mono-num font-medium">
            {selectedIds.length} sélectionné{selectedIds.length > 1 ? 's' : ''}
          </span>
          <span className="h-4 w-px bg-gray-700" aria-hidden="true" />
          <select
            aria-label="Changer l'étape des prospects sélectionnés"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) handleBulkStage(e.target.value)
            }}
            className="h-7 px-2 rounded-md bg-gray-800 border border-gray-700 text-[12px] text-white outline-none"
          >
            <option value="" disabled>Changer l’étape…</option>
            {STAGES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => exportCsv(leads.filter((l) => selectedIds.includes(l.id)))}
            className="h-7 px-2.5 rounded-md bg-gray-800 hover:bg-gray-700 text-[12px] font-medium"
          >
            Exporter
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="text-[12px] text-gray-400 hover:text-white ml-1"
          >
            Désélectionner
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-lg bg-[#111827] text-white text-[12.5px] shadow-lg"
        >
          {notice}
        </div>
      )}

      <LeadDetailDrawer
        lead={drawerLead}
        onClose={() => setDrawerLead(null)}
        onEdit={(lead) => {
          setDrawerLead(null)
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
        onSaved={async (wasEdit) => {
          await loadData()
          showToast(wasEdit ? 'Prospect mis à jour.' : 'Prospect créé.')
        }}
      />

      <WhatsappFollowUpModal
        lead={whatsappLead}
        onClose={() => setWhatsappLead(null)}
        onMarkFollowedUp={async (target) => {
          await handleQuickUpdate(target.id, { touchContact: true })
          showToast(`Relance WhatsApp enregistrée pour ${target.nom || target.telephone}.`)
        }}
      />
    </CrmShell>
  )
}
