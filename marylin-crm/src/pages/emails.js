import { useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import {
  ArchiveIcon,
  EmailsIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  StarIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { ListSkeleton } from '../components/LiquidSkeleton'
import { filterEmails, getAvatarGradient, getInitials } from '../lib/crm-metrics'

export default function EmailsPage() {
  const [emails, setEmails] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [folder, setFolder] = useState('inbox')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyBody, setReplyBody] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)
  const [composeForm, setComposeForm] = useState({ to_email: '', subject: '', body: '', lead_id: '' })
  const [editorOpen, setEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')

  async function loadData() {
    try {
      const [emailRes, leadsRes] = await Promise.all([fetch('/api/emails'), fetch('/api/leads')])
      if (emailRes.ok) {
        const data = await emailRes.json()
        setEmails(data.emails || [])
        setCounts(data.counts || null)
        if (!selectedId && data.emails?.length) setSelectedId(data.emails[0].id)
      }
      if (leadsRes.ok) setLeads((await leadsRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const visibleEmails = useMemo(
    () => filterEmails(emails, { folder, search }),
    [emails, folder, search]
  )

  const activeEmail = visibleEmails.find((e) => e.id === selectedId) || visibleEmails[0] || null

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2800)
  }

  async function patchEmail(id, updates, msg) {
    const res = await fetch('/api/emails', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...updates }),
    })
    if (res.ok) {
      const data = await res.json()
      setEmails(data.emails || [])
      setCounts(data.counts || null)
      if (msg) flash(msg)
    }
  }

  async function handleReplySubmit(e) {
    e.preventDefault()
    if (!activeEmail || !replyBody.trim()) return
    await patchEmail(activeEmail.id, { replyBody }, 'Réponse envoyée.')
    setReplyBody('')
    setReplyOpen(false)
  }

  async function handleComposeSubmit(e, targetFolder = 'sent') {
    e.preventDefault()
    if (!composeForm.to_email.trim() || !composeForm.subject.trim() || !composeForm.body.trim()) return
    const res = await fetch('/api/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...composeForm, folder: targetFolder }),
    })
    if (res.ok) {
      const data = await res.json()
      setEmails(data.emails || [])
      setCounts(data.counts || null)
      setComposeOpen(false)
      setComposeForm({ to_email: '', subject: '', body: '', lead_id: '' })
      setFolder(targetFolder)
      setSelectedId(data.email.id)
      flash(targetFolder === 'drafts' ? 'Brouillon enregistré.' : 'E-mail envoyé.')
    }
  }

  const folders = [
    { key: 'inbox', label: 'Boîte de réception', count: emails.filter((e) => e.folder === 'inbox').length },
    { key: 'starred', label: 'Favoris', count: emails.filter((e) => e.starred && e.folder !== 'archive').length },
    { key: 'sent', label: 'Envoyés', count: emails.filter((e) => e.folder === 'sent').length },
    { key: 'drafts', label: 'Brouillons', count: emails.filter((e) => e.folder === 'drafts').length },
    { key: 'archive', label: 'Archives', count: emails.filter((e) => e.folder === 'archive').length },
  ]

  return (
    <CrmShell
      active="emails"
      breadcrumb="E-mails"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
    >
      {/* Folder Tabs + New Email CTA */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Dossiers e-mails">
          {folders.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={folder === item.key}
              onClick={() => setFolder(item.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                folder === item.key ? 'bg-white/90 text-gray-900 shadow-sm' : 'text-gray-600 hover:bg-white/50'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono-num text-[11.5px] text-gray-400">{item.count}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white/90 whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Nouvel e-mail</span>
        </button>
      </div>

      {/* Split View */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Email Thread List */}
        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] flex flex-col">
          <div className="p-2.5 border-b border-slate-900/[0.05]">
            <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input">
              <SearchIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un objet ou contact…"
                className="w-full text-[12.5px] text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
              />
            </label>
          </div>

          <div className="flex-1 overflow-y-auto accordee-scroll divide-y divide-slate-900/[0.04]">
            {loading ? (
              <ListSkeleton rows={5} label="Chargement des e-mails" />
            ) : visibleEmails.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <EmailsIcon className="w-7 h-7 text-gray-300 mx-auto" />
                <p className="text-[13px] text-gray-500">Aucun e-mail dans ce dossier.</p>
              </div>
            ) : (
              visibleEmails.map((email) => {
                const isSelected = activeEmail?.id === email.id
                return (
                  <div
                    key={email.id}
                    className={`px-4 py-3.5 flex items-start gap-2.5 accordee-transition ${
                      isSelected ? 'bg-white/80' : 'hover:bg-white/45'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => patchEmail(email.id, { starred: !email.starred })}
                      aria-label={email.starred ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                      className={`mt-0.5 p-1 rounded hover:bg-white/70 shrink-0 ${
                        email.starred ? 'text-amber-500' : 'text-gray-300 hover:text-gray-500'
                      }`}
                    >
                      <StarIcon className="w-4 h-4" filled={email.starred} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(email.id)
                        setReplyOpen(false)
                        if (email.unread) patchEmail(email.id, { unread: false })
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[13px] truncate ${email.unread ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                          {email.from_name}
                        </span>
                        <span className="text-[11px] text-gray-400 shrink-0">{email.date_label}</span>
                      </div>
                      <div className={`text-[12.5px] truncate mt-0.5 ${email.unread ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
                        {email.subject}
                      </div>
                      <p className="text-[12px] text-gray-500 truncate mt-0.5">{email.preview}</p>
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Email Reader + Reply */}
        <div className="lg:col-span-7 p-5 md:p-7 overflow-y-auto accordee-scroll bg-white/25">
          {activeEmail ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-[18px] font-semibold text-gray-900">{activeEmail.subject}</h2>
                  <div className="text-[12px] text-gray-500">
                    De {activeEmail.from_name} ({activeEmail.from_email}) · À {activeEmail.to_email}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReplyOpen((v) => !v)}
                    className="h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                  >
                    Répondre
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchEmail(
                        activeEmail.id,
                        { folder: activeEmail.folder === 'archive' ? 'inbox' : 'archive' },
                        activeEmail.folder === 'archive' ? 'E-mail déplacé en réception.' : 'E-mail archivé.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-700"
                  >
                    <ArchiveIcon className="w-3.5 h-3.5" />
                    <span>{activeEmail.folder === 'archive' ? 'Désarchiver' : 'Archiver'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {activeEmail.messages.map((msg) => (
                  <article key={msg.id} className="p-4 rounded-2xl liquid-glass-card space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[10.5px] font-semibold text-gray-900"
                          style={{ background: getAvatarGradient(msg.author) }}
                        >
                          {getInitials(msg.author)}
                        </span>
                        <div>
                          <div className="text-[13px] font-semibold text-gray-900">{msg.author}</div>
                          <div className="text-[11px] text-gray-400">{msg.email}</div>
                        </div>
                      </div>
                      <span className="text-[11.5px] text-gray-400">{msg.date}</span>
                    </div>
                    <div className="text-[13.5px] text-gray-700 whitespace-pre-line leading-relaxed pt-1 border-t border-white/70">
                      {msg.body}
                    </div>
                  </article>
                ))}
              </div>

              {replyOpen && (
                <form onSubmit={handleReplySubmit} className="p-4 rounded-2xl liquid-glass-card space-y-3">
                  <div className="text-[12px] font-medium text-gray-700">
                    Réponse à {activeEmail.from_email}
                  </div>
                  <textarea
                    rows={4}
                    autoFocus
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Rédigez votre réponse…"
                    className="w-full p-3 rounded-xl liquid-glass-input text-[13px] text-gray-900 outline-none resize-y"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReplyOpen(false)}
                      className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-700"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                    >
                      <SendIcon className="w-3.5 h-3.5" />
                      <span>Envoyer la réponse</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-[13px] text-gray-400">
              Sélectionnez un e-mail pour le lire.
            </div>
          )}
        </div>
      </div>

      {/* Compose Email Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Nouvel e-mail"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setComposeOpen(false)
          }}
        >
          <form onSubmit={(e) => handleComposeSubmit(e, 'sent')} className="w-full max-w-lg liquid-glass-modal rounded-2xl p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-gray-900">Nouvel e-mail commercial</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Client CRM (optionnel)</span>
                <select
                  value={composeForm.lead_id}
                  onChange={(e) => {
                    const selected = leads.find((l) => String(l.id) === e.target.value)
                    setComposeForm({
                      ...composeForm,
                      lead_id: e.target.value,
                      to_email: selected?.email || composeForm.to_email,
                    })
                  }}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  <option value="">Choisir un prospect…</option>
                  {leads.filter((l) => l.email).map((l) => (
                    <option key={l.id} value={l.id}>{l.nom} ({l.email})</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Destinataire *</span>
                <input
                  type="email"
                  required
                  value={composeForm.to_email}
                  onChange={(e) => setComposeForm({ ...composeForm, to_email: e.target.value })}
                  placeholder="cliente@exemple.com"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Objet *</span>
              <input
                required
                value={composeForm.subject}
                onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
                placeholder="Ex. Confirmation de votre essayage"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Message *</span>
              <textarea
                required
                rows={5}
                value={composeForm.body}
                onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })}
                placeholder="Bonjour…"
                className="w-full p-3 rounded-lg liquid-glass-input text-[13px] outline-none resize-y"
              />
            </label>
            <div className="flex justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={(e) => handleComposeSubmit(e, 'drafts')}
                className="h-9 px-3.5 rounded-lg liquid-glass-pill text-[12.5px] font-medium text-gray-700"
              >
                Enregistrer brouillon
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-gray-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium"
                >
                  Envoyer
                </button>
              </div>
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
