import { useEffect, useState } from 'react'
import { CloseIcon, PencilIcon, PlusIcon, TrashIcon } from './Icons'
import { formatCompactCfa, getInitials } from '../lib/crm-metrics'
import {
  AGENT_PERMISSION_OPTIONS,
  DEFAULT_AGENT_PERMISSIONS,
  normalizeMemberPermissions,
} from '../lib/auth-session'
import { authFetch } from '../lib/client-auth'

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  role: '',
  space: 'commercial',
  title: '',
  phone: '',
  email: '',
  location: '',
  workHours: '09:00 – 18:30',
  monthlyTargetCfa: '750000',
  specialties: '',
  bio: '',
  pin: '',
  permissions: [...DEFAULT_AGENT_PERMISSIONS],
}

export default function TeamDirectoryModal({
  open,
  workers = [],
  onClose,
  onSaved,
  onAskAboutWorker,
}) {
  const [editingWorker, setEditingWorker] = useState(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setEditingWorker(null)
      setCreating(false)
      setConfirmDeleteId(null)
      setError('')
    }
  }, [open])

  if (!open) return null

  function startCreate() {
    setEditingWorker(null)
    setCreating(true)
    setConfirmDeleteId(null)
    setError('')
    setForm({
      ...EMPTY_FORM,
      permissions: [...DEFAULT_AGENT_PERMISSIONS],
    })
  }

  function startEdit(worker) {
    const space = worker.space === 'proprietaire' ? 'proprietaire' : 'commercial'
    setCreating(false)
    setEditingWorker(worker)
    setConfirmDeleteId(null)
    setError('')
    setForm({
      firstName: worker.firstName || worker.shortName || '',
      lastName: worker.lastName || '',
      role: worker.role || '',
      space,
      title: worker.title || '',
      phone: worker.phone || '',
      email: worker.email || '',
      location: worker.location || '',
      workHours: worker.workHours || '09:00 – 18:30',
      monthlyTargetCfa: String(worker.monthlyTargetCfa ?? 750000),
      specialties: Array.isArray(worker.specialties) ? worker.specialties.join(', ') : '',
      bio: worker.bio || '',
      pin: '',
      permissions: normalizeMemberPermissions(worker.permissions, space),
    })
  }

  function togglePermission(permKey) {
    setForm((prev) => {
      const current = Array.isArray(prev.permissions) ? prev.permissions : []
      const exists = current.includes(permKey)
      const next = exists ? current.filter((k) => k !== permKey) : [...current, permKey]
      return { ...prev, permissions: next }
    })
  }

  async function handleDelete(worker) {
    setDeletingId(worker.id)
    setError('')
    try {
      const res = await authFetch(`/api/workers?id=${encodeURIComponent(worker.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Suppression impossible.')
      }
      setConfirmDeleteId(null)
      if (onSaved) await onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeletingId(null)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (creating && !/^\d{4}$/.test(String(form.pin || ''))) {
        throw new Error('Le code PIN personnel doit contenir exactement 4 chiffres.')
      }
      if (!creating && form.pin && !/^\d{4}$/.test(String(form.pin || ''))) {
        throw new Error('Le code PIN personnel doit contenir exactement 4 chiffres.')
      }

      const payload = {
        ...form,
        monthlyTargetCfa: Number(form.monthlyTargetCfa) || 0,
        permissions: form.space === 'commercial' ? form.permissions : undefined,
      }
      if (!payload.pin) {
        delete payload.pin
      }
      const isEdit = Boolean(editingWorker)
      const res = await authFetch('/api/workers', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: editingWorker.id, ...payload } : payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Enregistrement impossible.')
      setEditingWorker(null)
      setCreating(false)
      if (onSaved) await onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const showForm = creating || Boolean(editingWorker)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Répertoire de l’équipe et des espaces"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] liquid-glass-modal rounded-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-white/75 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-slate-900">
              Gestion des agents & Accès PIN ({workers.length})
            </h2>
            <p className="text-[12.5px] text-slate-600 mt-0.5">
              Réservé au propriétaire : ajoutez vos agents commerciaux, définissez leur code PIN à 4 chiffres et choisissez les onglets autorisés.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!showForm && (
              <button
                type="button"
                onClick={startCreate}
                data-testid="team-add-agent-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Ajouter un agent</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/70"
              aria-label="Fermer la fenêtre équipe"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 accordee-scroll">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[13px]" role="alert">
              {error}
            </div>
          )}

          {showForm ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
                <h3 className="text-[14px] font-semibold text-slate-900">
                  {editingWorker ? `Modifier la fiche · ${editingWorker.name}` : 'Nouveau collaborateur commercial'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingWorker(null)
                    setCreating(false)
                  }}
                  className="text-[12.5px] font-medium text-slate-600 hover:text-slate-900"
                >
                  Retour à la liste
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block text-[12px] font-medium text-slate-700">
                  Prénom
                  <input
                    type="text"
                    required
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    placeholder="Ex. Fatou"
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  Nom de famille
                  <input
                    type="text"
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    placeholder="Ex. Sow"
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  Espace CRM
                  <select
                    value={form.space}
                    onChange={(e) => setForm({ ...form, space: e.target.value })}
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  >
                    <option value="proprietaire">Espace Propriétaire</option>
                    <option value="commercial">Espace Agent Commercial</option>
                  </select>
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  Fonction / Rôle
                  <input
                    type="text"
                    required
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="Ex. Commerciale Senior Showroom"
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  <div className="flex items-center justify-between">
                    <span>Numéro WhatsApp direct</span>
                    <span className="text-[10.5px] font-normal text-emerald-700">Relances clientes & identification</span>
                  </div>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="Ex. +226 70 20 00 01"
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  E-mail professionnel
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="prenom@entreprise.local"
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  Horaires habituels
                  <input
                    type="text"
                    value={form.workHours}
                    onChange={(e) => setForm({ ...form, workHours: e.target.value })}
                    placeholder="09:00 – 18:30"
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700">
                  Objectif mensuel (CFA)
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={form.monthlyTargetCfa}
                    onChange={(e) => setForm({ ...form, monthlyTargetCfa: e.target.value })}
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num text-slate-900 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-slate-700 sm:col-span-2">
                  {creating
                    ? 'Code PIN personnel (4 chiffres exactement) *'
                    : 'Nouveau code PIN personnel à 4 chiffres (laisser vide pour conserver l’actuel)'}
                  <input
                    type="password"
                    inputMode="numeric"
                    required={creating}
                    pattern="\d{4}"
                    maxLength={4}
                    value={form.pin}
                    onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/[^\d]/g, '').slice(0, 4) })}
                    placeholder={creating ? 'Ex. 4444' : '•••• (optionnel)'}
                    className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num tracking-[0.25em] text-slate-900 outline-none"
                  />
                </label>
              </div>

              {form.space === 'commercial' && (
                <div className="p-3.5 rounded-xl bg-white/55 border border-white/85 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-semibold text-slate-900">
                        Fonctionnalités autorisées pour cet agent
                      </div>
                      <p className="text-[11.5px] text-slate-600">
                        Seules les sections cochées apparaîtront dans son menu personnel.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            permissions: AGENT_PERMISSION_OPTIONS.map((opt) => opt.key),
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-white/80 text-slate-700 hover:text-slate-950 border border-slate-200/70"
                      >
                        Tout activer
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            permissions: [...DEFAULT_AGENT_PERMISSIONS],
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-white/80 text-slate-700 hover:text-slate-950 border border-slate-200/70"
                      >
                        Standard
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {AGENT_PERMISSION_OPTIONS.map((opt) => {
                      const checked = (form.permissions || []).includes(opt.key)
                      return (
                        <label
                          key={opt.key}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-[12px] cursor-pointer accordee-transition ${
                            checked
                              ? 'bg-emerald-50/75 border-emerald-300/80 text-slate-900 font-medium'
                              : 'bg-white/60 border-white/80 text-slate-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePermission(opt.key)}
                            className="w-3.5 h-3.5 accent-emerald-600 shrink-0"
                          />
                          <span className="truncate">{opt.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}

              <label className="block text-[12px] font-medium text-slate-700">
                Zone / Titre opérationnel
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Showroom & Vente Directe WhatsApp"
                  className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                />
              </label>

              <label className="block text-[12px] font-medium text-slate-700">
                Spécialités (séparées par des virgules)
                <input
                  type="text"
                  value={form.specialties}
                  onChange={(e) => setForm({ ...form, specialties: e.target.value })}
                  placeholder="Essayages showroom, WhatsApp Direct, Relances"
                  className="mt-1 w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none"
                />
              </label>

              <label className="block text-[12px] font-medium text-slate-700">
                Profil & responsabilités pour l’agent IA
                <textarea
                  rows={3}
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Décrivez ses missions principales, priorités et zone d'intervention…"
                  className="mt-1 w-full p-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 outline-none resize-none"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingWorker(null)
                    setCreating(false)
                  }}
                  className="h-9 px-4 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-700 hover:text-slate-950"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium disabled:opacity-60"
                >
                  {saving ? 'Enregistrement…' : editingWorker ? 'Enregistrer la fiche' : 'Ajouter à l’équipe'}
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {workers.map((worker) => {
                const isAgent = worker.space !== 'proprietaire'
                const permCount = Array.isArray(worker.permissions) ? worker.permissions.length : 0
                const confirmingDelete = confirmDeleteId === worker.id
                return (
                  <div
                    key={worker.id}
                    className="p-4 rounded-xl liquid-glass-card flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-[13px] font-semibold text-slate-900 shrink-0 border border-white shadow-sm"
                            style={{ background: worker.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #BBF7D0 100%)' }}
                          >
                            {getInitials(worker.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-slate-900 truncate">
                              {worker.name}
                            </div>
                            <div className="text-[12px] text-slate-600 truncate">
                              {worker.role} · {worker.spaceLabel}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(worker)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/75 shrink-0"
                            aria-label={`Modifier ${worker.name}`}
                            title="Modifier la fiche, les accès et le code PIN"
                          >
                            <PencilIcon className="w-3.5 h-3.5" />
                          </button>
                          {isAgent && !confirmingDelete && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(worker.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50/75 shrink-0"
                              aria-label={`Supprimer ${worker.name}`}
                              title="Retirer cet agent"
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {confirmingDelete && (
                        <div className="mt-2.5 p-2.5 rounded-lg bg-red-50/90 border border-red-200 flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="text-red-800 font-medium">Retirer {worker.firstName || worker.name} ?</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-white text-slate-700 border border-slate-200 font-medium"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === worker.id}
                              onClick={() => handleDelete(worker)}
                              className="px-2 py-1 rounded bg-red-600 text-white font-medium disabled:opacity-60"
                            >
                              {deletingId === worker.id ? 'Suppression…' : 'Confirmer'}
                            </button>
                          </div>
                        </div>
                      )}

                      <p className="mt-2.5 text-[12px] text-slate-700 leading-relaxed line-clamp-2">
                        {worker.bio}
                      </p>

                      <div className="mt-2.5 text-[11.5px] text-slate-600 space-y-1">
                        <div className="flex items-center gap-1.5 truncate">
                          {worker.phone ? (
                            <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              WhatsApp : {worker.phone}
                            </span>
                          ) : (
                            <span className="text-slate-400">Aucun numéro WhatsApp</span>
                          )}
                          {worker.email && <span className="text-slate-400">· {worker.email}</span>}
                        </div>
                        <div className="truncate">
                          {[worker.location, worker.workHours || '09:00 – 18:30'].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
                      <span className="text-slate-700 whitespace-nowrap">
                        <strong className="font-semibold text-slate-900">{worker.openCount ?? 0}</strong> ouverts ·{' '}
                        <strong className="font-semibold text-slate-900">{formatCompactCfa(worker.pipelineTotal ?? 0)}</strong>
                        {worker.overdueCount > 0 && (
                          <span className="text-amber-700 font-medium"> · {worker.overdueCount} rel.</span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="h-7 px-2.5 rounded-lg bg-white/75 border border-white text-[11px] font-medium text-slate-700 inline-flex items-center">
                          {isAgent ? `${permCount} accès · PIN 4c` : 'Accès complet · PIN 4c'}
                        </span>
                        {onAskAboutWorker && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              onAskAboutWorker(worker)
                            }}
                            className="h-7 px-2.5 rounded-lg liquid-glass-btn-primary text-white text-[11.5px] font-medium whitespace-nowrap"
                          >
                            Briefing CRM
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
