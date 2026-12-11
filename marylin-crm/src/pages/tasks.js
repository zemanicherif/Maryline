import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import CrmShell from '../components/CrmShell'
import { CalendarIcon, CheckIcon, ChevronIcon, ClockIcon, PlusIcon, WhatsappIcon } from '../components/Icons'
import { LeadDetailDrawer, LeadEditorModal } from '../components/LeadModal'
import WhatsappFollowUpModal from '../components/WhatsappFollowUpModal'
import { CardsWorkspaceSkeleton } from '../components/LiquidSkeleton'
import {
  formatCfa,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  groupCrmTasksByUrgency,
  groupTasksByUrgency,
} from '../lib/crm-metrics'
import { authFetch } from '../lib/client-auth'
import { matchWorkerResponsable } from '../lib/ai-context'
import { useTeamSession } from '../lib/team-session-context'

function toLocalDateTimeValue(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function TaskDateTimePicker({ value, onChange, now }) {
  const [isOpen, setIsOpen] = useState(false)
  const [activePanel, setActivePanel] = useState('date')
  const [dateMode, setDateMode] = useState('week')
  const [clockStage, setClockStage] = useState('hour')
  const selectedDayRef = useRef(null)
  const monthTouchStartRef = useRef(null)
  const selectedDate = new Date(value)
  const selectedIsValid = !Number.isNaN(selectedDate.getTime())
  const [visibleMonth, setVisibleMonth] = useState(() => (
    selectedIsValid ? new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1) : new Date()
  ))
  const today = new Date(now)
  const todayKey = toLocalDateTimeValue(today).slice(0, 10)
  const selectedKey = selectedIsValid ? toLocalDateTimeValue(selectedDate).slice(0, 10) : ''
  const monthLabel = visibleMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate()
  const weekStart = new Date(selectedIsValid ? selectedDate : today)
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
  const dayCount = dateMode === 'week' ? 7 : daysInMonth
  const dayStart = dateMode === 'week' ? weekStart : new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)
  const dateItems = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(dayStart)
    date.setDate(dayStart.getDate() + index)
    return {
      date,
      dateKey: toLocalDateTimeValue(date).slice(0, 10),
    }
  })
  const selectedHour = selectedIsValid ? selectedDate.getHours() : 9
  const selectedMinute = selectedIsValid ? selectedDate.getMinutes() : 0
  const minuteLabels = Array.from({ length: 12 }, (_, index) => index * 5)

  useEffect(() => {
    if (activePanel === 'date') {
      selectedDayRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' })
    }
  }, [activePanel, dateMode, selectedKey, visibleMonth])

  function chooseDate(date) {
    const nextDate = new Date(date)
    if (selectedIsValid) nextDate.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0)
    else nextDate.setHours(9, 0, 0, 0)
    if (toLocalDateTimeValue(nextDate).slice(0, 10) === todayKey && nextDate.getTime() < now) {
      nextDate.setTime(now)
      nextDate.setSeconds(0, 0)
      nextDate.setMinutes(Math.ceil(nextDate.getMinutes() / 5) * 5)
    }
    onChange(toLocalDateTimeValue(nextDate))
  }

  function changeMonth(offset) {
    const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1)
    setVisibleMonth(nextMonth)
    const day = Math.min(selectedIsValid ? selectedDate.getDate() : 1, new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate())
    const nextDate = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), day)
    if (toLocalDateTimeValue(nextDate).slice(0, 10) >= todayKey) {
      chooseDate(nextDate)
    } else if (nextMonth.getFullYear() === today.getFullYear() && nextMonth.getMonth() === today.getMonth()) {
      chooseDate(today)
    }
  }

  function setTimePart(part, nextValue) {
    if (!selectedIsValid) return
    const nextDate = new Date(selectedDate)
    if (part === 'hour') nextDate.setHours(nextValue)
    else nextDate.setMinutes(nextValue)
    onChange(toLocalDateTimeValue(nextDate))
  }

  function getClockPoint(value, radius) {
    const position = value === 0 ? 12 : value > 12 ? value - 12 : value
    const angle = (position * 30 - 90) * (Math.PI / 180)
    return {
      x: 136 + Math.cos(angle) * radius,
      y: 136 + Math.sin(angle) * radius,
    }
  }

  function renderClockButton(label, value, radius, selected, disabled, onClick) {
    const point = getClockPoint(value, radius)
    return (
      <button
        key={`${label}-${value}`}
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={label}
        aria-pressed={selected}
        className={`absolute z-10 w-8 h-8 sm:w-9 sm:h-9 -translate-x-1/2 -translate-y-1/2 rounded-full text-[11px] sm:text-[12px] font-bold transition-colors disabled:cursor-not-allowed disabled:text-slate-300 ${
          selected ? 'bg-emerald-700 text-white shadow-md' : 'text-slate-800 hover:bg-emerald-100'
        }`}
        style={{ left: `${(point.x / 272) * 100}%`, top: `${(point.y / 272) * 100}%` }}
      >
        {label}
      </button>
    )
  }

  function openPicker() {
    if (selectedIsValid) setVisibleMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1))
    setActivePanel('date')
    setIsOpen((open) => !open)
  }

  return (
    <div className="space-y-1.5">
      <span className="block text-[12px] font-semibold text-slate-700">Date et heure *</span>
      <button
        type="button"
        onClick={openPicker}
        aria-expanded={isOpen}
        aria-controls="task-date-time-picker"
        className="w-full min-h-10 px-3 py-2 rounded-xl liquid-glass-input flex items-center justify-between gap-3 text-left outline-none focus:ring-2 focus:ring-emerald-500/40"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <CalendarIcon className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="truncate text-[12px] font-bold text-slate-800">
            {selectedIsValid
              ? selectedDate.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
              : 'Choisir une date'}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-slate-700 shrink-0">
          <ClockIcon className="w-3.5 h-3.5" />
          {selectedIsValid ? selectedDate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
          <ChevronIcon className={`w-3.5 h-3.5 transition-transform ${isOpen ? '-rotate-90' : 'rotate-90'}`} />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id="task-date-time-picker"
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="mt-2 overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-sm">
              <div className="flex items-center gap-1 p-1.5 border-b border-slate-200/70">
                {[
                  { key: 'date', label: 'Date', icon: CalendarIcon },
                  { key: 'time', label: 'Heure', icon: ClockIcon },
                ].map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setActivePanel(key)
                      if (key === 'time') setClockStage('hour')
                    }}
                    aria-pressed={activePanel === key}
                    className={`flex-1 inline-flex items-center justify-center gap-2 py-2 rounded-xl text-[12px] font-bold transition-colors ${
                      activePanel === key ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-emerald-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {activePanel === 'date' ? (
                  <motion.div
                    key="date-panel"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.16 }}
                    className="p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-slate-500 capitalize">{monthLabel}</div>
                        <div className="text-[28px] leading-tight font-bold text-slate-900">
                          {selectedIsValid ? selectedDate.toLocaleDateString('fr-FR', { day: 'numeric' }) : '--'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                        {[
                          { key: 'week', label: 'Semaine' },
                          { key: 'month', label: 'Mois' },
                        ].map((mode) => (
                          <button
                            key={mode.key}
                            type="button"
                            onClick={() => setDateMode(mode.key)}
                            aria-pressed={dateMode === mode.key}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                              dateMode === mode.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => changeMonth(-1)}
                        aria-label="Mois précédent"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-emerald-50 text-slate-600"
                      >
                        <ChevronIcon direction="left" />
                      </button>
                      <h3
                        className="text-[12px] font-bold text-slate-800 capitalize touch-pan-y"
                        onTouchStart={(event) => {
                          monthTouchStartRef.current = event.touches[0].clientX
                        }}
                        onTouchEnd={(event) => {
                          if (monthTouchStartRef.current === null) return
                          const distance = event.changedTouches[0].clientX - monthTouchStartRef.current
                          if (Math.abs(distance) > 40) changeMonth(distance < 0 ? 1 : -1)
                          monthTouchStartRef.current = null
                        }}
                      >
                        {monthLabel}
                      </h3>
                      <button
                        type="button"
                        onClick={() => changeMonth(1)}
                        aria-label="Mois suivant"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-emerald-50 text-slate-600"
                      >
                        <ChevronIcon />
                      </button>
                    </div>

                    <div
                      className="mt-1 flex gap-2 overflow-x-auto snap-x snap-mandatory pb-2 accordee-scroll"
                      aria-label={dateMode === 'week' ? 'Jours de la semaine' : 'Jours du mois'}
                    >
                      {dateItems.map(({ date, dateKey }) => {
                        const isPast = dateKey < todayKey
                        const isSelected = dateKey === selectedKey
                        const isToday = dateKey === todayKey
                        return (
                          <button
                            key={dateKey}
                            ref={isSelected ? selectedDayRef : null}
                            type="button"
                            disabled={isPast}
                            onClick={() => chooseDate(date)}
                            aria-label={date.toLocaleDateString('fr-FR', { dateStyle: 'full' })}
                            aria-pressed={isSelected}
                            className={`snap-start shrink-0 w-12 h-[68px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors disabled:cursor-not-allowed disabled:text-slate-300 ${
                              isSelected
                                ? 'bg-emerald-700 text-white shadow-sm'
                                : isToday
                                  ? 'border border-emerald-500 text-emerald-800 hover:bg-emerald-50'
                                  : 'text-slate-700 hover:bg-emerald-50'
                            }`}
                          >
                            <span className="text-[9px] font-bold uppercase">
                              {date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}
                            </span>
                            <span className="text-[15px] font-bold">{date.getDate()}</span>
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-[10px] font-semibold text-slate-500">
                      Fais défiler les jours horizontalement ou change de mois avec les flèches.
                    </p>
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePanel('time')
                          setClockStage('hour')
                        }}
                        className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold"
                      >
                        Choisir l’heure
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="time-panel"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.16 }}
                    className="p-3"
                  >
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-slate-500">
                          {clockStage === 'hour' ? 'Choisis une heure' : 'Choisis les minutes'}
                        </div>
                        <div className="text-[30px] leading-tight font-bold tracking-tight text-slate-900 tabular-nums">
                          {String(selectedHour).padStart(2, '0')}:{String(selectedMinute).padStart(2, '0')}
                        </div>
                      </div>
                      <div className="text-right text-[10px] font-semibold text-slate-500">
                        {selectedIsValid ? selectedDate.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : ''}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-center">
                      <div className="relative w-full max-w-[272px] aspect-square rounded-full bg-slate-100/90">
                        <svg viewBox="0 0 272 272" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                          <line
                            x1="136"
                            y1="136"
                            x2={getClockPoint(clockStage === 'hour' ? selectedHour : selectedMinute / 5, clockStage === 'hour' && selectedHour > 12 ? 66 : 104).x}
                            y2={getClockPoint(clockStage === 'hour' ? selectedHour : selectedMinute / 5, clockStage === 'hour' && selectedHour > 12 ? 66 : 104).y}
                            stroke="#047857"
                            strokeWidth="2"
                          />
                          <circle cx="136" cy="136" r="4" fill="#047857" />
                        </svg>
                        {clockStage === 'hour'
                          ? Array.from({ length: 24 }, (_, index) => {
                            const hour = (index + 1) % 24
                            const isInnerRing = hour === 0 || hour > 12
                            const isPast = selectedKey === todayKey && (
                              hour < today.getHours()
                            )
                            return renderClockButton(
                              String(hour).padStart(2, '0'),
                              hour,
                              isInnerRing ? 66 : 104,
                              selectedHour === hour,
                              isPast,
                              () => {
                                setTimePart('hour', hour)
                                setClockStage('minute')
                              },
                            )
                          })
                          : minuteLabels.map((minute) => {
                            const isPast = selectedKey === todayKey && (
                              selectedHour < today.getHours()
                              || (selectedHour === today.getHours() && minute < today.getMinutes())
                            )
                            return renderClockButton(
                              String(minute).padStart(2, '0'),
                              minute / 5,
                              104,
                              Math.round(selectedMinute / 5) * 5 === minute,
                              isPast,
                              () => setTimePart('minute', minute),
                            )
                          })}
                      </div>
                    </div>

                    {clockStage === 'minute' && (
                      <div className="mt-3 flex items-center justify-center gap-2">
                        <label htmlFor="task-minute-precise" className="text-[11px] font-bold text-slate-600">
                          Minute exacte
                        </label>
                        <input
                          id="task-minute-precise"
                          type="number"
                          min={selectedKey === todayKey && selectedHour === today.getHours() ? today.getMinutes() : 0}
                          max="59"
                          value={String(selectedMinute).padStart(2, '0')}
                          onChange={(event) => {
                            const minute = Number(event.target.value)
                            if (event.target.value !== '' && minute >= 0 && minute <= 59) setTimePart('minute', minute)
                          }}
                          className="w-16 h-9 rounded-lg liquid-glass-input text-center text-[13px] font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                      </div>
                    )}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setClockStage(clockStage === 'minute' ? 'hour' : 'minute')}
                        className="h-9 px-3 rounded-xl liquid-glass-pill text-slate-700 text-[11px] font-bold"
                      >
                        {clockStage === 'minute' ? '← Modifier l’heure' : 'Choisir les minutes →'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedKey === todayKey && selectedDate.getTime() < now) return
                          setIsOpen(false)
                        }}
                        disabled={selectedKey === todayKey && selectedDate.getTime() < now}
                        className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold disabled:opacity-50"
                      >
                        Valider l’heure
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function TasksPage() {
  const teamSession = useTeamSession()
  const canReadReminders = Boolean(teamSession?.authenticated && teamSession?.activeMemberId)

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
    kind: 'followup',
    channel: 'whatsapp',
    priority: 'normal',
  })

  async function loadData(includeReminders = canReadReminders) {
    try {
      const requests = [fetch('/api/leads'), fetch('/api/stats'), authFetch('/api/tasks')]
      if (includeReminders) {
        requests.push(authFetch('/api/whatsapp/reminders'))
      }
      const [leadsRes, statsRes, tasksRes, remindersRes] = await Promise.all(requests)
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
      if (statsRes.ok) setStats(await statsRes.json())
      if (tasksRes.ok) {
        const tasksData = await tasksRes.json()
        setCrmTasks(Array.isArray(tasksData.tasks) ? tasksData.tasks : [])
        setTasksError('')
      } else {
        const tasksData = await tasksRes.json().catch(() => ({}))
        setTasksError(tasksData.error || 'Impossible de charger les tâches programmées.')
      }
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
    } catch (error) {
      console.error('CRM tasks page load error:', error)
      setTasksError('Impossible de charger les relances et tâches. Vérifie ta connexion puis réessaie.')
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
      return leads.filter((lead) => matchWorkerResponsable(lead.responsable, teamSession?.activeMember))
    }
    return leads
  }, [leads, scope, teamSession?.activeMember])

  const grouped = useMemo(() => groupTasksByUrgency(scopedLeads), [scopedLeads])
  const scopedCrmTasks = useMemo(() => {
    if (scope !== 'mine') return crmTasks
    const activeNames = [
      teamSession?.activeMember?.firstName,
      teamSession?.activeMember?.shortName,
      teamSession?.activeMember?.name,
      teamSession?.activeMember?.id,
    ].filter(Boolean).map((name) => String(name).trim().toLocaleLowerCase('fr'))
    if (!activeNames.length) return []
    const ownLeadIds = new Set(scopedLeads.map((lead) => Number(lead.id)))
    return crmTasks.filter((task) => (
      activeNames.includes(String(task.assigned_to || '').trim().toLocaleLowerCase('fr'))
      || (task.lead_id && ownLeadIds.has(Number(task.lead_id)))
    ))
  }, [crmTasks, scope, scopedLeads, teamSession?.activeMember])
  const groupedCrmTasks = useMemo(() => groupCrmTasksByUrgency(scopedCrmTasks, now), [scopedCrmTasks, now])
  const assigneeOptions = useMemo(() => [...new Set([
    ...(teamSession?.members || []).flatMap((member) => [member.firstName, member.shortName, member.name]),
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

  function openNewTask() {
    const activeName = teamSession?.activeMember?.firstName || teamSession?.activeMember?.shortName || ''
    const defaultDate = new Date()
    defaultDate.setDate(defaultDate.getDate() + 1)
    defaultDate.setHours(9, 0, 0, 0)
    setTaskForm({
      title: '',
      description: '',
      leadId: '',
      dueAt: toLocalDateTimeValue(defaultDate),
      assignedTo: activeName,
      kind: 'followup',
      channel: 'whatsapp',
      priority: 'normal',
    })
    setTaskFormError('')
    setTasksError('')
    setCreateTaskOpen(true)
  }

  async function saveTask(event) {
    event.preventDefault()
    if (savingTask) return
    setSavingTask(true)
    setTaskFormError('')
    try {
      const dueDate = new Date(taskForm.dueAt)
      if (!taskForm.title.trim()) throw new Error('Ajoute un titre pour la relance ou la tâche.')
      if (!taskForm.dueAt || Number.isNaN(dueDate.getTime())) throw new Error('Choisis une date et une heure valides.')
      if (dueDate.getTime() < Date.now()) throw new Error('Choisis une date et une heure dans le futur.')
      const response = await authFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...taskForm, dueAt: dueDate.toISOString() }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Impossible d’enregistrer la relance.')
      setCreateTaskOpen(false)
      await loadData()
      setNotice(taskForm.kind === 'followup' ? 'La relance a été programmée.' : 'La tâche a été programmée.')
      window.setTimeout(() => setNotice(''), 3000)
    } catch (error) {
      console.error('CRM task creation error:', error)
      setTaskFormError(error.message || 'Impossible d’enregistrer cette tâche.')
    } finally {
      setSavingTask(false)
    }
  }

  async function updateTaskStatus(task, status) {
    setTasksError('')
    try {
      const response = await authFetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: task.id, status }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Impossible de mettre à jour cette tâche.')
      await loadData()
      setNotice(status === 'done' ? 'Tâche marquée comme terminée.' : 'Tâche annulée.')
      window.setTimeout(() => setNotice(''), 3000)
    } catch (error) {
      console.error('CRM task update error:', error)
      setTasksError(error.message || 'Impossible de mettre à jour cette tâche.')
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
    { key: 'overdue', title: 'En retard', items: grouped.overdue, taskItems: groupedCrmTasks.overdue, tone: 'text-red-600', pill: 'Urgent' },
    { key: 'today', title: "Aujourd'hui", items: grouped.today, taskItems: groupedCrmTasks.today, tone: 'text-amber-700', pill: 'À faire' },
    { key: 'upcoming', title: 'À venir', items: grouped.upcoming, taskItems: groupedCrmTasks.upcoming, tone: 'text-gray-700', pill: 'Planifié' },
  ].filter((sec) => {
    if (tab === 'all') return sec.items.length > 0 || sec.taskItems.length > 0
    return tab === sec.key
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

        <div className="flex flex-wrap items-center gap-2">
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
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold shadow-sm accordee-transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Nouvelle relance / tâche</span>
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
          <CardsWorkspaceSkeleton count={4} columnsClass="grid-cols-1 md:grid-cols-2 gap-3" label="Chargement des relances" />
        ) : sections.length === 0 ? (
          <div className="py-12 text-center rounded-2xl liquid-glass-card text-[13px] text-slate-600">
            <p>Aucune relance en attente dans cette catégorie.</p>
            <button
              type="button"
              onClick={openNewTask}
              className="mt-3 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold"
            >
              <PlusIcon className="w-4 h-4" />
              Créer une relance ou une tâche
            </button>
          </div>
        ) : (
          sections.map((section) => (
            <section key={section.key} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className={`text-[13px] font-semibold ${section.tone}`}>{section.title}</h2>
                <span className="text-[12px] font-mono-num text-gray-400">{section.items.length + section.taskItems.length}</span>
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
                  const linkedLead = leads.find((lead) => Number(lead.id) === Number(task.lead_id))
                  const dueAt = new Date(task.due_at)
                  return (
                    <article
                      key={`crm-task-${task.id}`}
                      className="p-4 rounded-2xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[13.5px] font-semibold text-gray-900 break-words">{task.title}</h3>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100">
                              {task.kind === 'followup' ? 'Relance' : 'Tâche'}
                            </span>
                            {task.kind === 'followup' && (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                {task.channel === 'whatsapp' ? 'WhatsApp' : task.channel === 'call' ? 'Appel' : 'Autre canal'}
                              </span>
                            )}
                          </div>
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
                        <span>
                          {Number.isNaN(dueAt.getTime())
                            ? 'Échéance inconnue'
                            : dueAt.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
                        </span>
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
                        <div className="flex flex-wrap items-center gap-2">
                          {task.kind === 'followup' && task.channel === 'whatsapp' && linkedLead?.telephone && (
                            <button
                              type="button"
                              onClick={() => setWhatsappLead(linkedLead)}
                              aria-label={`Relance WhatsApp pour ${linkedLead.nom || linkedLead.telephone}`}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-700 text-[11.5px] font-semibold accordee-transition"
                            >
                              <WhatsappIcon className="w-3.5 h-3.5" />
                              WhatsApp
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-crm-task-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingTask) setCreateTaskOpen(false)
          }}
        >
          <form
            onSubmit={saveTask}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto liquid-glass-modal rounded-2xl shadow-2xl accordee-scroll"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-5 py-4 border-b border-white/75 bg-white/90 backdrop-blur-xl">
              <div>
                <h2 id="new-crm-task-title" className="text-[16px] font-semibold text-slate-950">
                  Programmer une relance ou une tâche
                </h2>
                <p className="text-[12px] text-slate-600 mt-1">
                  Elle sera enregistrée et classée automatiquement dans le tableau selon son échéance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateTaskOpen(false)}
                disabled={savingTask}
                aria-label="Fermer le formulaire"
                className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 hover:text-slate-950 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className={`grid grid-cols-1 ${taskForm.kind === 'followup' ? 'sm:grid-cols-2' : ''} gap-3`}>
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-slate-700">Que veux-tu programmer ?</span>
                  <select
                    value={taskForm.kind}
                    onChange={(event) => {
                      const kind = event.target.value
                      setTaskForm({
                        ...taskForm,
                        kind,
                        channel: kind === 'followup'
                          ? (taskForm.channel === 'other' ? 'whatsapp' : taskForm.channel)
                          : 'other',
                      })
                    }}
                    className="w-full h-10 px-3 rounded-xl liquid-glass-input text-[13px] outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    <option value="followup">Relance client / prospect</option>
                    <option value="task">Tâche à faire</option>
                  </select>
                </label>
                {taskForm.kind === 'followup' && (
                  <label className="block space-y-1.5">
                    <span className="text-[12px] font-semibold text-slate-700">Canal de la relance</span>
                    <select
                      value={taskForm.channel}
                      onChange={(event) => setTaskForm({ ...taskForm, channel: event.target.value })}
                      className="w-full h-10 px-3 rounded-xl liquid-glass-input text-[13px] outline-none focus:ring-2 focus:ring-emerald-500/40"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="call">Appel téléphonique</option>
                      <option value="other">Autre</option>
                    </select>
                  </label>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-slate-700">Titre *</span>
                <input
                  autoFocus
                  required
                  maxLength={200}
                  value={taskForm.title}
                  onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
                  placeholder={taskForm.kind === 'followup' ? 'Ex. Recontacter pour confirmer la commande' : 'Ex. Préparer les commandes du showroom'}
                  className="w-full h-10 px-3 rounded-xl liquid-glass-input text-[13px] outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-slate-700">Client ou prospect concerné</span>
                <select
                  value={taskForm.leadId}
                  onChange={(event) => setTaskForm({ ...taskForm, leadId: event.target.value })}
                  className="w-full h-10 px-3 rounded-xl liquid-glass-input text-[13px] outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="">Aucun client lié</option>
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.nom || lead.telephone || lead.email || `Prospect ${lead.id}`}
                      {lead.telephone ? ` · ${lead.telephone}` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-slate-700">Détails / note</span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={taskForm.description}
                  onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })}
                  placeholder="Note le contexte, ce qu’il faut vérifier ou dire au client…"
                  className="w-full px-3 py-2.5 rounded-xl liquid-glass-input text-[13px] outline-none resize-y focus:ring-2 focus:ring-emerald-500/40"
                />
                <span className="block text-right text-[10px] text-slate-400">{taskForm.description.length}/2 000</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <TaskDateTimePicker
                  value={taskForm.dueAt}
                  onChange={(dueAt) => setTaskForm({ ...taskForm, dueAt })}
                  now={now}
                />
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-slate-700">Responsable</span>
                  <select
                    value={taskForm.assignedTo}
                    onChange={(event) => setTaskForm({ ...taskForm, assignedTo: event.target.value })}
                    className="w-full h-10 px-3 rounded-xl liquid-glass-input text-[13px] outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    <option value="">Non attribuée</option>
                    {taskForm.assignedTo && !assigneeOptions.includes(taskForm.assignedTo) && (
                      <option value={taskForm.assignedTo}>{taskForm.assignedTo}</option>
                    )}
                    {assigneeOptions.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-semibold text-slate-700">Priorité</span>
                  <select
                    value={taskForm.priority}
                    onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })}
                    className="w-full h-10 px-3 rounded-xl liquid-glass-input text-[13px] outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    <option value="low">Basse</option>
                    <option value="normal">Normale</option>
                    <option value="high">Urgente</option>
                  </select>
                </label>
              </div>

              {taskForm.kind === 'followup' && taskForm.channel === 'whatsapp' && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 text-[11.5px] leading-relaxed text-emerald-900">
                  La relance sera ajoutée au tableau. À l’échéance, le bouton WhatsApp ouvrira le message à préparer ; rien n’est envoyé automatiquement.
                </p>
              )}
              {taskFormError && <p role="alert" className="text-[12px] text-rose-700">{taskFormError}</p>}
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-4 border-t border-white/75 bg-white/90 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setCreateTaskOpen(false)}
                disabled={savingTask}
                className="h-9 px-3.5 rounded-lg liquid-glass-pill text-slate-700 text-[12px] font-medium disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingTask}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold disabled:opacity-50"
              >
                <PlusIcon className="w-4 h-4" />
                {savingTask ? 'Enregistrement…' : 'Programmer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="fixed right-5 bottom-20 md:bottom-5 z-40 px-4 py-2.5 rounded-lg bg-[#111827] text-white text-[12.5px] shadow-lg max-w-[calc(100vw-2.5rem)]"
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
