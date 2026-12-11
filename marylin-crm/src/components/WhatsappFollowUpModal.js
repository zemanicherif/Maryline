import { useEffect, useState } from 'react'
import { CheckIcon, CloseIcon, CopyIcon, WhatsappIcon } from './Icons'
import {
  GHOST_FOLLOWUP_ANGLES,
  buildGhostFollowUpMessage,
  buildWhatsappFollowUpMessage,
  buildWhatsappFollowUpUrl,
  formatCfa,
  getStageMeta,
} from '../lib/crm-metrics'

function resolveDefaultAngle(lead) {
  return lead?.ghostGroup ? (lead.isInStock ? 'stock' : 'reprise') : 'reprise'
}

function resolveInitialMessage(lead, initialMessage, angle) {
  if (!lead) return ''
  if (initialMessage) return String(initialMessage)
  return lead.ghostGroup
    ? buildGhostFollowUpMessage(lead, angle)
    : buildWhatsappFollowUpMessage(lead)
}

export default function WhatsappFollowUpModal({
  lead,
  initialMessage = '',
  contextLabel = '',
  onClose,
  onMarkFollowedUp,
}) {
  const isGhost = Boolean(lead?.ghostGroup)
  const [angle, setAngle] = useState(() => resolveDefaultAngle(lead))
  const [message, setMessage] = useState(() =>
    resolveInitialMessage(lead, initialMessage, resolveDefaultAngle(lead))
  )
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!lead) return
    const defaultAngle = resolveDefaultAngle(lead)
    setAngle(defaultAngle)
    setMessage(resolveInitialMessage(lead, initialMessage, defaultAngle))
    setCopied(false)
  }, [lead, initialMessage])

  useEffect(() => {
    if (!lead) return
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lead, onClose])

  if (!lead) return null

  const whatsappUrl = buildWhatsappFollowUpUrl(lead, message)
  const stage = getStageMeta(lead.statut)

  function handleAngleChange(nextAngle) {
    setAngle(nextAngle)
    setMessage(buildGhostFollowUpMessage(lead, nextAngle))
    setCopied(false)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  async function handleMarkFollowedUp() {
    if (!onMarkFollowedUp) return
    setSaving(true)
    try {
      await onMarkFollowedUp(lead)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Relance WhatsApp pour ${lead.nom || lead.telephone || 'ce prospect'}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-lg liquid-glass-modal rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/75 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <WhatsappIcon className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-display font-bold text-slate-950 truncate">
                {isGhost ? 'Relance client fantôme' : 'Relance WhatsApp en un clic'}
              </h2>
              <p className="text-[12px] text-slate-600 truncate">
                {lead.nom || 'Cliente'} · {lead.telephone || 'Numéro non renseigné'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre WhatsApp"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/60 accordee-transition"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-slate-600">
            <span>
              Article : <strong className="text-slate-900 font-medium">{lead.produit || 'À préciser'}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num font-medium text-slate-900">
              {formatCfa(lead.montant_potentiel)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-800">
              {isGhost ? `${lead.ghostGroupLabel} (${lead.idleDays} j)` : stage.label}
            </span>
          </div>

          {isGhost && (
            <div className="space-y-1.5">
              <span className="text-[11.5px] font-medium text-slate-600 block">
                Angle de relance
              </span>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/60 border border-white/85">
                {GHOST_FOLLOWUP_ANGLES.map((item) => {
                  const active = angle === item.value
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleAngleChange(item.value)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-[12px] font-semibold text-slate-800">
              Message pré-rempli personnalisé
            </span>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-xl liquid-glass-input text-[13px] text-slate-900 leading-relaxed focus:border-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60 resize-y"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-800 hover:bg-white/90 whitespace-nowrap shrink-0 accordee-transition"
            >
              {copied ? (
                <>
                  <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Message copié !</span>
                </>
              ) : (
                <>
                  <CopyIcon className="w-3.5 h-3.5 text-slate-600" />
                  <span>Copier le message</span>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {onMarkFollowedUp && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleMarkFollowedUp}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-800 hover:bg-white/95 disabled:opacity-50 whitespace-nowrap shrink-0 accordee-transition"
                >
                  <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{saving ? 'Enregistrement…' : 'Enregistrer la relance'}</span>
                </button>
              )}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold shadow-sm whitespace-nowrap shrink-0 accordee-transition"
              >
                <WhatsappIcon className="w-4 h-4" />
                <span>Ouvrir WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
