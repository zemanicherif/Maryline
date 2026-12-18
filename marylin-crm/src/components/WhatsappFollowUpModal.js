import { useEffect, useMemo, useState } from 'react'
import { CheckIcon, CloseIcon, CopyIcon, WhatsappIcon } from './Icons'
import {
  GHOST_FOLLOWUP_ANGLES,
  buildGhostFollowUpMessage,
  buildWhatsappFollowUpMessage,
  buildWhatsappFollowUpUrl,
  formatCfa,
  getStageMeta,
} from '../lib/crm-metrics'
import { authFetch } from '../lib/client-auth'
import { useTeamSession } from '../lib/team-session-context'
import {
  buildAgentSignedFollowUpMessage,
  findMatchingAgent,
  toPublicAgentSummary,
} from '../lib/whatsapp-routing'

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
  const teamSession = useTeamSession()
  const isGhost = Boolean(lead?.ghostGroup)
  const [angle, setAngle] = useState(() => resolveDefaultAngle(lead))
  const [message, setMessage] = useState(() =>
    resolveInitialMessage(lead, initialMessage, resolveDefaultAngle(lead))
  )
  const [agents, setAgents] = useState([])
  const [selectedAgentId, setSelectedAgentId] = useState('')
  const [signWithAgent, setSignWithAgent] = useState(true)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!lead || !teamSession?.authenticated) return
    let cancelled = false
    authFetch('/api/whatsapp/agents')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.agents)) {
          setAgents(data.agents)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [lead, teamSession?.authenticated])

  const fallbackActiveAgent = useMemo(
    () => (teamSession?.activeMember ? toPublicAgentSummary(teamSession.activeMember) : null),
    [teamSession?.activeMember]
  )

  const resolvedAgents = useMemo(() => {
    if (agents.length > 0) return agents
    return fallbackActiveAgent ? [fallbackActiveAgent] : []
  }, [agents, fallbackActiveAgent])

  useEffect(() => {
    if (!lead) return
    const defaultAngle = resolveDefaultAngle(lead)
    setAngle(defaultAngle)
    setMessage(resolveInitialMessage(lead, initialMessage, defaultAngle))
    setCopied(false)
    setSignWithAgent(true)

    const leadOwner = lead.responsable ? findMatchingAgent(resolvedAgents, lead.responsable) : null
    if (leadOwner?.id) {
      setSelectedAgentId(leadOwner.id)
    } else if (teamSession?.activeMemberId) {
      setSelectedAgentId(teamSession.activeMemberId)
    }
  }, [lead, initialMessage, resolvedAgents, teamSession?.activeMemberId])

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

  const selectedAgent = useMemo(
    () => findMatchingAgent(resolvedAgents, selectedAgentId) || fallbackActiveAgent,
    [resolvedAgents, selectedAgentId, fallbackActiveAgent]
  )

  if (!lead) return null

  const boutiqueName = teamSession?.boutiqueName || 'MARYLINE'
  const outgoingMessage = signWithAgent && selectedAgent
    ? buildAgentSignedFollowUpMessage(message, selectedAgent, boutiqueName)
    : message
  const whatsappUrl = buildWhatsappFollowUpUrl(lead, outgoingMessage)
  const stage = getStageMeta(lead.statut)

  function handleAngleChange(nextAngle) {
    setAngle(nextAngle)
    setMessage(buildGhostFollowUpMessage(lead, nextAngle))
    setCopied(false)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(outgoingMessage)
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
                {contextLabel ? ` · ${contextLabel}` : ''}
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

          {resolvedAgents.length > 0 && (
            <div className="p-3 rounded-xl bg-white/55 border border-white/85 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[12px] text-slate-700 min-w-0">
                  <span className="font-medium shrink-0">Vendeuse émettrice :</span>
                  <select
                    value={selectedAgent?.id || ''}
                    onChange={(e) => setSelectedAgentId(e.target.value)}
                    aria-label="Vendeuse émettrice de la relance"
                    className="h-8 px-2 rounded-lg liquid-glass-input text-[12px] font-medium text-slate-900 outline-none"
                  >
                    {resolvedAgents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.shortName || agent.firstName}{agent.phone ? ` · ${agent.phone}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={signWithAgent}
                    onChange={(e) => setSignWithAgent(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>Signer ({selectedAgent?.shortName || selectedAgent?.firstName})</span>
                </label>
              </div>
              <div className="text-[11px] text-slate-500">
                {selectedAgent?.phone
                  ? `Ligne directe de ${selectedAgent.shortName || selectedAgent.firstName} : ${selectedAgent.phone} (envoi gratuit depuis son téléphone).`
                  : `Numéro WhatsApp non renseigné pour ${selectedAgent?.shortName || 'cet agent'} (complétable dans Paramètres).`}
              </div>
            </div>
          )}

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
