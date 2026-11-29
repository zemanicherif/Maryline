import { useEffect, useState } from 'react'
import { CheckIcon, CloseIcon, WhatsappIcon } from './Icons'
import WhatsappFollowUpModal from './WhatsappFollowUpModal'
import {
  SOURCES,
  STAGE_PROBABILITIES,
  STAGES,
  formatCfa,
  formatRelativeActivity,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  getStageMeta,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

export const EMPTY_LEAD = {
  nom: '',
  telephone: '',
  email: '',
  source: 'whatsapp',
  statut: 'nouveau',
  montant_potentiel: '',
  probabilite: 10,
  date_cloture_prevue: '',
  prochaine_action: '',
  produit: '',
  variante: '',
  ville: '',
  pays: '',
  responsable: '',
  prochaine_relance: '',
  notes: '',
  raison_perte: '',
}

export function LeadEditorModal({ open, lead, onClose, onSaved }) {
  const teamSession = useTeamSession()
  const defaultResponsable =
    teamSession?.activeMember?.firstName ||
    teamSession?.activeMember?.shortName ||
    teamSession?.boutiqueName ||
    ''
  const [form, setForm] = useState(EMPTY_LEAD)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    if (lead) {
      setForm({
        ...EMPTY_LEAD,
        ...lead,
        montant_potentiel: lead.montant_potentiel ?? '',
        probabilite: lead.probabilite ?? STAGE_PROBABILITIES[lead.statut] ?? 10,
        date_cloture_prevue: lead.date_cloture_prevue ? lead.date_cloture_prevue.slice(0, 10) : '',
        prochaine_relance: lead.prochaine_relance ? lead.prochaine_relance.slice(0, 10) : '',
      })
    } else {
      setForm({ ...EMPTY_LEAD, responsable: defaultResponsable })
    }
  }, [open, lead, defaultResponsable])

  if (!open) return null

  const canSubmit = Boolean(form.telephone.trim() || form.email.trim())

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) {
      setError('Un téléphone ou une adresse e-mail est requis.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await fetch(lead ? `/api/leads/${lead.id}` : '/api/leads', {
        method: lead ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          montant_potentiel: Number(form.montant_potentiel) || 0,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'La sauvegarde a échoué.')
      await onSaved(Boolean(lead))
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lead ? 'Modifier le prospect' : 'Nouveau prospect'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto liquid-glass-modal rounded-2xl accordee-scroll"
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-white/75">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              {lead ? 'Fiche prospect' : 'Nouvelle demande'}
            </div>
            <h2 className="text-[17px] font-semibold text-slate-900 mt-0.5">
              {lead ? (lead.nom || 'Modifier le prospect') : 'Ajouter un prospect'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/60 accordee-transition"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[12.5px]" role="alert">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Nom du client</span>
              <input
                value={form.nom}
                onChange={(e) => setForm({ ...form, nom: e.target.value })}
                placeholder="Ex. Aminata Diallo"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Téléphone / WhatsApp *</span>
              <input
                value={form.telephone}
                onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                placeholder="+221 77…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">E-mail</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="cliente@exemple.com"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Source</span>
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              >
                {SOURCES.map((source) => (
                  <option key={source.value} value={source.value}>{source.label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Étape de vente</span>
              <select
                value={form.statut}
                onChange={(e) =>
                  setForm({
                    ...form,
                    statut: e.target.value,
                    probabilite: STAGE_PROBABILITIES[e.target.value] ?? form.probabilite,
                  })
                }
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              >
                {STAGES.map((stage) => (
                  <option key={stage.value} value={stage.value}>{stage.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Montant (CFA)</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={form.montant_potentiel}
                  onChange={(e) => setForm({ ...form, montant_potentiel: e.target.value })}
                  placeholder="0"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num text-slate-900 focus:border-white outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Probabilité (%)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="5"
                  value={form.probabilite}
                  onChange={(e) => setForm({ ...form, probabilite: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num text-slate-900 focus:border-white outline-none"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Article / catégorie</span>
              <input
                value={form.produit}
                onChange={(e) => setForm({ ...form, produit: e.target.value })}
                placeholder="Ex. Robe en lin, sac…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Taille / couleur</span>
              <input
                value={form.variante}
                onChange={(e) => setForm({ ...form, variante: e.target.value })}
                placeholder="Ex. M · bleu"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Prochaine action</span>
              <input
                value={form.prochaine_action}
                onChange={(e) => setForm({ ...form, prochaine_action: e.target.value })}
                placeholder="Ex. Confirmer la taille"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Responsable</span>
              <input
                value={form.responsable}
                onChange={(e) => setForm({ ...form, responsable: e.target.value })}
                placeholder="Ex. Mariam, Koffi…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Commande prévue</span>
              <input
                type="date"
                value={form.date_cloture_prevue || ''}
                onChange={(e) => setForm({ ...form, date_cloture_prevue: e.target.value })}
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Prochaine relance</span>
              <input
                type="date"
                value={form.prochaine_relance || ''}
                onChange={(e) => setForm({ ...form, prochaine_relance: e.target.value })}
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Ville</span>
              <input
                value={form.ville}
                onChange={(e) => setForm({ ...form, ville: e.target.value })}
                placeholder="Dakar, Abidjan…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Pays</span>
              <input
                value={form.pays}
                onChange={(e) => setForm({ ...form, pays: e.target.value })}
                placeholder="Sénégal, Côte d’Ivoire…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
          </div>

          {form.statut === 'perdu' && (
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Motif de perte</span>
              <input
                value={form.raison_perte}
                onChange={(e) => setForm({ ...form, raison_perte: e.target.value })}
                placeholder="Ex. Taille indisponible"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-gray-700">Notes</span>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Préférences, mensurations ou prochaine étape…"
              className="w-full p-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none resize-y"
            />
          </label>

          {!canSubmit && (
            <p className="text-[12px] text-amber-700">
              Renseignez un numéro de téléphone ou une adresse e-mail pour enregistrer la fiche.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-white/75 bg-white/30">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-slate-800 hover:bg-white/90 accordee-transition"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving || !canSubmit}
            className="h-9 px-4 rounded-lg liquid-glass-btn-primary disabled:opacity-45 text-white text-[13px] font-medium accordee-transition"
          >
            {saving ? 'Enregistrement…' : lead ? 'Enregistrer' : 'Créer le prospect'}
          </button>
        </div>
      </form>
    </div>
  )
}

export function LeadDetailDrawer({ lead, onClose, onEdit, onQuickUpdate, onDelete }) {
  const [busy, setBusy] = useState(false)
  const [whatsappOpen, setWhatsappOpen] = useState(false)

  if (!lead) return null

  const stage = getStageMeta(lead.statut)
  const source = getSourceMeta(lead.source)

  async function handleStageChange(newStage) {
    setBusy(true)
    try {
      await onQuickUpdate(lead.id, { statut: newStage })
    } finally {
      setBusy(false)
    }
  }

  async function handleMarkContacted() {
    setBusy(true)
    try {
      await onQuickUpdate(lead.id, { touchContact: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/20 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Détails de ${lead.nom || 'ce prospect'}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside className="w-full max-w-md liquid-glass-modal h-full border-l border-white/80 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12.5px] text-slate-500 truncate">
            <span>Prospects</span>
            <span className="text-slate-400">/</span>
            <span className="font-medium text-slate-900 truncate">{lead.nom || 'Sans nom'}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(lead)}
              className="h-8 px-3 rounded-lg liquid-glass-pill text-[12.5px] font-medium text-slate-800 hover:bg-white/90 accordee-transition"
            >
              Modifier
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/60 accordee-transition"
              aria-label="Fermer le panneau"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 accordee-scroll">
          {/* Header Identity */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-11 h-11 rounded-xl flex items-center justify-center text-[14px] font-semibold text-gray-900 shrink-0 border border-black/5"
                style={{ background: getAvatarGradient(lead.nom || lead.telephone) }}
              >
                {getInitials(lead.nom, lead.telephone)}
              </span>
              <div className="min-w-0">
                <h2 className="text-[18px] font-semibold text-gray-900 truncate">
                  {lead.nom || 'Nom à compléter'}
                </h2>
                <div className="text-[12.5px] text-gray-500 mt-0.5 truncate">
                  {source.label} · {lead.produit || 'Article à préciser'}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[16px] font-semibold font-mono-num text-gray-900">
                {formatCfa(lead.montant_potentiel)}
              </div>
              <div className="text-[11.5px] font-mono-num text-gray-500">
                {lead.probabilite ?? stage.prob}% probabilité
              </div>
            </div>
          </div>

          {/* Quick Stage Switcher */}
          <div>
            <div className="text-[11.5px] font-medium text-gray-500 mb-2">Étape du pipeline</div>
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((item) => {
                const selected = item.value === lead.statut
                return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={busy}
                    onClick={() => handleStageChange(item.value)}
                    className={`px-2.5 py-1.5 rounded-lg text-[12px] font-medium accordee-transition ${
                      selected
                        ? 'liquid-glass-btn-primary text-white'
                        : 'liquid-glass-pill text-slate-700 hover:text-slate-950 hover:bg-white/90'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 1-Click Follow-Up Action */}
          <div className="p-3.5 rounded-xl liquid-glass-card space-y-2.5">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-slate-900">Prochaine action</div>
              <div className="text-[12.5px] text-slate-700 truncate mt-0.5">
                {lead.prochaine_action || 'Reprendre contact avec la cliente'}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-0.5">
                Dernier contact : {formatRelativeActivity(lead.dernier_contact || lead.date_creation)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setWhatsappOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold shadow-sm shrink-0 accordee-transition"
              >
                <WhatsappIcon className="w-3.5 h-3.5" />
                <span>Relance WhatsApp</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleMarkContacted}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill hover:bg-white/90 text-[12px] font-medium text-slate-800 shrink-0 accordee-transition"
              >
                <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span>Marquer relancé</span>
              </button>
            </div>
          </div>

          {/* Structured Key/Value Details */}
          <div className="border-t border-white/75 pt-4">
            <div className="text-[12px] font-semibold text-slate-900 mb-3">Informations détaillées</div>
            <dl className="divide-y divide-white/60 text-[13px]">
              {[
                ['Téléphone', lead.telephone || '—'],
                ['E-mail', lead.email || '—'],
                ['Article & variante', [lead.produit, lead.variante].filter(Boolean).join(' · ') || '—'],
                ['Localisation', [lead.ville, lead.pays].filter(Boolean).join(', ') || '—'],
                ['Responsable', lead.responsable || 'À attribuer'],
                ['Commande prévue', formatShortDate(lead.date_cloture_prevue)],
                ['Prochaine relance', formatShortDate(lead.prochaine_relance)],
              ].map(([label, value]) => (
                <div key={label} className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="text-gray-900 font-medium text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Notes */}
          <div className="border-t border-white/75 pt-4">
            <div className="text-[12px] font-semibold text-slate-900 mb-1.5">Notes commerciales</div>
            <p className="text-[13px] text-slate-600 leading-relaxed whitespace-pre-wrap">
              {lead.notes || 'Aucune note enregistrée pour ce prospect.'}
            </p>
          </div>

          {!lead.demo && (
            <div className="border-t border-white/75 pt-4">
              <button
                type="button"
                onClick={() => onDelete(lead)}
                className="text-[12.5px] font-medium text-red-600 hover:text-red-700"
              >
                Supprimer ce prospect
              </button>
            </div>
          )}
        </div>
      </aside>

      {whatsappOpen && (
        <WhatsappFollowUpModal
          lead={lead}
          onClose={() => setWhatsappOpen(false)}
          onMarkFollowedUp={handleMarkContacted}
        />
      )}
    </div>
  )
}
