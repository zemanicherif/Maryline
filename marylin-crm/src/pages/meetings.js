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
import {
  filterMeetingsByView,
  formatShortDate,
  getAvatarGradient,
  getInitials,
} from '../lib/crm-metrics'

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('week')
  const [modalOpen, setModalOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({
    title: '',
    lead_id: '',
    lead_name: '',
    type: 'Essayage showroom',
    location: 'Showroom Plateau, Dakar',
    date: new Date().toISOString().slice(0, 10),
    start_time: '15:00',
    end_time: '15:45',
    owner: 'MARYLINE',
    notes: '',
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
      body: JSON.stringify(form),
    })
    if (res.ok) {
      const data = await res.json()
      setMeetings(data.meetings || [])
      setCounts(data.counts || null)
      setModalOpen(false)
      setForm({
        title: '',
        lead_id: '',
        lead_name: '',
        type: 'Essayage showroom',
        location: 'Showroom Plateau, Dakar',
        date: new Date().toISOString().slice(0, 10),
        start_time: '15:00',
        end_time: '15:45',
        owner: 'MARYLINE',
        notes: '',
      })
      flash('Rendez-vous planifié.')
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
      flash('Rendez-vous supprimé.')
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
    if (status === 'terminé') return 'bg-gray-100 text-gray-600 border-gray-200'
    if (status === 'annulé') return 'bg-red-50 text-red-700 border-red-200/80'
    return 'bg-blue-50 text-blue-700 border-blue-200/80'
  }

  return (
    <CrmShell
      active="meetings"
      breadcrumb="Réunions & Rendez-vous"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
    >
      {/* Toolbar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-0.5 rounded-lg liquid-glass-pill" role="tablist" aria-label="Période des réunions et rendez-vous">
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

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white/90 whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Planifier une réunion / RDV</span>
        </button>
      </div>

      {/* Agenda Content */}
      <div className="flex-1 p-4 md:p-6 space-y-6 overflow-y-auto accordee-scroll">
        {loading ? (
          <div className="py-12 text-center text-[13px] text-gray-400">Chargement de l’agenda…</div>
        ) : groupedByDate.length === 0 ? (
          <div className="p-10 rounded-2xl liquid-glass-card text-center space-y-3">
            <MeetingsIcon className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-[13.5px] text-gray-600">Aucun rendez-vous prévu sur cette période.</p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
            >
              Planifier un essayage ou appel
            </button>
          </div>
        ) : (
          groupedByDate.map(([dateStr, dayMeetings]) => (
            <section key={dateStr} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-[13px] font-semibold text-gray-900 capitalize">
                  {new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </h2>
                <span className="text-[12px] font-mono-num text-gray-400">{dayMeetings.length}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {dayMeetings.map((m) => (
                  <article key={m.id} className="p-4 rounded-2xl liquid-glass-card liquid-glass-card-hover accordee-transition flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border capitalize ${statusTone(m.status)}`}>
                          {m.status}
                        </span>
                        <div className="flex items-center gap-1">
                          {m.status !== 'terminé' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(m.id, m.status === 'planifié' ? 'confirmé' : 'terminé')}
                              aria-label={`Faire avancer le statut de ${m.title}`}
                              title={m.status === 'planifié' ? 'Confirmer' : 'Marquer terminé'}
                              className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-gray-500 hover:text-emerald-700 accordee-transition"
                            >
                              <CheckIcon className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(m.id)}
                            aria-label={`Supprimer ${m.title}`}
                            className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-gray-400 hover:text-red-600 accordee-transition"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-[14px] font-semibold text-gray-900">{m.title}</h3>
                        <p className="text-[12px] text-gray-500 mt-0.5">
                          {m.type}{m.lead_name ? ` · ${m.lead_name}` : ''}
                        </p>
                      </div>

                      {m.notes && (
                        <p className="text-[12px] text-gray-600 leading-relaxed">{m.notes}</p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-white/75 flex items-center justify-between gap-2 text-[12px] text-gray-600">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 font-mono-num">
                          <ClockIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>{m.start_time} – {m.end_time}</span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPinIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate">{m.location}</span>
                        </div>
                      </div>

                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold text-gray-900 shrink-0 border border-white/80"
                        style={{ background: getAvatarGradient(m.owner) }}
                        title={m.owner}
                      >
                        {getInitials(m.owner)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* New Meeting Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Nouvelle réunion ou rendez-vous"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false)
          }}
        >
          <form onSubmit={handleCreate} className="w-full max-w-lg liquid-glass-modal rounded-2xl p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-gray-900">Planifier une réunion ou un rendez-vous</h2>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Titre *</span>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex. Essayage robe de soirée"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Cliente</span>
                <select
                  value={form.lead_id}
                  onChange={(e) => {
                    const selected = leads.find((l) => String(l.id) === e.target.value)
                    setForm({ ...form, lead_id: e.target.value, lead_name: selected?.nom || '' })
                  }}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  <option value="">Sélectionner…</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>{l.nom || l.telephone}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Format</span>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  <option value="Essayage showroom">Essayage showroom</option>
                  <option value="Appel vidéo">Appel vidéo</option>
                  <option value="Appel client">Appel client</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Date</span>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-gray-700">Début</span>
                  <input
                    type="time"
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-gray-700">Fin</span>
                  <input
                    type="time"
                    value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Lieu / lien</span>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Conseillère</span>
                <input
                  value={form.owner}
                  onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Notes</span>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Pièces à préparer pour l’essayage…"
                className="w-full p-3 rounded-lg liquid-glass-input text-[13px] outline-none resize-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-gray-700">
                Annuler
              </button>
              <button type="submit" className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium">
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={editorOpen} lead={null} onClose={() => setEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
