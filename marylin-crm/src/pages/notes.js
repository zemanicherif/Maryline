import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { NotesIcon, PinIcon, PlusIcon, SearchIcon, TrashIcon } from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { ListSkeleton } from '../components/LiquidSkeleton'
import { filterNotes, formatRelativeActivity } from '../lib/crm-metrics'

export default function NotesPage() {
  const [notes, setNotes] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [activeId, setActiveId] = useState(null)
  const [draft, setDraft] = useState({ title: '', category: 'Vente', lead_id: '', lead_name: '', content: '' })
  const [saving, setSaving] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')

  async function loadData() {
    try {
      const [nRes, lRes] = await Promise.all([fetch('/api/notes'), fetch('/api/leads')])
      if (nRes.ok) {
        const data = await nRes.json()
        setNotes(data.notes || [])
        setCounts(data.counts || null)
        if (!activeId && data.notes?.length) {
          selectNote(data.notes[0])
        }
      }
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  function selectNote(note) {
    setActiveId(note.id)
    setDraft({
      title: note.title || '',
      category: note.category || 'Vente',
      lead_id: note.lead_id || '',
      lead_name: note.lead_name || '',
      content: note.content || '',
    })
  }

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2500)
  }

  const visibleNotes = useMemo(
    () => filterNotes(notes, { tab, search }),
    [notes, tab, search]
  )

  const activeNote = visibleNotes.find((n) => n.id === activeId) || visibleNotes[0] || null

  async function handleCreateNote() {
    const res = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Nouvelle note commerciale', category: 'Vente', content: '' }),
    })
    if (res.ok) {
      const data = await res.json()
      setNotes(data.notes || [])
      setCounts(data.counts || null)
      selectNote(data.note)
      flash('Note créée.')
    }
  }

  async function handleSaveNote(e) {
    e.preventDefault()
    if (!activeNote || saving) return
    setSaving(true)
    try {
      const res = await fetch('/api/notes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: activeNote.id, ...draft }),
      })
      if (res.ok) {
        const data = await res.json()
        setNotes(data.notes || [])
        setCounts(data.counts || null)
        flash('Note enregistrée.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleTogglePin(note) {
    const res = await fetch('/api/notes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: note.id, pinned: !note.pinned }),
    })
    if (res.ok) {
      const data = await res.json()
      setNotes(data.notes || [])
      flash(note.pinned ? 'Note désépinglée.' : 'Note épinglée.')
    }
  }

  async function handleDeleteNote(id) {
    const res = await fetch(`/api/notes?id=${id}`, { method: 'DELETE' })
    if (res.ok) {
      const data = await res.json()
      setNotes(data.notes || [])
      setCounts(data.counts || null)
      if (data.notes?.length) selectNote(data.notes[0])
      else setActiveId(null)
      flash('Note supprimée.')
    }
  }

  const tabs = [
    { key: 'all', label: 'Toutes', count: notes.length },
    { key: 'mine', label: 'Mes notes', count: notes.filter((n) => n.author === 'MARYLINE').length },
    { key: 'pinned', label: 'Épinglées', count: notes.filter((n) => n.pinned).length },
    { key: 'meetings', label: 'Rendez-vous', count: notes.filter((n) => n.category === 'Rendez-vous').length },
  ]

  return (
    <CrmShell
      active="notes"
      breadcrumb="Notes"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
    >
      {/* Toolbar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filtrer les notes">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                tab === item.key ? 'bg-white/90 text-gray-900 shadow-sm' : 'text-gray-600 hover:bg-white/50'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono-num text-[11.5px] text-gray-400">{item.count}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCreateNote}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white/90 whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Nouvelle note</span>
        </button>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Left List */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] flex flex-col">
          <div className="p-2.5 border-b border-slate-900/[0.05]">
            <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input">
              <SearchIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une note…"
                className="w-full text-[12.5px] text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
              />
            </label>
          </div>
          <div className="flex-1 overflow-y-auto accordee-scroll divide-y divide-slate-900/[0.04]">
            {loading ? (
              <ListSkeleton rows={5} label="Chargement des notes" />
            ) : visibleNotes.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <NotesIcon className="w-7 h-7 text-gray-300 mx-auto" />
                <p className="text-[13px] text-gray-500">Aucune note dans cette catégorie.</p>
              </div>
            ) : (
              visibleNotes.map((note) => {
                const isSelected = activeNote?.id === note.id
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => selectNote(note)}
                    className={`w-full px-4 py-3.5 text-left space-y-1 accordee-transition ${
                      isSelected ? 'bg-white/80' : 'hover:bg-white/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-gray-900 truncate">
                        {note.title}
                      </span>
                      {note.pinned && <PinIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                    </div>
                    <div className="text-[11.5px] text-gray-500 truncate">
                      {note.category}{note.lead_name ? ` · ${note.lead_name}` : ''} · {formatRelativeActivity(note.updated_at)}
                    </div>
                    <p className="text-[12px] text-gray-500 line-clamp-2">{note.content || 'Note vide'}</p>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right Editor */}
        <div className="lg:col-span-8 p-5 md:p-7 bg-white/25">
          {activeNote ? (
            <form onSubmit={handleSaveNote} className="h-full flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    aria-label="Catégorie de la note"
                    className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-gray-700 outline-none"
                  >
                    <option value="Collection">Collection</option>
                    <option value="Sur mesure">Sur mesure</option>
                    <option value="Vente">Vente</option>
                    <option value="Rendez-vous">Rendez-vous</option>
                  </select>
                  <select
                    value={draft.lead_id || ''}
                    onChange={(e) => {
                      const selected = leads.find((l) => String(l.id) === e.target.value)
                      setDraft({ ...draft, lead_id: e.target.value, lead_name: selected?.nom || '' })
                    }}
                    aria-label="Prospect associé"
                    className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-gray-700 outline-none"
                  >
                    <option value="">Aucun prospect lié</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>{l.nom || l.telephone}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePin(activeNote)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium ${
                      activeNote.pinned ? 'text-amber-700' : 'text-gray-700'
                    }`}
                  >
                    <PinIcon className="w-3.5 h-3.5" />
                    <span>{activeNote.pinned ? 'Épinglée' : 'Épingler'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(activeNote.id)}
                    aria-label="Supprimer cette note"
                    className="h-8 w-8 rounded-lg liquid-glass-pill flex items-center justify-center text-gray-400 hover:text-red-600"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                  >
                    {saving ? 'Enregistrement…' : 'Enregistrer'}
                  </button>
                </div>
              </div>

              <input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Titre de la note…"
                aria-label="Titre de la note"
                className="font-display text-[22px] font-medium text-gray-900 bg-transparent outline-none border-b border-slate-900/[0.06] pb-2"
              />

              <textarea
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                placeholder="Écrivez vos remarques sur les essayages, mensurations ou idées de collection…"
                aria-label="Contenu de la note"
                className="flex-1 min-h-[280px] p-4 rounded-2xl liquid-glass-card text-[13.5px] text-gray-800 leading-relaxed outline-none resize-none"
              />
            </form>
          ) : (
            <div className="h-full flex items-center justify-center text-[13px] text-gray-400">
              Créez ou sélectionnez une note.
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={editorOpen} lead={null} onClose={() => setEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
