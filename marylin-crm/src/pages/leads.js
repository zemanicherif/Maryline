import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import CrmShell from '../components/CrmShell'

const stages = [
  { value: 'nouveau', label: 'Nouveau', tone: 'blue' },
  { value: 'a_contacter', label: 'À contacter', tone: 'violet' },
  { value: 'discussion', label: 'Échange en cours', tone: 'amber' },
  { value: 'commande_a_confirmer', label: 'Commande à confirmer', tone: 'orange' },
  { value: 'commande_en_attente', label: 'Commande en attente', tone: 'pink' },
  { value: 'gagne', label: 'Gagné', tone: 'green' },
  { value: 'perdu', label: 'Perdu', tone: 'gray' }
]

const stageProbabilities = {
  nouveau: 10,
  a_contacter: 20,
  discussion: 40,
  commande_a_confirmer: 60,
  commande_en_attente: 80,
  gagne: 100,
  perdu: 0
}

const sources = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'facebook_ads', label: 'Publicité Facebook' },
  { value: 'instagram_reels', label: 'Reels Instagram' },
  { value: 'tiktok_reels', label: 'Reels TikTok' },
  { value: 'boutique', label: 'Boutique' }
]

const emptyLead = {
  nom: '',
  telephone: '',
  email: '',
  source: 'whatsapp',
  statut: 'nouveau',
  montant_potentiel: '',
  probabilite: 10,
  date_cloture_prevue: '',
  prochaine_action: '',
  produit: '',
  variante: '',
  ville: '',
  pays: '',
  responsable: 'Moi',
  prochaine_relance: '',
  notes: '',
  raison_perte: ''
}

function formatCfa(value) {
  return `${Number(value || 0).toLocaleString('fr-FR')} CFA`
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

function daysSince(value) {
  if (!value) return null
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) return null
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000))
}

const tableColumns = [
  { key: 'client', label: 'Client' },
  { key: 'stage', label: 'Étape' },
  { key: 'value', label: 'Montant' },
  { key: 'probability', label: 'Probabilité' },
  { key: 'expectedClose', label: 'Commande prévue' },
  { key: 'contact', label: 'Contact' },
  { key: 'nextStep', label: 'Prochaine action' },
  { key: 'source', label: 'Source' },
  { key: 'owner', label: 'Responsable' },
  { key: 'activity', label: 'Dernière activité' }
]

