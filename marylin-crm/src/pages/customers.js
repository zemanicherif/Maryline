import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { SearchIcon } from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import {
  formatCfa,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
} from '../lib/crm-metrics'

export default function CustomersPage() {
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedLead, setSelectedLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)

  async function loadData() {
    try {
      const [leadsRes, statsRes] = await Promise.all([fetch('/api/leads'), fetch('/api/stats')])
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
      if (statsRes.ok) setStats(await statsRes.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const customers = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('fr')
    return leads
      .filter((l) => l.statut === 'gagne')
      .filter((l) => {
        if (!q) return true
        return [l.nom, l.telephone, l.email, l.produit, l.ville, l.pays]
          .some((val) => val && String(val).toLocaleLowerCase('fr').includes(q))
      })
  }, [leads, search])

  const totalRevenue = customers.reduce((sum, c) => sum + Number(c.montant_potentiel || 0), 0)
  const averageOrder = customers.length ? Math.round(totalRevenue / customers.length) : 0

  return (
    <CrmShell
      active="customers"
      breadcrumb="Clients"
      leadCount={stats?.total ?? leads.length}
      overdueCount={stats?.alerte ?? 0}
      workspaceCounts={stats?.workspaceCounts}
      leads={leads}
      onNewLead={() => {
        setEditingLead(null)
        setEditorOpen(true)
      }}
      onSelectLead={(lead) => setSelectedLead(lead)}
    >
      {/* Summary Strip matching Accordee Customers */}
      <section aria-label="Résumé clients" className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/75 bg-white/20 backdrop-blur-lg">
        <div className="px-5 py-3.5 border-b lg:border-b-0 border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Clients gagnés</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">{customers.length}</div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">Commandes finalisées</div>
        </div>
        <div className="px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Chiffre d’affaires</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">{formatCfa(totalRevenue)}</div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">Total encaissé</div>
        </div>
        <div className="px-5 py-3.5 border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Panier moyen</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">{formatCfa(averageOrder)}</div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">Par cliente</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[11.5px] font-medium text-slate-600">Taux de signature</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">
            {Math.round(stats?.taux_conversion ?? 0)}%
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">Sur 90 jours</div>
        </div>
      </section>

      <div className="px-4 md:px-6 py-2.5 liquid-glass-bar flex items-center justify-between gap-3">
        <label className="flex-1 max-w-md flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input focus-within:border-white">
          <SearchIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un client, une ville, un article…"
            className="w-full text-[12.5px] text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
          />
        </label>
        <span className="text-[12px] font-mono-num text-gray-500">{customers.length} clients</span>
      </div>

      <div className="flex-1 overflow-x-auto accordee-scroll">
        {loading ? (
          <div className="p-10 text-center text-[13px] text-gray-400">Chargement des clients…</div>
        ) : (
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/75 bg-white/35 text-[11.5px] font-medium text-slate-600">
                <th className="w-12 pl-5 pr-2 py-2.5 font-mono-num">#</th>
                <th className="px-3 py-2.5">Client</th>
                <th className="px-3 py-2.5">Localisation</th>
                <th className="px-3 py-2.5">Article</th>
                <th className="px-3 py-2.5">Canal</th>
                <th className="px-3 py-2.5">Montant</th>
                <th className="px-3 py-2.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/60 text-[13px]">
              {customers.map((c, idx) => (
                <tr
                  key={c.id}
                  onClick={() => setSelectedLead(c)}
                  className="hover:bg-white/40 cursor-pointer accordee-transition"
                >
                  <td className="pl-5 pr-2 py-2.5 font-mono-num text-[12px] text-gray-400">{idx + 1}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold text-gray-900 shrink-0"
                        style={{ background: getAvatarGradient(c.nom || c.telephone) }}
                      >
                        {getInitials(c.nom, c.telephone)}
                      </span>
                      <span className="font-medium text-gray-900">{c.nom || 'Client'}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap">
                    {[c.ville, c.pays].filter(Boolean).join(', ') || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">
                    {c.produit || '—'}{c.variante ? ` · ${c.variante}` : ''}
                  </td>
                  <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap">
                    {getSourceMeta(c.source).short}
                  </td>
                  <td className="px-3 py-2.5 font-mono-num font-medium text-gray-900 whitespace-nowrap">
                    {formatCfa(c.montant_potentiel)}
                  </td>
                  <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">
                    {formatShortDate(c.date_cloture || c.date_maj)}
                  </td>
                </tr>
              ))}
              {customers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[13px] text-gray-500">
                    Aucun client gagné trouvé pour cette recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      <LeadDetailDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onEdit={(lead) => {
          setSelectedLead(null)
          setEditingLead(lead)
          setEditorOpen(true)
        }}
        onQuickUpdate={async (id, updates) => {
          await fetch(`/api/leads/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates),
          })
          await loadData()
          setSelectedLead(null)
        }}
        onDelete={async (lead) => {
          if (lead.demo) return
          await fetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
          setSelectedLead(null)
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
    </CrmShell>
  )
}
