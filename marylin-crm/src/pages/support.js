import { useEffect, useState } from 'react'
import CrmShell from '../components/CrmShell'
import { CheckIcon, PlusIcon, SupportIcon } from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { authFetch } from '../lib/client-auth'
import { formatRelativeActivity } from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

export default function SupportPage() {
  const teamSession = useTeamSession()
  const isOwner = Boolean(teamSession?.canManageTeam)
  const [tickets, setTickets] = useState([])
  const [counts, setCounts] = useState(null)
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingTicket, setSavingTicket] = useState(false)
  const [savingWhatsapp, setSavingWhatsapp] = useState(false)
  const [supportWhatsappNumber, setSupportWhatsappNumber] = useState('')
  const [whatsappLink, setWhatsappLink] = useState('')
  const [filter, setFilter] = useState('all')
  const [form, setForm] = useState({ subject: '', category: 'Boutique', priority: 'normale', description: '' })
  const [notice, setNotice] = useState('')
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)

  async function loadData() {
    try {
      const [sRes, lRes] = await Promise.all([authFetch('/api/support'), fetch('/api/leads')])
      const supportData = await sRes.json()
      if (!sRes.ok) throw new Error(supportData.error || 'Impossible de charger les demandes.')
      setTickets(supportData.tickets || [])
      setCounts(supportData.counts || null)
      if (isOwner) setSupportWhatsappNumber(supportData.supportWhatsappNumber || '')
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } catch (error) {
      flash(error.message || 'Impossible de charger les demandes de support.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [isOwner])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2600)
  }

  async function handleCreateTicket(e) {
    e.preventDefault()
    if (!form.subject.trim() || savingTicket) return
    const whatsappWindow = window.open('about:blank', '_blank')
    if (whatsappWindow) whatsappWindow.opener = null
    setWhatsappLink('')
    setSavingTicket(true)
    try {
      const res = await authFetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Impossible d’enregistrer la demande.')
      setTickets(data.tickets || [])
      setCounts(data.counts || null)
      setForm({ subject: '', category: 'Boutique', priority: 'normale', description: '' })
      if (data.whatsappUrl) {
        if (whatsappWindow) {
          whatsappWindow.location.href = data.whatsappUrl
        } else {
          setWhatsappLink(data.whatsappUrl)
        }
        flash('Demande enregistrée. Appuyez sur « Envoyer » dans WhatsApp pour la transmettre.')
      } else {
        if (whatsappWindow) whatsappWindow.close()
        flash(isOwner
          ? 'Demande enregistrée. Ajoutez le numéro WhatsApp ci-dessus pour activer le transfert.'
          : 'Demande enregistrée. Le numéro WhatsApp du support n’est pas encore configuré.')
      }
    } catch (error) {
      if (whatsappWindow) whatsappWindow.close()
      flash(error.message || 'Impossible d’enregistrer la demande.')
    } finally {
      setSavingTicket(false)
    }
  }

  async function handleSaveWhatsappNumber(e) {
    e.preventDefault()
    if (savingWhatsapp) return
    setSavingWhatsapp(true)
    try {
      const res = await authFetch('/api/support', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supportWhatsappNumber }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Impossible d’enregistrer le numéro.')
      setSupportWhatsappNumber(data.supportWhatsappNumber || '')
      flash(data.supportWhatsappNumber ? 'Numéro WhatsApp enregistré.' : 'Numéro WhatsApp supprimé.')
    } catch (error) {
      flash(error.message || 'Impossible d’enregistrer le numéro WhatsApp.')
    } finally {
      setSavingWhatsapp(false)
    }
  }

  async function toggleStatus(ticket) {
    const nextStatus = ticket.status === 'resolu' ? 'ouvert' : 'resolu'
    try {
      const res = await authFetch('/api/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ticket.id, status: nextStatus }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Impossible de modifier la demande.')
      setTickets(data.tickets || [])
      setCounts(data.counts || null)
    } catch (error) {
      flash(error.message || 'Impossible de modifier la demande.')
    }
  }

  const visibleTickets = tickets.filter((t) => (filter === 'all' ? true : t.status === filter))

  return (
    <CrmShell
      active="support"
      breadcrumb="Support & Aide"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      <div className="p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold text-slate-900">Support & Guides Boutique</h1>
            <p className="text-[13px] text-slate-500 mt-1">
              Suivi des demandes internes d’équipe, raccourcis clavier et bonnes pratiques showroom.
            </p>
          </div>
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Filtrer les demandes">
            {[
              { key: 'all', label: 'Toutes' },
              { key: 'ouvert', label: 'Ouvertes' },
              { key: 'resolu', label: 'Résolues' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-3 h-8 rounded-lg text-[12.5px] font-medium accordee-transition ${
                  filter === tab.key ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-600 hover:bg-white/45'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Tickets List */}
          <div className="lg:col-span-7 space-y-3">
            {loading ? (
              <div className="py-10 text-[13px] text-slate-400">Chargement…</div>
            ) : visibleTickets.length === 0 ? (
              <div className="p-8 rounded-2xl liquid-glass-card text-center space-y-2">
                <SupportIcon className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-[13px] text-slate-500">Aucune demande dans cette vue.</p>
              </div>
            ) : (
              visibleTickets.map((ticket) => (
                <article key={ticket.id} className="p-4 rounded-2xl liquid-glass-card flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11.5px] text-slate-500">
                      {ticket.category} <span aria-hidden="true">·</span> {ticket.author} <span aria-hidden="true">·</span> {formatRelativeActivity(ticket.created_at)}
                    </div>
                    <h2 className="text-[14px] font-semibold text-slate-900">{ticket.subject}</h2>
                    {ticket.description && (
                      <p className="text-[12.5px] text-slate-600 leading-relaxed">{ticket.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleStatus(ticket)}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-medium shrink-0 border accordee-transition ${
                      ticket.status === 'resolu'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                        : 'liquid-glass-pill text-slate-800 hover:bg-white'
                    }`}
                  >
                    <CheckIcon className="w-3.5 h-3.5" />
                    <span>{ticket.status === 'resolu' ? 'Résolu' : 'Marquer résolu'}</span>
                  </button>
                </article>
              ))
            )}
          </div>

          {/* Right: Create Request + Keyboard Shortcuts */}
          <div className="lg:col-span-5 space-y-4">
            {isOwner && (
              <form onSubmit={handleSaveWhatsappNumber} className="p-5 rounded-2xl liquid-glass-card space-y-3">
                <div>
                  <h2 className="text-[14px] font-semibold text-slate-900">WhatsApp du support</h2>
                  <p className="text-[12px] text-slate-500 mt-1">
                    Ajoutez le numéro avec son indicatif international. Il sera utilisé pour préparer les messages d’assistance.
                  </p>
                </div>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Numéro WhatsApp</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={supportWhatsappNumber}
                    onChange={(e) => setSupportWhatsappNumber(e.target.value)}
                    placeholder="+ indicatif pays et numéro"
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingWhatsapp}
                  className="h-9 px-3 rounded-xl liquid-glass-pill text-slate-800 text-[12.5px] font-medium disabled:opacity-50"
                >
                  {savingWhatsapp ? 'Enregistrement…' : 'Enregistrer le numéro'}
                </button>
              </form>
            )}

            <form onSubmit={handleCreateTicket} className="p-5 rounded-2xl liquid-glass-card space-y-3.5">
              <h2 className="text-[14px] font-semibold text-slate-900">Nouvelle demande d’assistance</h2>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Sujet *</span>
                <input
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Ex. Ajouter tarif livraison Express Lomé"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Catégorie</span>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                  >
                    <option value="Boutique">Boutique</option>
                    <option value="Catalogue">Catalogue</option>
                    <option value="Livraison">Livraison</option>
                    <option value="Automatisations">Automatisations</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Priorité</span>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                  >
                    <option value="normale">Normale</option>
                    <option value="haute">Haute</option>
                    <option value="basse">Basse</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Détails</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Précisez votre besoin ou l’incident rencontré…"
                  className="w-full p-3 rounded-lg liquid-glass-input text-[13px] outline-none resize-none"
                />
              </label>
              <button
                type="submit"
                disabled={savingTicket}
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-xl liquid-glass-btn-primary text-white text-[13px] font-medium disabled:opacity-50"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>{savingTicket ? 'Enregistrement…' : 'Envoyer la demande'}</span>
              </button>
              <p className="text-[11.5px] text-slate-500">
                La demande est enregistrée dans le CRM. WhatsApp s’ouvrira avec un message prêt à envoyer.
              </p>
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-center text-[12px] font-medium text-emerald-700 underline"
                >
                  Ouvrir WhatsApp pour envoyer la demande
                </a>
              )}
            </form>

            <div className="p-5 rounded-2xl liquid-glass-card space-y-2.5 text-[12.5px]">
              <h3 className="font-semibold text-slate-900">Raccourcis clavier rapides</h3>
              <div className="flex items-center justify-between text-slate-600">
                <span>Recherche globale & navigation</span>
                <kbd className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-white/80 border border-white">⌘K</kbd>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Retour rapide à l’accueil</span>
                <kbd className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-white/80 border border-white">⌘Y</kbd>
              </div>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={leadEditorOpen} lead={null} onClose={() => setLeadEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