export default function LeadsPage() {
  const router = useRouter()
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [stageFilter, setStageFilter] = useState('all')
  const [tab, setTab] = useState('ouverts')
  const [layout, setLayout] = useState('table')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)
  const [form, setForm] = useState(emptyLead)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [showViewMenu, setShowViewMenu] = useState(false)
  const [visibleColumns, setVisibleColumns] = useState(tableColumns.map((column) => column.key))

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const [leadsResponse, statsResponse] = await Promise.all([
        fetch('/api/leads'),
        fetch('/api/stats')
      ])
      if (!leadsResponse.ok || !statsResponse.ok) throw new Error('Impossible de charger les prospects.')
      const leadsData = await leadsResponse.json()
      const statsData = await statsResponse.json()
      setLeads(leadsData.leads || [])
      setStats(statsData)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.view === 'relances') setTab('relances')
    else if (router.query.view === 'gagne') setTab('gagne')
    else if (router.query.view === 'tous') setTab('tous')
    else setTab('ouverts')
  }, [router.isReady, router.query.view])

  const tabs = [
    { key: 'ouverts', label: 'Ouverts', count: stats?.ouverts ?? 0 },
    { key: 'moi', label: 'Mes leads', count: leads.filter((lead) => ['MARYLINE', 'Moi'].includes(lead.responsable) && !['gagne', 'perdu'].includes(lead.statut)).length },
    { key: 'gagne', label: 'Gagnés', count: stats?.gagne ?? 0 },
    { key: 'perdu', label: 'Perdus', count: stats?.perdu ?? 0 },
    { key: 'tous', label: 'Tous', count: stats?.total ?? 0 }
  ]

  const visibleLeads = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr')
    return leads.filter((lead) => {
      if (tab === 'ouverts' && ['gagne', 'perdu'].includes(lead.statut)) return false
      if (tab === 'moi' && (!['MARYLINE', 'Moi'].includes(lead.responsable) || ['gagne', 'perdu'].includes(lead.statut))) return false
      if (tab === 'gagne' && lead.statut !== 'gagne') return false
      if (tab === 'perdu' && lead.statut !== 'perdu') return false
      if (tab === 'relances' && (['gagne', 'perdu'].includes(lead.statut) || (daysSince(lead.dernier_contact || lead.date_creation) ?? 0) < 7)) return false
      if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false
      if (stageFilter !== 'all' && lead.statut !== stageFilter) return false
      if (term && ![lead.nom, lead.telephone, lead.email, lead.produit, lead.pays].some((value) => value?.toLocaleLowerCase('fr').includes(term))) return false
      return true
    })
  }, [leads, search, sourceFilter, stageFilter, tab])

  function openCreate() {
    setEditingLead(null)
    setForm({ ...emptyLead })
    setError('')
    setDialogOpen(true)
  }

  function openEdit(lead) {
    setEditingLead(lead)
    setForm({
      ...emptyLead,
      ...lead,
      montant_potentiel: lead.montant_potentiel ?? '',
      probabilite: lead.probabilite ?? stageProbabilities[lead.statut] ?? 10,
      date_cloture_prevue: lead.date_cloture_prevue ? lead.date_cloture_prevue.slice(0, 10) : '',
      prochaine_relance: lead.prochaine_relance ? lead.prochaine_relance.slice(0, 10) : ''
    })
    setError('')
    setDialogOpen(true)
  }

  async function saveLead(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await fetch(editingLead ? `/api/leads/${editingLead.id}` : '/api/leads', {
        method: editingLead ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, montant_potentiel: Number(form.montant_potentiel) || 0 })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'La sauvegarde a échoué.')
      setDialogOpen(false)
      setNotice(editingLead ? 'Prospect mis à jour.' : 'Prospect ajouté.')
      await loadData()
      window.setTimeout(() => setNotice(''), 3500)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteLead(lead) {
    if (lead.demo) return
    if (!window.confirm(`Supprimer le prospect ${lead.nom || lead.telephone} ?`)) return
    try {
      const response = await fetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('La suppression a échoué.')
      setNotice('Prospect supprimé.')
      await loadData()
      window.setTimeout(() => setNotice(''), 3500)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  function exportLeads() {
    const csvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const headings = ['Client', 'Téléphone', 'E-mail', 'Étape', 'Montant CFA', 'Probabilité', 'Commande prévue', 'Article', 'Variante', 'Prochaine action', 'Source', 'Responsable', 'Dernière activité']
    const rows = visibleLeads.map((lead) => [
      lead.nom, lead.telephone, lead.email, stages.find((stage) => stage.value === lead.statut)?.label,
      lead.montant_potentiel, lead.probabilite, lead.date_cloture_prevue, lead.produit,
      lead.variante, lead.prochaine_action, sources.find((source) => source.value === lead.source)?.label,
      lead.responsable, lead.dernier_contact
    ])
    const csv = `\uFEFF${[headings, ...rows].map((row) => row.map(csvValue).join(';')).join('\r\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'prospects-maryline.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function toggleSelection(id) {
    setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])
  }

  function toggleAllVisible() {
    const ids = visibleLeads.map((lead) => lead.id)
    setSelectedIds((current) => ids.every((id) => current.includes(id))
      ? current.filter((id) => !ids.includes(id))
      : [...new Set([...current, ...ids])])
  }

  const allVisibleSelected = visibleLeads.length > 0 && visibleLeads.every((lead) => selectedIds.includes(lead.id))
  const weightedTotal = stats?.pondere ?? leads
    .filter((lead) => !['gagne', 'perdu'].includes(lead.statut))
    .reduce((total, lead) => total + Number(lead.montant_potentiel || 0) * (Number(lead.probabilite ?? stageProbabilities[lead.statut]) / 100), 0)
  const forecastGroups = useMemo(() => {
    const groups = new Map()
    visibleLeads
      .filter((lead) => !['gagne', 'perdu'].includes(lead.statut))
      .forEach((lead) => {
        const key = lead.date_cloture_prevue
          ? lead.date_cloture_prevue.slice(0, 7)
          : 'sans-date'
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(lead)
      })
    return [...groups.entries()].sort(([first], [second]) => first.localeCompare(second))
  }, [visibleLeads])
  const columns = tableColumns.filter((column) => visibleColumns.includes(column.key))

  return (
    <CrmShell
      active={tab === 'relances' ? 'relances' : tab === 'gagne' && router.query.view === 'gagne' ? 'customers' : 'leads'}
      leadCount={stats?.total ?? 0}
    >
      <div className="crm-page">
        <div className="crm-page-heading">
          <div>
            <div className="crm-eyebrow">SUIVI COMMERCIAL</div>
            <h1>Prospects</h1>
          </div>
        </div>

        <section className="crm-panel crm-leads-panel crm-view-panel">
          <div className="crm-tabs-row">
            <div className="crm-tabs" role="tablist" aria-label="Filtrer les prospects">
              {tabs.map((item) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  key={item.key}
                  className={`crm-tab${tab === item.key ? ' is-selected' : ''}`}
                  onClick={() => setTab(item.key)}
                >
                  {item.label}<span className="crm-tab-count">{item.count}</span>
                </button>
              ))}
            </div>
            <div className="crm-view-actions">
              <div className="crm-layout-switch" role="group" aria-label="Disposition">
                <button type="button" className={layout === 'table' ? 'is-selected' : ''} onClick={() => setLayout('table')} aria-label="Vue tableau" title="Tableau">▤</button>
                <button type="button" className={layout === 'kanban' ? 'is-selected' : ''} onClick={() => setLayout('kanban')} aria-label="Vue pipeline" title="Kanban">▦</button>
                <button type="button" className={layout === 'forecast' ? 'is-selected' : ''} onClick={() => setLayout('forecast')} aria-label="Vue prévisionnelle" title="Prévision">↗</button>
              </div>
              <div className="crm-view-menu-wrap">
                <button type="button" className="crm-toolbar-button" aria-expanded={showViewMenu} onClick={() => setShowViewMenu((open) => !open)}>Modifier la vue</button>
                {showViewMenu && (
                  <div className="crm-view-menu">
                    <strong>Colonnes visibles</strong>
                    {tableColumns.map((column) => (
                      <label key={column.key}>
                        <input
                          type="checkbox"
                          checked={visibleColumns.includes(column.key)}
                          onChange={() => setVisibleColumns((current) => current.includes(column.key)
                            ? current.filter((key) => key !== column.key)
                            : [...current, column.key])}
                        />
                        {column.label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" className="crm-toolbar-button" onClick={exportLeads}>Exporter</button>
              <button type="button" className="crm-primary-button crm-new-lead-button" onClick={openCreate}><span>＋</span> Nouveau prospect</button>
            </div>
          </div>
        </section>

        <section className="crm-metrics crm-metrics-four" aria-label="Résumé du pipeline">
          <article className="crm-metric-card">
            <div className="crm-metric-top"><span>Pipeline ouvert</span></div>
            <strong className="crm-metric-value">{formatCfa(stats?.pipeline)}</strong>
            <span className="crm-metric-detail">{stats?.ouverts ?? 0} prospects ouverts</span>
          </article>
          <article className="crm-metric-card">
            <div className="crm-metric-top"><span>Pondéré</span></div>
            <strong className="crm-metric-value">{formatCfa(weightedTotal)}</strong>
            <span className="crm-metric-detail">Montant × probabilité</span>
          </article>
          <article className="crm-metric-card">
            <div className="crm-metric-top"><span>Taux de signature</span></div>
            <strong className="crm-metric-value">{Math.round(stats?.taux_conversion ?? 0)} %</strong>
            <span className="crm-metric-detail">{stats?.gagnes_90_jours ?? 0} sur {stats?.fermes_90_jours ?? 0} clos sur 90 jours</span>
          </article>
          <article className="crm-metric-card">
            <div className="crm-metric-top"><span>Délai avant signature</span></div>
            <strong className="crm-metric-value">{stats?.jours_signature ?? 0} jours</strong>
            <span className="crm-metric-detail">Moyenne des commandes gagnées</span>
          </article>
        </section>

        <section className="crm-panel crm-leads-panel crm-table-panel">
          <div className="crm-toolbar">
            <label className="crm-search">
              <span aria-hidden="true">⌕</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un nom, téléphone, article…" />
            </label>
            <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} aria-label="Filtrer par source">
              <option value="all">Toutes les sources</option>
              {sources.map((source) => <option key={source.value} value={source.value}>{source.label}</option>)}
            </select>
            <select value={stageFilter} onChange={(event) => setStageFilter(event.target.value)} aria-label="Filtrer par étape">
              <option value="all">Toutes les étapes</option>
              {stages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
            </select>
            <span className="crm-result-count">{selectedIds.length ? `${selectedIds.length} sélectionné${selectedIds.length > 1 ? 's' : ''}` : `${visibleLeads.length} résultats`}</span>
          </div>

          {stats?.alerte > 0 && tab !== 'relances' && (
            <button type="button" className="crm-stale-banner" onClick={() => setTab('relances')}>
              <span className="crm-stale-mark">!</span>
              <span><strong>{stats.alerte} prospect{stats.alerte > 1 ? 's' : ''} sans nouvelles depuis 7 jours ou plus</strong><small>Ouvrir les relances à faire</small></span>
              <span className="crm-banner-arrow">→</span>
            </button>
          )}

          {error && !dialogOpen && <div className="crm-inline-error" role="alert">{error}</div>}
          {notice && <div className="crm-toast" role="status">{notice}</div>}
          {loading ? (
            <div className="crm-empty-state">Chargement des prospects…</div>
          ) : layout === 'table' ? <div className="crm-table-scroll">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th className="crm-select-column"><input type="checkbox" aria-label="Sélectionner tous les prospects visibles" checked={allVisibleSelected} onChange={toggleAllVisible} /></th>
                    <th className="crm-row-number-column">N°</th>
                    {columns.map((column) => <th key={column.key}>{column.label}</th>)}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleLeads.map((lead) => {
                    const stage = stages.find((item) => item.value === lead.statut) || stages[0]
                    const idleDays = daysSince(lead.dernier_contact || lead.date_creation)
                    const probability = Number(lead.probabilite ?? stageProbabilities[lead.statut] ?? 0)
                    return (
                      <tr key={lead.id} onDoubleClick={() => openEdit(lead)}>
                        <td className="crm-select-column"><input type="checkbox" aria-label={`Sélectionner ${lead.nom || 'ce prospect'}`} checked={selectedIds.includes(lead.id)} onChange={() => toggleSelection(lead.id)} /></td>
                        <td className="crm-row-number-column">{String(visibleLeads.indexOf(lead) + 1).padStart(2, '0')}</td>
                        {columns.map((column) => {
                          if (column.key === 'client') return <td key={column.key}><button type="button" className="crm-person-cell" onClick={() => openEdit(lead)}><span className="crm-person-avatar">{(lead.nom || lead.telephone || '?').slice(0, 1).toUpperCase()}</span><span><strong>{lead.nom || 'Nom à compléter'}</strong>{lead.demo ? <em>Exemple fictif</em> : null}</span></button></td>
                          if (column.key === 'stage') return <td key={column.key}><span className={`crm-stage-badge tone-${stage.tone}`}><i />{stage.label}</span></td>
                          if (column.key === 'value') return <td key={column.key} className="crm-amount">{formatCfa(lead.montant_potentiel)}</td>
                          if (column.key === 'probability') return <td key={column.key}><span className="crm-probability"><span><i style={{ width: `${probability}%` }} /></span>{probability} %</span></td>
                          if (column.key === 'expectedClose') return <td key={column.key} className="crm-table-main">{formatDate(lead.date_cloture_prevue)}</td>
                          if (column.key === 'contact') return <td key={column.key}><span className="crm-table-main">{lead.nom || '—'}</span><small className="crm-table-sub">{lead.telephone || lead.email || 'Contact à compléter'}{lead.pays ? ` · ${lead.pays}` : ''}</small></td>
                          if (column.key === 'nextStep') return <td key={column.key}><span className="crm-table-main">{lead.prochaine_action || lead.produit || (lead.prochaine_relance ? `Relancer le ${formatDate(lead.prochaine_relance)}` : 'À planifier')}</span><small className="crm-table-sub">{lead.produit && lead.prochaine_action ? lead.produit : lead.variante || ''}</small></td>
                          if (column.key === 'source') return <td key={column.key}><span className={`crm-source source-${lead.source}`}>{sources.find((item) => item.value === lead.source)?.label || lead.source}</span></td>
                          if (column.key === 'owner') return <td key={column.key}><span className="crm-owner"><span className="crm-owner-dot">{(lead.responsable || '?').slice(0, 1)}</span>{lead.responsable || 'À attribuer'}</span></td>
                          return <td key={column.key}><span className={idleDays >= 7 && !['gagne', 'perdu'].includes(lead.statut) ? 'crm-last-activity is-stale' : 'crm-last-activity'}>{idleDays >= 7 && !['gagne', 'perdu'].includes(lead.statut) ? `Sans nouvelles depuis ${idleDays} j` : formatDate(lead.dernier_contact || lead.date_creation)}</span></td>
                        })}
                        <td><div className="crm-row-actions"><button type="button" onClick={() => openEdit(lead)} aria-label="Modifier le prospect">···</button>{!lead.demo && <button type="button" onClick={() => deleteLead(lead)} aria-label="Supprimer le prospect">×</button>}</div></td>
                      </tr>
                    )
                  })}
                  {visibleLeads.length === 0 && <tr><td colSpan={columns.length + 3}><div className="crm-empty-state">{tab === 'relances' ? 'Aucune relance en retard. Bonne nouvelle !' : 'Aucun prospect pour ces filtres.'}</div></td></tr>}
                </tbody>
              </table>
            </div> : layout === 'kanban' ? <div className="crm-kanban-scroll">
              <div className="crm-kanban">
                {stages.map((stage) => {
                  const stageLeads = visibleLeads.filter((lead) => lead.statut === stage.value)
                  return (
                    <section className="crm-kanban-column" key={stage.value}>
                      <header><span className={`crm-stage-badge tone-${stage.tone}`}><i />{stage.label}</span><span className="crm-kanban-count">{stageLeads.length}</span></header>
                      {stageLeads.map((lead) => (
                        <button type="button" className="crm-kanban-card" key={lead.id} onClick={() => openEdit(lead)}>
                          <span className="crm-kanban-card-top"><strong>{lead.nom || 'Nom à compléter'}</strong>{lead.demo && <em>Exemple</em>}</span>
                          <small>{lead.produit || lead.telephone || 'Demande à compléter'}</small>
                          <span className="crm-kanban-card-bottom"><span>{sources.find((item) => item.value === lead.source)?.label || lead.source}</span><strong>{formatCfa(lead.montant_potentiel)}</strong></span>
                        </button>
                      ))}
                    </section>
                  )
                })}
              </div>
            </div> : <div className="crm-forecast">
              {forecastGroups.map(([period, periodLeads]) => {
                const weighted = periodLeads.reduce((total, lead) => total + Number(lead.montant_potentiel || 0) * Number(lead.probabilite ?? stageProbabilities[lead.statut] ?? 0) / 100, 0)
                const title = period === 'sans-date'
                  ? 'Date prévue à définir'
                  : new Date(`${period}-01T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
                return (
                  <section key={period} className="crm-forecast-group">
                    <div className="crm-forecast-heading"><div><strong>{title}</strong><span>{periodLeads.length} commande{periodLeads.length === 1 ? '' : 's'} potentielles</span></div><strong>{formatCfa(weighted)} pondéré</strong></div>
                    {periodLeads.map((lead) => (
                      <button type="button" className="crm-forecast-row" key={lead.id} onClick={() => openEdit(lead)}>
                        <span className="crm-person-avatar">{(lead.nom || lead.telephone || '?').slice(0, 1).toUpperCase()}</span>
                        <span className="crm-recent-name"><strong>{lead.nom || 'Nom à compléter'}</strong><small>{lead.produit || lead.telephone || 'Demande à compléter'}</small></span>
                        <span className={`crm-stage-badge tone-${stages.find((stage) => stage.value === lead.statut)?.tone || 'blue'}`}><i />{stages.find((stage) => stage.value === lead.statut)?.label}</span>
                        <strong>{formatCfa(lead.montant_potentiel * (lead.probabilite ?? stageProbabilities[lead.statut] ?? 0) / 100)}</strong>
                      </button>
                    ))}
                  </section>
                )
              })}
              {forecastGroups.length === 0 && <div className="crm-empty-state">Aucun prospect à prévoir pour cette vue.</div>}
            </div>}
        </section>
        <p className="crm-demo-note">Les exemples sont fictifs et modifiables. Les données de démonstration sont identifiées et ne peuvent pas être supprimées.</p>
      </div>

      {dialogOpen && (
        <div className="crm-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialogOpen(false) }}>
          <form className="crm-modal" onSubmit={saveLead}>
            <div className="crm-modal-heading"><div><div className="crm-eyebrow">{editingLead ? 'FICHE PROSPECT' : 'NOUVELLE DEMANDE'}</div><h2>{editingLead ? 'Modifier le prospect' : 'Ajouter un prospect'}</h2></div><button type="button" className="crm-modal-close" onClick={() => setDialogOpen(false)} aria-label="Fermer">×</button></div>
            {error && <div className="crm-inline-error" role="alert">{error}</div>}
            <div className="crm-form-grid">
              <label>Nom du client<input value={form.nom} onChange={(event) => setForm({ ...form, nom: event.target.value })} placeholder="Facultatif si inconnu" /></label>
              <label>Téléphone / WhatsApp<input value={form.telephone} onChange={(event) => setForm({ ...form, telephone: event.target.value })} placeholder="+221…" /></label>
              <label>E-mail<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="facultatif" /></label>
              <label>Source<select value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })}>{sources.map((source) => <option key={source.value} value={source.value}>{source.label}</option>)}</select></label>
              <label>Étape de vente<select value={form.statut} onChange={(event) => setForm({ ...form, statut: event.target.value, probabilite: stageProbabilities[event.target.value] })}>{stages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}</select></label>
              <label>Montant estimé (CFA)<input type="number" min="0" step="1" value={form.montant_potentiel} onChange={(event) => setForm({ ...form, montant_potentiel: event.target.value })} placeholder="0" /></label>
              <label>Probabilité (%)<input type="number" min="0" max="100" step="5" value={form.probabilite} onChange={(event) => setForm({ ...form, probabilite: Number(event.target.value) })} /></label>
              <label>Date prévue de commande<input type="date" value={form.date_cloture_prevue || ''} onChange={(event) => setForm({ ...form, date_cloture_prevue: event.target.value })} /></label>
              <label>Article / catégorie<input value={form.produit} onChange={(event) => setForm({ ...form, produit: event.target.value })} placeholder="Ex. robe, sac…" /></label>
              <label>Taille / couleur<input value={form.variante} onChange={(event) => setForm({ ...form, variante: event.target.value })} placeholder="Si connu" /></label>
              <label>Prochaine action<input value={form.prochaine_action} onChange={(event) => setForm({ ...form, prochaine_action: event.target.value })} placeholder="Ex. confirmer la taille" /></label>
              <label>Pays<input value={form.pays} onChange={(event) => setForm({ ...form, pays: event.target.value })} placeholder="Pays de livraison" /></label>
              <label>Ville<input value={form.ville} onChange={(event) => setForm({ ...form, ville: event.target.value })} placeholder="Facultatif" /></label>
              <label>Responsable<input value={form.responsable} onChange={(event) => setForm({ ...form, responsable: event.target.value })} placeholder="Nom de la personne" /></label>
              <label>Prochaine relance<input type="date" value={form.prochaine_relance || ''} onChange={(event) => setForm({ ...form, prochaine_relance: event.target.value })} /></label>
              {form.statut === 'perdu' && <label>Motif de perte<input value={form.raison_perte} onChange={(event) => setForm({ ...form, raison_perte: event.target.value })} placeholder="Ex. taille indisponible" /></label>}
              <label className="crm-form-wide">Notes<textarea rows="3" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Préférences, demande ou prochaine étape…" /></label>
            </div>
            {!form.telephone.trim() && !form.email.trim() && <p className="crm-form-hint">Un numéro de téléphone ou une adresse e-mail est nécessaire pour enregistrer le prospect.</p>}
            <div className="crm-modal-actions"><button type="button" className="crm-secondary-button" onClick={() => setDialogOpen(false)}>Annuler</button><button type="submit" className="crm-primary-button" disabled={saving || (!form.telephone.trim() && !form.email.trim())}>{saving ? 'Enregistrement…' : editingLead ? 'Enregistrer' : 'Créer le prospect'}</button></div>
          </form>
        </div>
      )}
    </CrmShell>
  )
}
