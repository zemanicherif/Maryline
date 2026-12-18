import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import {
  BellIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  MeetingsIcon,
  PlusIcon,
  TrashIcon,
  UsersGroupIcon,
  WhatsappIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { CardsWorkspaceSkeleton } from '../components/LiquidSkeleton'
import {
  filterMeetingsByView,
  getAvatarGradient,
  getInitials,
} from '../lib/crm-metrics'
import { TEAM_MEMBERS } from '../lib/team-directory'

function buildMeetingWhatsappShareUrl(meeting) {
  let dateFormatted = meeting.date
  try {
    dateFormatted = new Date(`${meeting.date}T12:00:00Z`).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
  } catch {
    dateFormatted = meeting.date
  }
  const text =
    `📅 *RÉUNION D'ÉQUIPE MARYLINE*\n\n` +
    `📌 *Ordre du jour :* ${meeting.title}\n` +
    `⏰ *Date & Heure :* ${dateFormatted} de ${meeting.start_time} à ${meeting.end_time}\n` +
    `📍 *Lieu :* ${meeting.location || meeting.type}\n` +
    `👥 *Participants :* ${meeting.lead_name || 'Toute l’équipe'}\n` +
    (meeting.notes ? `\n📝 *Détails :* ${meeting.notes}\n` : '') +
    `\nMerci d'être ponctuels ! ✨`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('week')
  const [modalOpen, setModalOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [activeCallModal, setActiveCallModal] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [form, setForm] = useState({
    title: 'Point d’équipe · Stratégie & Ventes',
    team_members: 'Maryline, Fatou, Aïcha, Moussa',
    type: 'Groupe WhatsApp',
    location: 'Groupe WhatsApp équipe',
    date: new Date().toISOString().slice(0, 10),
    start_time: '10:00',
    end_time: '11:00',
    owner: 'MARYLINE',
    notes: 'Point sur le groupe WhatsApp équipe : relances du jour, bilan ventes et retours clientes.',
  })

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  async function loadData() {
    try {
      const [mRes, lRes] = await Promise.all([fetch('/api/meetings'), fetch('/api/leads')])
      if (mRes.ok) {
        const data = await mRes.json()
        setMeetings(data.meetings || [])
        setCounts(data.counts || null)
      }
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const visibleMeetings = useMemo(
    () => filterMeetingsByView(meetings, { view }),
    [meetings, view]
  )

  const dueMeetings = useMemo(() => {
    const todayStr = new Date(now).toISOString().slice(0, 10)
    const currentDate = new Date(now)
    const currentMinutes = currentDate.getHours() * 60 + currentDate.getMinutes()

    return meetings.filter((m) => {
      if (m.date !== todayStr || m.status === 'terminé' || m.status === 'annulé') return false
      const [sh, sm] = String(m.start_time || '00:00').split(':').map(Number)
      const [eh, em] = String(m.end_time || '23:59').split(':').map(Number)
      if (!Number.isFinite(sh) || !Number.isFinite(sm)) return false
      const startMin = sh * 60 + sm
      const endMin = Number.isFinite(eh) && Number.isFinite(em) ? eh * 60 + em : startMin + 60
      return currentMinutes >= startMin - 15 && currentMinutes <= endMin
    })
  }, [meetings, now])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 3200)
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    const res = await fetch('/api/meetings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        lead_name: `Équipe : ${form.team_members}`,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      setMeetings(data.meetings || [])
      setCounts(data.counts || null)
      setModalOpen(false)
      const createdMeeting = data.meeting || form
      setForm({
        title: 'Point d’équipe hebdomadaire',
        team_members: 'Maryline, Fatou, Aïcha, Moussa',
        type: 'Groupe WhatsApp',
        location: 'Groupe WhatsApp équipe',
        date: new Date().toISOString().slice(0, 10),
        start_time: '14:00',
        end_time: '15:00',
        owner: 'MARYLINE',
        notes: 'Bilan des ventes, relances en attente et coordination.',
      })
      if (form.type === 'Groupe WhatsApp') {
        flash('Réunion WhatsApp planifiée ! Vous pouvez notifier le groupe dès maintenant.')
      } else if (form.type === 'À la boutique') {
        flash('Rencontre physique à la boutique planifiée avec succès !')
      } else {
        flash('Réunion Google Meet planifiée avec succès !')
      }
    }
  }

  async function handleStatusChange(id, status) {
    const res = await fetch('/api/meetings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (res.ok) {
      const data = await res.json()
      setMeetings(data.meetings || [])
      setCounts(data.counts || null)
      flash(`Statut mis à jour : ${status}.`)
    }
  }

  async function handleDelete(id) {
    const res = await fetch(`/api/meetings?id=${id}`, { method: 'DELETE' })
    if (res.ok) {
      const data = await res.json()
      setMeetings(data.meetings || [])
      setCounts(data.counts || null)
      flash('Réunion supprimée.')
    }
  }

  const groupedByDate = useMemo(() => {
    const map = new Map()
    for (const m of visibleMeetings) {
      if (!map.has(m.date)) map.set(m.date, [])
      map.get(m.date).push(m)
    }
    return [...map.entries()]
  }, [visibleMeetings])

  const statusTone = (status) => {
    if (status === 'confirmé') return 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
    if (status === 'terminé') return 'bg-slate-100 text-slate-600 border-slate-200'
    if (status === 'annulé') return 'bg-red-50 text-red-700 border-red-200/80'
    return 'bg-blue-50 text-blue-700 border-blue-200/80'
  }

  return (
    <CrmShell
      active="meetings"
      breadcrumb="Réunions & Équipe"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
    >
      {/* Imminent / Current Meeting Live Notification Banner */}
      {dueMeetings.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 md:mx-6 mt-3 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex flex-wrap items-center justify-between gap-3 shadow-sm animate-fade-in"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BellIcon className="w-4 h-4 animate-bounce" />
            </span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold text-emerald-950 truncate">
                🔔 Réunion d'équipe en cours ou imminente : {dueMeetings[0].title}
              </div>
              <div className="text-[12px] text-emerald-800">
                Aujourd'hui à {dueMeetings[0].start_time} – {dueMeetings[0].end_time} · Lieu :{' '}
                <strong className="text-emerald-950">{dueMeetings[0].location || dueMeetings[0].type}</strong>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(dueMeetings[0].type === 'Groupe WhatsApp' || dueMeetings[0].location?.toLowerCase().includes('whatsapp')) && (
              <>
                <a
                  href="https://web.whatsapp.com"
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <WhatsappIcon className="w-3.5 h-3.5" />
                  <span>Rejoindre sur WhatsApp</span>
                </a>
                <a
                  href={buildMeetingWhatsappShareUrl(dueMeetings[0])}
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 px-3 rounded-xl bg-white text-emerald-900 border border-emerald-300 text-[12px] font-medium inline-flex items-center gap-1.5"
                >
                  <span>Rappel au groupe</span>
                </a>
              </>
            )}
            {(dueMeetings[0].type === 'À la boutique' || dueMeetings[0].location?.toLowerCase().includes('boutique')) && (
              <span className="px-3 py-1.5 rounded-xl bg-white text-slate-800 border border-emerald-200 text-[12px] font-semibold inline-flex items-center gap-1.5">
                <MapPinIcon className="w-3.5 h-3.5 text-amber-600" />
                <span>Rendez-vous physique à la boutique</span>
              </span>
            )}
            {dueMeetings[0].type === 'Google Meet' && (
              <a
                href={dueMeetings[0].location?.startsWith('http') ? dueMeetings[0].location : 'https://meet.google.com/new'}
                target="_blank"
                rel="noreferrer"
                className="h-8 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <span>Rejoindre Google Meet</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex p-0.5 rounded-lg liquid-glass-pill" role="tablist" aria-label="Période des réunions d'équipe">
            {[
              { key: 'today', label: "Aujourd'hui" },
              { key: 'week', label: 'Semaine' },
              { key: 'month', label: 'Tous / Mois' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={view === item.key}
                onClick={() => setView(item.key)}
                className={`px-3 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                  view === item.key ? 'liquid-glass-nav-active text-slate-950 font-semibold' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[12px] text-slate-600 font-medium">
            Réunions d'équipe : Groupe WhatsApp, à la boutique en physique ou Google Meet
          </span>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Planifier une réunion d’équipe</span>
        </button>
      </div>

      {/* Agenda Content */}
      <div className="flex-1 p-4 md:p-6 space-y-6 overflow-y-auto accordee-scroll">
        {loading ? (
          <CardsWorkspaceSkeleton count={4} columnsClass="grid-cols-1 md:grid-cols-2 gap-4" label="Chargement des réunions d’équipe" />
        ) : groupedByDate.length === 0 ? (
          <div className="p-10 rounded-2xl liquid-glass-card text-center space-y-3 max-w-lg mx-auto">
            <MeetingsIcon className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-[15px] font-semibold text-slate-900">Aucune réunion d’équipe planifiée</h2>
            <p className="text-[13px] text-slate-600 leading-relaxed">
              Planifiez vos réunions directement sur WhatsApp, organisez des rencontres physiques à la boutique ou lancez un appel Google Meet.
            </p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium"
            >
              Planifier la première réunion
            </button>
          </div>
        ) : (
          groupedByDate.map(([dateStr, dayMeetings]) => (
            <section key={dateStr} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-[13px] font-semibold text-slate-900 capitalize">
                  {new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </h2>
                <span className="text-[12px] font-mono-num text-slate-500 font-medium">
                  {dayMeetings.length} réunion{dayMeetings.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {dayMeetings.map((m) => {
                  const isWhatsApp = m.type === 'Groupe WhatsApp' || m.location?.toLowerCase().includes('whatsapp')
                  const isBoutique = m.type === 'À la boutique' || m.location?.toLowerCase().includes('boutique')
                  const isGoogleMeet = m.type === 'Google Meet' || m.location?.toLowerCase().includes('meet.google')

                  return (
                    <article
                      key={m.id}
                      className={`p-5 rounded-2xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-4 ${
                        isWhatsApp ? 'border-emerald-200/80 bg-emerald-50/20' : ''
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border capitalize ${statusTone(m.status)}`}>
                              {m.status}
                            </span>
                            {isWhatsApp && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300">
                                <WhatsappIcon className="w-3 h-3" />
                                <span>Sur WhatsApp</span>
                              </span>
                            )}
                            {isBoutique && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100/90 text-amber-900 border border-amber-300">
                                <MapPinIcon className="w-3 h-3" />
                                <span>À la boutique</span>
                              </span>
                            )}
                            {isGoogleMeet && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-100/90 text-blue-900 border border-blue-300">
                                <span>Google Meet</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            {m.status !== 'terminé' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(m.id, m.status === 'planifié' ? 'confirmé' : 'terminé')}
                                aria-label={`Faire avancer le statut de ${m.title}`}
                                title={m.status === 'planifié' ? 'Confirmer la réunion' : 'Marquer comme terminée'}
                                className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-slate-600 hover:text-emerald-700 accordee-transition"
                              >
                                <CheckIcon className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(m.id)}
                              aria-label={`Supprimer ${m.title}`}
                              className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-slate-400 hover:text-red-600 accordee-transition"
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-[14.5px] font-semibold text-slate-900">{m.title}</h3>
                          <p className="text-[12px] text-emerald-800 font-medium mt-0.5">
                            {m.type} · {m.lead_name || 'Équipe MARYLINE'}
                          </p>
                        </div>

                        {m.notes && (
                          <p className="text-[12.5px] text-slate-600 leading-relaxed bg-white/50 p-2.5 rounded-xl border border-slate-200/60">
                            {m.notes}
                          </p>
                        )}
                      </div>

                      <div className="space-y-3 pt-3 border-t border-slate-200/70">
                        <div className="flex items-center justify-between text-[12px] text-slate-600">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-1.5 font-mono-num font-medium text-slate-800">
                              <ClockIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{m.start_time} – {m.end_time}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <MapPinIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate font-medium text-slate-700">
                                {m.location || (isBoutique ? 'À la boutique' : isWhatsApp ? 'Groupe WhatsApp équipe' : 'Lien visioconférence')}
                              </span>
                            </div>
                          </div>

                          <div className="flex -space-x-1.5 overflow-hidden shrink-0">
                            {TEAM_MEMBERS.map((member) => (
                              <span
                                key={member.id}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-slate-900 border-2 border-white shadow-2xs"
                                style={{ background: member.gradient }}
                                title={member.name}
                              >
                                {getInitials(member.name)}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Actions tailored strictly per meeting location */}
                        {isBoutique ? (
                          <div className="pt-1 space-y-2">
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50/80 border border-amber-200/90 text-[11.5px] text-amber-950 font-medium">
                              <MapPinIcon className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <span>Rencontre physique sur place à la boutique (pas de visio)</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {m.status !== 'terminé' ? (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(m.id, 'terminé')}
                                  className="w-full h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-medium flex items-center justify-center gap-1.5 accordee-transition"
                                >
                                  <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Confirmer la présence / Terminé</span>
                                </button>
                              ) : (
                                <span className="w-full h-8 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-[12px] font-semibold flex items-center justify-center gap-1.5">
                                  <CheckIcon className="w-3.5 h-3.5" />
                                  <span>Rendez-vous physique effectué</span>
                                </span>
                              )}
                            </div>
                          </div>
                        ) : isWhatsApp ? (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <a
                              href="https://web.whatsapp.com"
                              target="_blank"
                              rel="noreferrer"
                              className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-sm accordee-transition"
                            >
                              <WhatsappIcon className="w-3.5 h-3.5" />
                              <span>Ouvrir WhatsApp</span>
                            </a>
                            <a
                              href={buildMeetingWhatsappShareUrl(m)}
                              target="_blank"
                              rel="noreferrer"
                              title="Partager les détails et le rappel dans le groupe WhatsApp de l'équipe"
                              className="h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-emerald-900 hover:bg-emerald-50 border border-emerald-300 flex items-center justify-center gap-1.5 bg-white/90 accordee-transition"
                            >
                              <UsersGroupIcon className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Notifier groupe</span>
                            </a>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCallModal(m)
                                flash(`Lancement de l'appel d'équipe pour "${m.title}"…`)
                              }}
                              className="h-8 px-3 rounded-xl liquid-glass-btn-primary text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-sm accordee-transition"
                            >
                              <span>Rejoindre l'appel</span>
                            </button>
                            <a
                              href={m.location?.startsWith('http') ? m.location : `https://meet.google.com/new`}
                              target="_blank"
                              rel="noreferrer"
                              className="h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-slate-800 hover:text-slate-950 flex items-center justify-center gap-1.5 bg-white/80 accordee-transition"
                            >
                              <span>Lien Visio</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Meeting Planning Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Planifier une réunion d'équipe"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false)
          }}
        >
          <form onSubmit={handleCreate} className="w-full max-w-lg liquid-glass-modal rounded-2xl p-6 space-y-4 shadow-2xl">
            <div>
              <h2 className="text-[16px] font-semibold text-slate-900">Planifier une réunion d’équipe</h2>
              <p className="text-[12px] text-slate-600 mt-0.5">
                Sur le groupe WhatsApp, en rencontre physique à la boutique ou via Google Meet.
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-slate-800">Titre de la réunion *</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex. Bilan CA hebdomadaire & Stratégie WhatsApp"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Participants équipe</span>
                <input
                  value={form.team_members}
                  onChange={(e) => setForm({ ...form, team_members: e.target.value })}
                  placeholder="Maryline, Fatou, Aïcha, Moussa"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-slate-800">Lieu / Canal de la réunion *</span>
                <select
                  value={form.type}
                  onChange={(e) => {
                    const nextType = e.target.value
                    let nextLoc = form.location
                    if (nextType === 'Groupe WhatsApp') nextLoc = 'Groupe WhatsApp équipe'
                    else if (nextType === 'À la boutique') nextLoc = 'À la boutique'
                    else if (nextType === 'Google Meet') nextLoc = 'https://meet.google.com/new'
                    setForm({ ...form, type: nextType, location: nextLoc })
                  }}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] font-medium text-slate-900 outline-none"
                >
                  <option value="Groupe WhatsApp">Groupe WhatsApp (Lancement & appel)</option>
                  <option value="À la boutique">À la boutique (Rencontre physique)</option>
                  <option value="Google Meet">Google Meet (Visioconférence)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Date</span>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Début</span>
                  <input
                    type="time"
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Fin</span>
                  <input
                    type="time"
                    value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">
                    {form.type === 'À la boutique'
                      ? 'Lieu physique'
                      : form.type === 'Groupe WhatsApp'
                      ? 'Canal / Groupe WhatsApp'
                      : 'Lien Google Meet'}
                  </span>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder={
                      form.type === 'À la boutique'
                        ? 'À la boutique'
                        : form.type === 'Groupe WhatsApp'
                        ? 'Groupe WhatsApp équipe'
                        : 'https://meet.google.com/abc-maryline'
                    }
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <p className="text-[11.5px] text-slate-500">
                  {form.type === 'Groupe WhatsApp' &&
                    '📲 La réunion aura lieu directement sur le groupe WhatsApp. Une notification et un lien de partage WhatsApp seront prêts.'}
                  {form.type === 'À la boutique' &&
                    '🏢 Rencontre physique à la boutique : aucun lien visio ni bouton d’appel vidéo ne sera affiché.'}
                  {form.type === 'Google Meet' &&
                    '💻 Visioconférence avec lien Google Meet pour rejoindre l’appel.'}
                </p>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Ordre du jour & points essentiels</span>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Ex. 1. Bilan des ventes du mois · 2. Relances WhatsApp clientes · 3. Plan d’action…"
                className="w-full p-3 rounded-lg liquid-glass-input text-[13px] outline-none resize-none"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-slate-700 hover:bg-white"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium"
              >
                Planifier la réunion
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Online Call Modal for Google Meet */}
      {activeCallModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Salle de réunion en direct"
        >
          <div className="w-full max-w-xl liquid-glass-modal rounded-3xl p-6 space-y-6 text-center shadow-2xl bg-white/95">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto shadow-inner border border-emerald-200">
              <MeetingsIcon className="w-8 h-8 animate-pulse" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                {activeCallModal.type || 'Google Meet'} · En direct
              </span>
              <h2 className="text-[20px] font-display font-bold text-slate-900 mt-2">
                {activeCallModal.title}
              </h2>
              <p className="text-[13px] text-slate-600 mt-1">
                {activeCallModal.notes || 'Réunion d’équipe interne MARYLINE'}
              </p>
            </div>

            <div className="flex justify-center items-center gap-3 py-4 bg-slate-50 rounded-2xl border border-slate-200/80">
              {TEAM_MEMBERS.map((member) => (
                <div key={member.id} className="flex flex-col items-center gap-1">
                  <span
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-[13px] font-bold text-slate-900 border-2 border-emerald-400 shadow-sm"
                    style={{ background: member.gradient }}
                  >
                    {getInitials(member.name)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-700">{member.firstName}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <a
                href={activeCallModal.location?.startsWith('http') ? activeCallModal.location : `https://meet.google.com/new`}
                target="_blank"
                rel="noreferrer"
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13.5px] font-semibold flex items-center gap-2 shadow-md transition-all"
              >
                <span>Ouvrir l'appel vidéo (Google Meet)</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveCallModal(null)}
                className="h-10 px-5 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-[13.5px] font-semibold transition-all"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={editorOpen} lead={null} onClose={() => setEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
