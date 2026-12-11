import { useEffect, useState } from 'react'
import { CheckIcon, CloseIcon, PlusIcon, TrashIcon, WhatsappIcon } from './Icons'
import WhatsappFollowUpModal from './WhatsappFollowUpModal'
import { authFetch } from '../lib/client-auth'
import {
  BUYING_PROFILES,
  SOURCES,
  STAGE_PROBABILITIES,
  STAGES,
  STYLE_CATEGORIES,
  computeCustomerLoyalty,
  formatCfa,
  formatCompactCfa,
  formatRelativeActivity,
  formatShortDate,
  getAvatarGradient,
  getBuyingProfileMeta,
  getInitials,
  getSourceMeta,
  getStageMeta,
  getStyleCategoryMeta,
  normalizeStyleProfile,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

export const EMPTY_STYLE_PROFILE = {
  top_size: '',
  bottom_size: '',
  shoe_size: '',
  favorite_colors: '',
  style: '',
  avg_budget: '',
}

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
  buying_profile: '',
  style_profile: EMPTY_STYLE_PROFILE,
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
      const sp = normalizeStyleProfile(lead.style_profile)
      setForm({
        ...EMPTY_LEAD,
        ...lead,
        montant_potentiel: lead.montant_potentiel ?? '',
        probabilite: lead.probabilite ?? STAGE_PROBABILITIES[lead.statut] ?? 10,
        date_cloture_prevue: lead.date_cloture_prevue ? lead.date_cloture_prevue.slice(0, 10) : '',
        prochaine_relance: lead.prochaine_relance ? lead.prochaine_relance.slice(0, 10) : '',
        buying_profile: lead.buying_profile || '',
        style_profile: {
          ...EMPTY_STYLE_PROFILE,
          ...sp,
          avg_budget: sp.avg_budget > 0 ? String(sp.avg_budget) : '',
        },
      })
    } else {
      setForm({
        ...EMPTY_LEAD,
        responsable: defaultResponsable,
        style_profile: { ...EMPTY_STYLE_PROFILE },
      })
    }
  }, [open, lead, defaultResponsable])

  if (!open) return null

  const canSubmit = Boolean(form.telephone.trim() || form.email.trim())

  function updateStyleField(key, value) {
    setForm((prev) => ({
      ...prev,
      style_profile: {
        ...(prev.style_profile || EMPTY_STYLE_PROFILE),
        [key]: value,
      },
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) {
      setError('Un téléphone ou une adresse e-mail est requis.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await authFetch(lead ? `/api/leads/${lead.id}` : '/api/leads', {
        method: lead ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          montant_potentiel: Number(form.montant_potentiel) || 0,
          buying_profile: form.buying_profile || '',
          style_profile: {
            ...(form.style_profile || {}),
            avg_budget: Number(form.style_profile?.avg_budget) || 0,
          },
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
              {lead ? 'Fiche client & prospect' : 'Nouvelle demande'}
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
                placeholder="+226 70…"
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
                placeholder="Ouagadougou, Abidjan…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-gray-700">Pays</span>
              <input
                value={form.pays}
                onChange={(e) => setForm({ ...form, pays: e.target.value })}
                placeholder="Burkina Faso, Côte d’Ivoire…"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
              />
            </label>
          </div>

          {/* Style & Buying Profile Section (Personal Shopper) */}
          <div className="border-t border-white/75 pt-4 space-y-3">
            <div>
              <div className="text-[12.5px] font-semibold text-slate-900">
                Profil d’achat & Carnet de style (Personal Shopper)
              </div>
              <p className="text-[11.5px] text-slate-500 mt-0.5">
                Utilisé automatiquement lors des nouveaux arrivages pour suggérer les clients compatibles.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Profil d’achat</span>
                <select
                  value={form.buying_profile || ''}
                  onChange={(e) => setForm({ ...form, buying_profile: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
                >
                  <option value="">À préciser…</option>
                  {BUYING_PROFILES.map((bp) => (
                    <option key={bp.value} value={bp.value}>{bp.label}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Style dominant</span>
                <select
                  value={form.style_profile?.style || ''}
                  onChange={(e) => updateStyleField('style', e.target.value)}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
                >
                  <option value="">À préciser…</option>
                  {STYLE_CATEGORIES.map((sc) => (
                    <option key={sc.value} value={sc.value}>{sc.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Taille haut</span>
                <input
                  value={form.style_profile?.top_size || ''}
                  onChange={(e) => updateStyleField('top_size', e.target.value)}
                  placeholder="S, M, L…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Taille bas</span>
                <input
                  value={form.style_profile?.bottom_size || ''}
                  onChange={(e) => updateStyleField('bottom_size', e.target.value)}
                  placeholder="38, 40, M…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Pointure</span>
                <input
                  value={form.style_profile?.shoe_size || ''}
                  onChange={(e) => updateStyleField('shoe_size', e.target.value)}
                  placeholder="41, 42…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Couleurs préférées</span>
                <input
                  value={form.style_profile?.favorite_colors || ''}
                  onChange={(e) => updateStyleField('favorite_colors', e.target.value)}
                  placeholder="Écru, Marine, Sauge…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] text-slate-900 focus:border-white outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-gray-700">Budget moyen (CFA)</span>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={form.style_profile?.avg_budget || ''}
                  onChange={(e) => updateStyleField('avg_budget', e.target.value)}
                  placeholder="65000"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num text-slate-900 focus:border-white outline-none"
                />
              </label>
            </div>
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

export function LeadDetailDrawer({
  lead,
  orders = [],
  onClose,
  onEdit,
  onQuickUpdate,
  onDelete,
  onLeadUpdated,
}) {
  const [liveLead, setLiveLead] = useState(lead)
  const [busy, setBusy] = useState(false)
  const [whatsappOpen, setWhatsappOpen] = useState(false)

  const [perkOpen, setPerkOpen] = useState(false)
  const [perkType, setPerkType] = useState('cadeau')
  const [perkLabel, setPerkLabel] = useState('')
  const [perkValue, setPerkValue] = useState('')
  const [perkNote, setPerkNote] = useState('')
  const [perkError, setPerkError] = useState('')
  const [perkSaving, setPerkSaving] = useState(false)

  useEffect(() => {
    setLiveLead(lead)
    setPerkOpen(false)
    setPerkLabel('')
    setPerkValue('')
    setPerkNote('')
    setPerkError('')
  }, [lead])

  if (!liveLead) return null

  const stage = getStageMeta(liveLead.statut)
  const source = getSourceMeta(liveLead.source)
  const loyalty = computeCustomerLoyalty(liveLead, orders)
  const buyingProfile = getBuyingProfileMeta(liveLead.buying_profile)
  const styleProfile = normalizeStyleProfile(liveLead.style_profile)
  const styleCategory = getStyleCategoryMeta(styleProfile.style)

  const tierColor =
    loyalty.tier === 'vip'
      ? 'text-amber-800 bg-amber-50 border-amber-200/80'
      : loyalty.tier === 'regulier'
        ? 'text-emerald-800 bg-emerald-50 border-emerald-200/80'
        : 'text-slate-700 bg-white/75 border-slate-200/80'

  const sizeParts = [
    styleProfile.top_size ? `Haut ${styleProfile.top_size}` : '',
    styleProfile.bottom_size ? `Bas ${styleProfile.bottom_size}` : '',
    styleProfile.shoe_size ? `Pointure ${styleProfile.shoe_size}` : '',
  ].filter(Boolean)

  async function handleStageChange(newStage) {
    setBusy(true)
    try {
      await onQuickUpdate(liveLead.id, { statut: newStage })
    } finally {
      setBusy(false)
    }
  }

  async function handleMarkContacted() {
    setBusy(true)
    try {
      await onQuickUpdate(liveLead.id, { touchContact: true })
    } finally {
      setBusy(false)
    }
  }

  async function handleAddPerk(event) {
    event.preventDefault()
    if (!perkLabel.trim() || perkSaving) {
      setPerkError('Indiquez le cadeau offert ou le motif de remise.')
      return
    }
    setPerkSaving(true)
    setPerkError('')
    try {
      const res = await authFetch(`/api/leads/${liveLead.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perkAction: 'add',
          type: perkType,
          label: perkLabel.trim(),
          value_cfa: Number(perkValue) || 0,
          note: perkNote.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Impossible d’enregistrer cet avantage.')
      }
      if (data.lead) {
        setLiveLead(data.lead)
        if (onLeadUpdated) onLeadUpdated(data.lead)
      }
      setPerkLabel('')
      setPerkValue('')
      setPerkNote('')
      setPerkOpen(false)
    } catch (err) {
      setPerkError(err.message)
    } finally {
      setPerkSaving(false)
    }
  }

  async function handleDeletePerk(perkId) {
    if (!perkId || perkSaving) return
    setPerkSaving(true)
    setPerkError('')
    try {
      const res = await authFetch(`/api/leads/${liveLead.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perkAction: 'remove',
          perkId,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.lead) {
        setLiveLead(data.lead)
        if (onLeadUpdated) onLeadUpdated(data.lead)
      }
    } finally {
      setPerkSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/20 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Détails de ${liveLead.nom || 'ce prospect'}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside className="w-full max-w-md liquid-glass-modal h-full border-l border-white/80 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12.5px] text-slate-500 truncate">
            <span>Clients</span>
            <span className="text-slate-400">/</span>
            <span className="font-medium text-slate-900 truncate">{liveLead.nom || 'Sans nom'}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(liveLead)}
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5 accordee-scroll">
          {/* Header Identity */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-11 h-11 rounded-xl flex items-center justify-center text-[14px] font-semibold text-gray-900 shrink-0 border border-black/5"
                style={{ background: getAvatarGradient(liveLead.nom || liveLead.telephone) }}
              >
                {getInitials(liveLead.nom, liveLead.telephone)}
              </span>
              <div className="min-w-0">
                <h2 className="text-[18px] font-semibold text-gray-900 truncate">
                  {liveLead.nom || 'Nom à compléter'}
                </h2>
                <div className="text-[12.5px] text-gray-500 mt-0.5 truncate">
                  {source.label} · {liveLead.produit || 'Article à préciser'}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[16px] font-semibold font-mono-num text-gray-900">
                {formatCfa(liveLead.montant_potentiel)}
              </div>
              <div className="text-[11.5px] font-mono-num text-gray-500">
                {liveLead.probabilite ?? stage.prob}% probabilité
              </div>
            </div>
          </div>

          {/* Loyalty Tier & VIP Progress */}
          <div className="p-3.5 rounded-xl bg-white/55 border border-white/85 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11.5px] font-semibold ${tierColor}`}>
                {loyalty.tierMeta.label}
              </span>
              <span className="text-[12px] font-mono-num text-slate-700 font-medium">
                {loyalty.orderCount} cmd{loyalty.orderCount > 1 ? 's' : ''} · {formatCompactCfa(loyalty.totalSpent)}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-900/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  loyalty.tier === 'vip' ? 'bg-amber-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${loyalty.progressToVipPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-600">
              <span>{loyalty.nextStepHint}</span>
              <span className="font-mono-num text-slate-500 shrink-0">{loyalty.progressToVipPct}%</span>
            </div>
          </div>

          {/* Quick Stage Switcher */}
          <div>
            <div className="text-[11.5px] font-medium text-gray-500 mb-2">Étape du pipeline</div>
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((item) => {
                const selected = item.value === liveLead.statut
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
                {liveLead.prochaine_action || 'Reprendre contact avec la cliente'}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-0.5">
                Dernier contact : {formatRelativeActivity(liveLead.dernier_contact || liveLead.date_creation)}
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

          {/* Personal Shopper Style Notebook */}
          <div className="border-t border-white/75 pt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-slate-900">Style & Profil d’achat</div>
              <button
                type="button"
                onClick={() => onEdit(liveLead)}
                className="text-[11.5px] font-medium text-emerald-700 hover:text-emerald-900"
              >
                Éditer le style
              </button>
            </div>
            <dl className="divide-y divide-white/60 text-[12.5px]">
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-gray-500">Profil d’achat</dt>
                <dd className="text-gray-900 font-medium text-right">
                  {buyingProfile?.label || 'À qualifier'}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-gray-500">Tailles / pointure</dt>
                <dd className="text-gray-900 font-medium text-right font-mono-num">
                  {sizeParts.length > 0 ? sizeParts.join(' · ') : '—'}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-gray-500">Style & couleurs</dt>
                <dd className="text-gray-900 font-medium text-right">
                  {[styleCategory?.label, styleProfile.favorite_colors].filter(Boolean).join(' · ') || '—'}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-gray-500">Budget moyen</dt>
                <dd className="text-gray-900 font-medium text-right font-mono-num">
                  {styleProfile.avg_budget > 0 ? formatCfa(styleProfile.avg_budget) : '—'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Gifts & Promos Log */}
          <div className="border-t border-white/75 pt-4 space-y-3" data-testid="customer-perks-section">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-semibold text-slate-900">
                  Journal cadeaux & promos ({loyalty.perksCount})
                </div>
                {loyalty.perksTotalValue > 0 && (
                  <div className="text-[11px] text-slate-500 font-mono-num">
                    Valeur cumulée : {formatCfa(loyalty.perksTotalValue)}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPerkOpen((prev) => !prev)
                  setPerkError('')
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0"
              >
                <PlusIcon className="w-3 h-3" />
                <span>{perkOpen ? 'Fermer' : 'Ajouter'}</span>
              </button>
            </div>

            {perkOpen && (
              <form
                onSubmit={handleAddPerk}
                className="p-3 rounded-xl bg-white/65 border border-white/90 space-y-2.5"
              >
                {perkError && (
                  <div className="text-[11.5px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5" role="alert">
                    {perkError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Type d’avantage"
                    value={perkType}
                    onChange={(e) => setPerkType(e.target.value)}
                    className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-slate-900 outline-none"
                  >
                    <option value="cadeau">Cadeau offert</option>
                    <option value="promo">Promo / Remise</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    aria-label="Montant ou valeur (CFA)"
                    value={perkValue}
                    onChange={(e) => setPerkValue(e.target.value)}
                    placeholder="Valeur CFA"
                    className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] font-mono-num text-slate-900 outline-none"
                  />
                </div>
                <input
                  value={perkLabel}
                  onChange={(e) => setPerkLabel(e.target.value)}
                  placeholder={perkType === 'cadeau' ? 'Ex. Pochette satin offerte' : 'Ex. Remise fidélité -10%'}
                  aria-label="Libellé du cadeau ou de la remise"
                  className="w-full h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-slate-900 outline-none"
                />
                <input
                  value={perkNote}
                  onChange={(e) => setPerkNote(e.target.value)}
                  placeholder="Note / contexte (optionnel)"
                  aria-label="Note complémentaire"
                  className="w-full h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-slate-900 outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={perkSaving}
                    className="h-8 px-3 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium disabled:opacity-50"
                  >
                    {perkSaving ? 'Ajout…' : 'Enregistrer l’avantage'}
                  </button>
                </div>
              </form>
            )}

            {loyalty.perks.length === 0 ? (
              <p className="text-[12px] text-slate-500">
                Aucun cadeau ou remise enregistré pour ce client pour le moment.
              </p>
            ) : (
              <ul className="space-y-2">
                {loyalty.perks.map((perk) => (
                  <li
                    key={perk.id}
                    className="p-2.5 rounded-xl bg-white/55 border border-white/80 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10.5px] font-semibold uppercase tracking-wide ${
                            perk.type === 'promo' ? 'text-amber-800' : 'text-emerald-800'
                          }`}
                        >
                          {perk.type === 'promo' ? 'Promo' : 'Cadeau'}
                        </span>
                        <span className="text-[12.5px] font-medium text-slate-900 truncate">
                          {perk.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatShortDate(perk.date)} · Par {perk.recorded_by || 'Équipe'}
                        {perk.note ? ` · ${perk.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {Number(perk.value_cfa) > 0 && (
                        <span className="text-[11.5px] font-mono-num font-semibold text-slate-800">
                          {formatCfa(perk.value_cfa)}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={perkSaving}
                        onClick={() => handleDeletePerk(perk.id)}
                        aria-label={`Supprimer ${perk.label}`}
                        className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50/70"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Structured Key/Value Details */}
          <div className="border-t border-white/75 pt-4">
            <div className="text-[12px] font-semibold text-slate-900 mb-3">Informations détaillées</div>
            <dl className="divide-y divide-white/60 text-[13px]">
              {[
                ['Téléphone', liveLead.telephone || '—'],
                ['E-mail', liveLead.email || '—'],
                ['Article & variante', [liveLead.produit, liveLead.variante].filter(Boolean).join(' · ') || '—'],
                ['Localisation', [liveLead.ville, liveLead.pays].filter(Boolean).join(', ') || '—'],
                ['Responsable', liveLead.responsable || 'À attribuer'],
                ['Commande prévue', formatShortDate(liveLead.date_cloture_prevue)],
                ['Prochaine relance', formatShortDate(liveLead.prochaine_relance)],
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
              {liveLead.notes || 'Aucune note enregistrée pour ce prospect.'}
            </p>
          </div>

          {!liveLead.demo && (
            <div className="border-t border-white/75 pt-4">
              <button
                type="button"
                onClick={() => onDelete(liveLead)}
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
          lead={liveLead}
          onClose={() => setWhatsappOpen(false)}
          onMarkFollowedUp={handleMarkContacted}
        />
      )}
    </div>
  )
}

