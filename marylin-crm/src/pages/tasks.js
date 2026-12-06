import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { CheckIcon, ClockIcon, WhatsappIcon } from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import WhatsappFollowUpModal from '../components/WhatsappFollowUpModal'
import {
  formatCfa,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  groupTasksByUrgency,
} from '../lib/crm-metrics'
import { authFetch } from '../lib/client-auth'
import { useTeamSession } from '../lib/team-session-context'

export default function TasksPage() {
  const teamSession = useTeamSession()
  const canReadReminders = Boolean(teamSession?.authenticated && teamSession?.activeMemberId)

  const [leads, setLeads] = useState([])
  const [whatsappReminders, setWhatsappReminders] = useState([])
  const [whatsappRemindersAvailable, setWhatsappRemindersAvailable] = useState(false)
  const [remindersError, setRemindersError] = useState('')
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(Date.now())
  const [tab, setTab] = useState('all')
  const [scope, setScope] = useState('everyone')
  const [selectedLead, setSelectedLead] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingLead, setEditingLead] = useState(null)
  const [whatsappLead, setWhatsappLead] = useState(null)
  const [notice, setNotice] = useState('')

  async function loadData(includeReminders = canReadReminders) {
    try {
      const requests = [fetch('/api/leads'), fetch('/api/stats')]
      if (includeReminders) {
        requests.push(authFetch('/api/whatsapp/reminders'))
      }
      const [leadsRes, statsRes, remindersRes] = await Promise.all(requests)
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
      if (statsRes.ok) setStats(await statsRes.json())
      if (!remindersRes) {
        setWhatsappReminders([])
        setWhatsappRemindersAvailable(false)
        setRemindersError('')
      } else if (remindersRes.ok) {
        const remindersData = await remindersRes.json()
        setWhatsappReminders(remindersData.reminders || [])
        setWhatsappRemindersAvailable(Boolean(remindersData.available))
        setRemindersError('')
      } else if (remindersRes.status !== 401) {
        setWhatsappRemindersAvailable(false)
        setRemindersError('Les rappels WhatsApp ne sont pas disponibles. Vérifie la configuration WhatsApp.')
      } else {
        setWhatsappReminders([])
        setWhatsappRemindersAvailable(false)
        setRemindersError('')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData(canReadReminders)
  }, [canReadReminders])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const scopedLeads = useMemo(() => {
    if (scope === 'mine') {
      return leads.filter((l) => ['MARYLINE', 'Moi', 'Fatou'].includes(l.responsable))
    }
    return leads
  }, [leads, scope])

  const grouped = useMemo(() => groupTasksByUrgency(scopedLeads), [scopedLeads])

  async function markContacted(lead) {
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ touchContact: true }),
    })
    if (res.ok) {
      await loadData()
      setNotice(`Relance enregistrée pour ${lead.nom || lead.telephone}.`)
      window.setTimeout(() => setNotice(''), 3000)
    }
  }

  async function completeWhatsAppReminder(reminder) {
    const response = await authFetch('/api/whatsapp/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: reminder.id, status: 'done' }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      setRemindersError(data.error || 'Impossible de terminer ce rappel.')
      return
    }
    await loadData(canReadReminders)
  }

  const pendingWhatsAppReminders = whatsappReminders.filter((reminder) => reminder.status === 'pending')

  const sections = [
    { key: 'overdue', title: 'En retard', items: grouped.overdue, tone: 'text-red-600', pill: 'Urgent' },
    { key: 'today', title: "Aujourd'hui", items: grouped.today, tone: 'text-amber-700', pill: 'À faire' },
    { key: 'upcoming', title: 'À venir', items: grouped.upcoming, tone: 'text-gray-700', pill: 'Planifié' },
  ].filter((sec) => {
    if (tab === 'all') return sec.items.length > 0
    return tab === sec.key
  })

  const openTotal = grouped.overdue.length + grouped.today.length + grouped.upcoming.length

  return (
    <CrmShell
      active="tasks"
      breadcrumb="Relances & tâches"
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
      {/* Accordee Tasks Header Bar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filtrer les relances">
          {[
            { key: 'all', label: 'Ouvertes', count: openTotal },
            { key: 'overdue', label: 'En retard', count: grouped.overdue.length },
            { key: 'today', label: "Aujourd'hui", count: grouped.today.length },
            { key: 'upcoming', label: 'À venir', count: grouped.upcoming.length },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                tab === item.key ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950 hover:bg-white/45'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono-num text-[11.5px] text-slate-500">{item.count}</span>
            </button>
          ))}
        </div>

        <div className="inline-flex p-0.5 rounded-xl liquid-glass-pill" role="group" aria-label="Équipe">
          <button
            type="button"
            onClick={() => setScope('everyone')}
            className={`px-2.5 py-1 rounded-lg text-[12px] font-medium accordee-transition ${
              scope === 'everyone' ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Toute l’équipe
          </button>
          <button
            type="button"
            onClick={() => setScope('mine')}
            className={`px-2.5 py-1 rounded-lg text-[12px] font-medium accordee-transition ${
              scope === 'mine' ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Mes relances
          </button>
        </div>
      </div>

      <div className="p-4 md:p-6 space-y-6">
        {whatsappRemindersAvailable && (pendingWhatsAppReminders.length > 0 || remindersError) && (
          <section className="p-4 md:p-5 rounded-2xl liquid-glass-card space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[14px] font-semibold text-slate-900">Rappels WhatsApp pour l’équipe</h2>
                <p className="text-[11.5px] text-slate-500 mt-1">
                  Ce sont des rappels internes du CRM, pas des messages envoyés aux clients.
                </p>
              </div>
              <span className="text-[11px] px-2 py-1 rounded-lg bg-white/70 text-slate-600">
                {pendingWhatsAppReminders.length} à faire
              </span>
            </div>
            {remindersError && (
              <p role="status" className="text-[12px] text-amber-800">{remindersError}</p>
            )}
            {pendingWhatsAppReminders.map((reminder) => {
              const isDue = new Date(reminder.remind_at).getTime() <= now
              return (
                <article key={reminder.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/[0.06] pt-3">
                  <div className="min-w-0">
                    <div className={`text-[12.5px] font-medium ${isDue ? 'text-amber-800' : 'text-slate-800'}`}>
                      {reminder.title}
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {reminder.customer_name} · {new Date(reminder.remind_at).toLocaleString('fr-FR')}
                      {isDue ? ' · À faire maintenant' : ' · À venir'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => completeWhatsAppReminder(reminder)}
                    className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-[11.5px] font-medium"
                  >
                    Marquer terminé
                  </button>
                </article>
              )
            })}
          </section>
        )}
        {loading ? (
          <div className="py-12 text-center text-[13px] text-slate-500">Chargement des relances…</div>
        ) : sections.length === 0 ? (
          <div className="py-12 text-center rounded-2xl liquid-glass-card text-[13px] text-slate-600">
            Aucune relance en attente dans cette catégorie.
          </div>
        ) : (
          sections.map((section) => (
            <section key={section.key} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className={`text-[13px] font-semibold ${section.tone}`}>{section.title}</h2>
                <span className="text-[12px] font-mono-num text-gray-400">{section.items.length}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {section.items.map((lead) => {
                  const source = getSourceMeta(lead.source)
                  return (
                    <article
                      key={lead.id}
                      className="p-4 rounded-2xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedLead(lead)}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-[13.5px] font-semibold text-gray-900 truncate">
                            {lead.prochaine_action || `Relancer ${lead.nom || lead.telephone}`}
                          </div>
                          <div className="text-[12px] text-gray-500 truncate mt-0.5">
                            {lead.nom || 'Prospect'} · {lead.produit || source.short} · {formatCfa(lead.montant_potentiel)}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => markContacted(lead)}
                          aria-label={`Marquer la relance de ${lead.nom || lead.telephone} comme faite`}
                          title="Marquer relancé"
                          className="w-7 h-7 rounded-lg liquid-glass-pill hover:border-emerald-500 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 flex items-center justify-center shrink-0 accordee-transition"
                        >
                          <CheckIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/75 text-[12px]">
                        <span className={`inline-flex items-center gap-1.5 ${section.tone}`}>
                          <ClockIcon className="w-3.5 h-3.5" />
                          <span>
                            {lead.urgency === 'overdue'
                              ? `Inactif ${lead.idleDays} j`
                              : formatShortDate(lead.prochaine_relance)}
                          </span>
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                            lead.urgency === 'overdue'
                              ? 'bg-red-50 text-red-700'
                              : lead.urgency === 'today'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {section.pill}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[12px] text-gray-600 min-w-0">
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[9.5px] font-semibold text-gray-900 shrink-0"
                            style={{ background: getAvatarGradient(lead.responsable || 'M') }}
                          >
                            {getInitials(lead.responsable || 'M')}
                          </span>
                          <span className="truncate">{lead.responsable || 'MARYLINE'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setWhatsappLead(lead)}
                          aria-label={`Relance WhatsApp pour ${lead.nom || lead.telephone}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-700 text-[11.5px] font-semibold shrink-0 accordee-transition"
                        >
                          <WhatsappIcon className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-lg bg-[#111827] text-white text-[12.5px] shadow-lg"
        >
          {notice}
        </div>
      )}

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

      <WhatsappFollowUpModal
        lead={whatsappLead}
        onClose={() => setWhatsappLead(null)}
        onMarkFollowedUp={markContacted}
      />
    </CrmShell>
  )
}
