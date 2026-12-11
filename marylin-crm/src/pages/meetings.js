import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import {
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  MeetingsIcon,
  PlusIcon,
  TrashIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { CardsWorkspaceSkeleton } from '../components/LiquidSkeleton'
import {
  filterMeetingsByView,
  formatShortDate,
  getAvatarGradient,
  getInitials,
} from '../lib/crm-metrics'
import { TEAM_MEMBERS } from '../lib/team-directory'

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
  const [form, setForm] = useState({
    title: 'Bilan mensuel & Stratégie CA équipe',
    team_members: 'Maryline, Fatou, Aïcha, Moussa',
    type: 'Google Meet',
    location: 'Lien Google Meet (meet.google.com/abc-maryline)',
    date: new Date().toISOString().slice(0, 10),
    start_time: '10:00',
    end_time: '11:00',
    owner: 'MARYLINE',
    notes: 'Points clés : bilan CA du mois, ce qui a marché (WhatsApp & Reels), pubs Meta et axes d’amélioration.',
  })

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

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2800)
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
      setForm({
        title: 'Point d’équipe hebdomadaire',
        team_members: 'Maryline, Fatou, Aïcha, Moussa',
        type: 'Google Meet',
        location: 'Lien Google Meet (meet.google.com/maryline-team)',
        date: new Date().toISOString().slice(0, 10),
        start_time: '14:00',
        end_time: '15:00',
        owner: 'MARYLINE',
        notes: 'Bilan des ventes, relances en attente et retours clients.',
      })
      flash('Réunion d’équipe planifiée avec succès ! Notification envoyée aux membres.')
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
                  view === item.key ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[12px] text-slate-500 font-medium">
            Réunions internes de pilotage d’équipe (Maryline & commerciaux)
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
              Planifiez vos points mensuels pour analyser les performances CA, les retours des campagnes Meta/WhatsApp et synchroniser Fatou, Aïcha et Moussa.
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
                {dayMeetings.map((m) => (
                  <article key={m.id} className="p-5 rounded-2xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border capitalize ${statusTone(m.status)}`}>
                          {m.status}
                        </span>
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
                        <p className="text-[12px] text-emerald-700 font-medium mt-0.5">
                          {m.type || 'Google Meet'} · {m.lead_name || 'Équipe MARYLINE'}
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
                          <div className="flex items-center gap-1.5 font-mono-num font-medium">
                            <ClockIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{m.start_time} – {m.end_time}</span>
                          </div>
                          <div className="flex items-center gap-1.5 truncate">
                            <MapPinIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{m.location || 'Lien visioconférence'}</span>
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

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCallModal(m)
                            flash(`Lancement de l'appel d'équipe pour "${m.title}"…`)
                          }}
                          className="h-8 px-3 rounded-xl liquid-glass-btn-primary text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <span>Rejoindre l'appel</span>
                        </button>
                        <a
                          href={m.location?.startsWith('http') ? m.location : `https://meet.google.com/new`}
                          target="_blank"
                          rel="noreferrer"
                          className="h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-slate-800 hover:text-slate-950 flex items-center justify-center gap-1.5 bg-white/80"
                        >
                          <span>Lien Visio</span>
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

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
              <p className="text-[12px] text-slate-500 mt-0.5">
                Point interne entre Maryline et les commerciaux pour analyser les résultats et la stratégie.
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Titre de la réunion *</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex. Bilan CA mensuel & Stratégie publicitaire"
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
                <span className="text-[12px] font-medium text-slate-700">Canal / Visioconférence</span>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  <option value="Google Meet">Google Meet</option>
                  <option value="Zoom Meeting">Zoom Meeting</option>
                  <option value="WhatsApp Call">WhatsApp Call</option>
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

              <label className="block sm:col-span-2 space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Lien ou emplacement de l'appel</span>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="https://meet.google.com/abc-defg-hij"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num text-[12px]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Ordre du jour & points essentiels</span>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Ex. 1. Bilan des ventes du mois · 2. Ce qui a marché sur WhatsApp et Reels · 3. Coût pubs Meta…"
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
                Planifier et notifier l'équipe
              </button>
            </div>
          </form>
        </div>
      )}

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
                <span>Ouvrir l'appel vidéo (Meet / Zoom)</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveCallModal(null)}
                className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[13.5px] font-semibold transition-all"
              >
                Quitter l'appel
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
