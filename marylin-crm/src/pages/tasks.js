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
  groupCrmTasksByUrgency,
  groupTasksByUrgency,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

function getDefaultTaskDateTime() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  date.setHours(9, 0, 0, 0)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function formatLocalDateTimeInput(milliseconds) {
  const date = new Date(milliseconds - new Date(milliseconds).getTimezoneOffset() * 60000)
  return date.toISOString().slice(0, 16)
}

export default function TasksPage() {
  const teamSession = useTeamSession()
  const [leads, setLeads] = useState([])
  const [crmTasks, setCrmTasks] = useState([])
  const [tasksError, setTasksError] = useState('')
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
  const [createTaskOpen, setCreateTaskOpen] = useState(false)
  const [savingTask, setSavingTask] = useState(false)
  const [taskFormError, setTaskFormError] = useState('')
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    leadId: '',
    dueAt: '',
    assignedTo: '',
    priority: 'normal',
  })

  async function loadData() {
    try {
      const [leadsRes, statsRes, remindersRes, tasksRes] = await Promise.all([
        fetch('/api/leads'),
        fetch('/api/stats'),
        fetch('/api/whatsapp/reminders'),
        fetch('/api/tasks'),
      ])
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
      if (statsRes.ok) setStats(await statsRes.json())
      if (tasksRes.ok) {
        const tasksData = await tasksRes.json()
        setCrmTasks(tasksData.tasks || [])
        setTasksError('')
      } else {
        setTasksError('Les tâches ne sont pas disponibles. Actualise la page ou réessaie plus tard.')
      }
      if (remindersRes.ok) {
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
    } catch (loadError) {
      console.error('CRM tasks page load error:', loadError)
      setTasksError('Impossible de charger les relances et les tâches. Réessaie.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const scopedLeads = useMemo(() => {
    if (scope === 'mine') {
      return leads.filter((lead) => ['MARYLINE', 'Moi', 'Fatou'].includes(lead.responsable))
    }
    return leads
  }, [leads, scope])

  const grouped = useMemo(() => groupTasksByUrgency(scopedLeads), [scopedLeads])
  const scopedCrmTasks = useMemo(() => {
    if (scope !== 'mine') return crmTasks
    const activeMemberNames = [
      teamSession?.activeMember?.firstName,
      teamSession?.activeMember?.shortName,
    ].filter(Boolean).map((name) => String(name).toLocaleLowerCase('fr'))
    if (!activeMemberNames.length) return crmTasks.filter((task) => ['MARYLINE', 'Moi', 'Fatou'].includes(task.assigned_to))
    return crmTasks.filter((task) => activeMemberNames.includes(String(task.assigned_to || '').toLocaleLowerCase('fr')))
  }, [crmTasks, scope, teamSession?.activeMember])
  const groupedCrmTasks = useMemo(() => groupCrmTasksByUrgency(scopedCrmTasks, now), [scopedCrmTasks, now])
  const assigneeOptions = useMemo(() => [...new Set([
    ...(teamSession?.members || []).flatMap((member) => [member.firstName, member.shortName]),
    ...leads.map((lead) => lead.responsable),
  ].filter(Boolean))], [teamSession?.members, leads])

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
    const response = await fetch('/api/whatsapp/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: reminder.id, status: 'done' }),
    })
    const data = await response.json()
    if (!response.ok) {
      setRemindersError(data.error || 'Impossible de terminer ce rappel.')
      return
    }
    await loadData()
  }

  function openNewTask() {
    const defaultAssignee = teamSession?.activeMember?.firstName
      || teamSession?.activeMember?.shortName
      || ''
    setTaskForm({
      title: '',
      description: '',
      leadId: '',
      dueAt: getDefaultTaskDateTime(),
      assignedTo: defaultAssignee,
      priority: 'normal',
    })
    setTasksError('')
    setTaskFormError('')
    setCreateTaskOpen(true)
  }

  async function saveTask(event) {
    event.preventDefault()
    setSavingTask(true)
    setTaskFormError('')
    try {
      const dueDate = new Date(taskForm.dueAt)
      if (!taskForm.title.trim()) throw new Error('Ajoute un titre pour la tâche.')
      if (!taskForm.dueAt || Number.isNaN(dueDate.getTime())) throw new Error('Choisis une date et une heure valides.')
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...taskForm,
          dueAt: dueDate.toISOString(),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Impossible de créer la tâche.')
      setCreateTaskOpen(false)
      await loadData()
      setNotice('La tâche a bien été créée.')
      window.setTimeout(() => setNotice(''), 3000)
    } catch (taskError) {
      console.error('CRM task creation error:', taskError)
      setTaskFormError(taskError.message || 'Impossible de créer la tâche.')
    } finally {
      setSavingTask(false)
    }
  }

  async function updateTaskStatus(task, status) {
    setTasksError('')
    try {
      const response = await fetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: task.id, status }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Impossible de mettre à jour la tâche.')
      await loadData()
      setNotice(status === 'done' ? 'Tâche marquée comme terminée.' : 'Tâche annulée.')
      window.setTimeout(() => setNotice(''), 3000)
    } catch (taskError) {
      console.error('CRM task update error:', taskError)
      setTasksError(taskError.message || 'Impossible de mettre à jour la tâche.')
    }
  }

  const pendingWhatsAppReminders = whatsappReminders.filter((reminder) => reminder.status === 'pending')

  const sections = [
    { key: 'overdue', title: 'En retard', items: grouped.overdue, taskItems: groupedCrmTasks.overdue, tone: 'text-red-600', pill: 'Urgent' },
    { key: 'today', title: "Aujourd'hui", items: grouped.today, taskItems: groupedCrmTasks.today, tone: 'text-amber-700', pill: 'À faire' },
    { key: 'upcoming', title: 'À venir', items: grouped.upcoming, taskItems: groupedCrmTasks.upcoming, tone: 'text-gray-700', pill: 'Planifié' },
  ].filter((sec) => {
    if (tab !== 'all' && tab !== sec.key) return false
    return sec.items.length > 0 || sec.taskItems.length > 0
  })

  const openTotal = grouped.overdue.length + grouped.today.length + grouped.upcoming.length
    + groupedCrmTasks.overdue.length + groupedCrmTasks.today.length + groupedCrmTasks.upcoming.length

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
            { key: 'overdue', label: 'En retard', count: grouped.overdue.length + groupedCrmTasks.overdue.length },
            { key: 'today', label: "Aujourd'hui", count: grouped.today.length + groupedCrmTasks.today.length },
            { key: 'upcoming', label: 'À venir', count: grouped.upcoming.length + groupedCrmTasks.upcoming.length },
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

        <div className="flex items-center gap-2">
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
          <button
            type="button"
            onClick={openNewTask}
            className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold whitespace-nowrap accordee-transition"
          >
            + Nouvelle relance / tâche
          </button>
        </div>
      </div>

      <div className="p-4 md:p-6 space-y-6">
        {tasksError && (
          <p role="alert" className="text-[12px] text-rose-700">{tasksError}</p>
        )}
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
                <span className="text-[12px] font-mono-num text-gray-400">
                  {section.items.length + section.taskItems.length}
                </span>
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
                {section.taskItems.map((task) => {
                  const linkedLead = leads.find((lead) => lead.id === task.lead_id)
                  const dueAt = new Date(task.due_at)
                  return (
                    <article
                      key={`crm-task-${task.id}`}
                      className="p-4 rounded-2xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold text-gray-900 break-words">{task.title}</div>
                          {task.description && (
                            <p className="text-[12px] text-gray-600 mt-1 whitespace-pre-wrap">{task.description}</p>
                          )}
                          {linkedLead && (
                            <button
                              type="button"
                              onClick={() => setSelectedLead(linkedLead)}
                              className="text-[12px] text-emerald-800 hover:underline mt-1"
                            >
                              Client / prospect : {linkedLead.nom || linkedLead.telephone}
                            </button>
                          )}
                        </div>
                        <span className={`text-[10.5px] font-medium px-2 py-0.5 rounded shrink-0 ${
                          task.priority === 'high'
                            ? 'bg-red-50 text-red-700'
                            : task.priority === 'low'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-50 text-amber-800'
                        }`}>
                          {task.priority === 'high' ? 'Urgente' : task.priority === 'low' ? 'Basse' : 'Normale'}
                        </span>
                      </div>
                      <div className={`inline-flex items-center gap-1.5 text-[12px] ${section.tone}`}>
                        <ClockIcon className="w-3.5 h-3.5" />
                        <span>{dueAt.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/75 pt-2">
                        <div className="flex items-center gap-2 text-[12px] text-gray-600 min-w-0">
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[9.5px] font-semibold text-gray-900 shrink-0"
                            style={{ background: getAvatarGradient(task.assigned_to || 'M') }}
                          >
                            {getInitials(task.assigned_to || 'Non attribuée')}
                          </span>
                          <span className="truncate">{task.assigned_to || 'Non attribuée'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {linkedLead?.telephone && (
                            <button
                              type="button"
                              onClick={() => setWhatsappLead(linkedLead)}
                              aria-label={`Relance WhatsApp pour ${linkedLead.nom || linkedLead.telephone}`}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-700 text-[11.5px] font-semibold accordee-transition"
                            >
                              <WhatsappIcon className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => updateTaskStatus(task, 'cancelled')}
                            className="h-8 px-2.5 rounded-lg liquid-glass-pill text-slate-600 text-[11.5px] font-medium hover:text-red-700"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTaskStatus(task, 'done')}
                            className="h-8 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11.5px] font-medium"
                          >
                            Terminer
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {createTaskOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-crm-task-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingTask) setCreateTaskOpen(false)
          }}
        >
          <form
            onSubmit={saveTask}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto liquid-glass-modal rounded-2xl accordee-scroll"
          >
            <div className="flex items-start justify-between px-5 py-4 border-b border-white/75">
              <div>
                <h2 id="new-crm-task-title" className="text-[16px] font-semibold text-slate-900">Nouvelle tâche / relance</h2>
                <p className="text-[12px] text-slate-500 mt-1">Elle apparaîtra dans le tableau des relances à l’échéance choisie. Aucun message WhatsApp ne sera envoyé automatiquement.</p>
              </div>
              <button
                type="button"
                onClick={() => setCreateTaskOpen(false)}
                disabled={savingTask}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 disabled:opacity-50"
              >
                ×
              </button>
            </div>
            <div className="p-5 space-y-4">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Titre de la tâche *</span>
                <input
                  autoFocus
                  required
                  maxLength={200}
                  value={taskForm.title}
                  onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
                  placeholder="Ex. Rappeler pour confirmer la taille"
                  className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Client ou prospect (facultatif)</span>
                <select
                  value={taskForm.leadId}
                  onChange={(event) => setTaskForm({ ...taskForm, leadId: event.target.value })}
                  className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  <option value="">Aucun client lié</option>
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.nom || lead.telephone || lead.email || `Prospect ${lead.id}`}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Date et heure *</span>
                  <input
                    type="datetime-local"
                    required
                    min={formatLocalDateTimeInput(now)}
                    value={taskForm.dueAt}
                    onChange={(event) => setTaskForm({ ...taskForm, dueAt: event.target.value })}
                    className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Priorité</span>
                  <select
                    value={taskForm.priority}
                    onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })}
                    className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  >
                    <option value="low">Basse</option>
                    <option value="normal">Normale</option>
                    <option value="high">Urgente</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Responsable</span>
                <select
                  value={taskForm.assignedTo}
                  onChange={(event) => setTaskForm({ ...taskForm, assignedTo: event.target.value })}
                  className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  <option value="">Non attribuée</option>
                  {assigneeOptions.map((assignee) => (
                    <option key={assignee} value={assignee}>{assignee}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Détails (facultatif)</span>
                <textarea
                  maxLength={2000}
                  rows={3}
                  value={taskForm.description}
                  onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })}
                  placeholder="Ajoute les informations utiles pour effectuer cette tâche."
                  className="w-full px-3 py-2 rounded-lg liquid-glass-input text-[13px] outline-none resize-y"
                />
              </label>

              {taskFormError && <p role="alert" className="text-[12px] text-rose-700">{taskFormError}</p>}
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-white/75">
              <button
                type="button"
                onClick={() => setCreateTaskOpen(false)}
                disabled={savingTask}
                className="h-9 px-3 rounded-lg liquid-glass-pill text-slate-700 text-[12px] font-medium disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingTask}
                className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold disabled:opacity-50"
              >
                {savingTask ? 'Enregistrement…' : 'Créer la tâche'}
              </button>
            </div>
          </form>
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
