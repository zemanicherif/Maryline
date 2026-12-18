import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { CheckIcon, CloseIcon, SparklesIcon } from './Icons'
import { authFetch } from '../lib/client-auth'
import { safeNavigate } from '../lib/safe-navigation'
import { evaluateLaunchReadiness } from '../lib/launch-checklist'

export default function LaunchAssistantModal({
  open,
  settings,
  workers = [],
  counts = {},
  whatsappSetup = {},
  onClose,
  onResetDemo,
  onOpenTeam,
  onFocusSettings,
  onWorkersUpdated,
}) {
  const router = useRouter()
  const [confirmClearDemo, setConfirmClearDemo] = useState(false)
  const [clearingDemo, setClearingDemo] = useState(false)
  const [phoneDrafts, setPhoneDrafts] = useState({})
  const [savingWorkerId, setSavingWorkerId] = useState('')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const nextDrafts = {}
    for (const w of workers) {
      nextDrafts[w.id] = w.phone || ''
    }
    setPhoneDrafts(nextDrafts)
    setConfirmClearDemo(false)
    setFeedback('')
    setError('')
  }, [open, workers])

  useEffect(() => {
    if (!open) return undefined
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const readiness = evaluateLaunchReadiness({
    settings,
    workers,
    counts,
    whatsappSetup,
  })

  async function handleSaveAgentPhone(worker) {
    if (!worker?.id || savingWorkerId) return
    setSavingWorkerId(worker.id)
    setError('')
    setFeedback('')
    try {
      const res = await authFetch('/api/workers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: worker.id,
          phone: String(phoneDrafts[worker.id] || '').trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Impossible d’enregistrer ce numéro.')
      setFeedback(`Numéro WhatsApp enregistré pour ${worker.shortName || worker.firstName}.`)
      await onWorkersUpdated?.()
    } catch (err) {
      setError(err.message || 'Erreur lors de la mise à jour du numéro.')
    } finally {
      setSavingWorkerId('')
    }
  }

  async function handleConfirmResetDemo() {
    if (!onResetDemo || clearingDemo) return
    setClearingDemo(true)
    setError('')
    setFeedback('')
    try {
      await onResetDemo()
      setConfirmClearDemo(false)
      setFeedback('Les fiches fictives ont été supprimées. Votre catalogue et votre équipe sont conservés.')
    } catch (err) {
      setError(err.message || 'Impossible de vider les données de démonstration.')
    } finally {
      setClearingDemo(false)
    }
  }

  function triggerStepAction(step) {
    if (step.actionType === 'reset_demo') {
      setConfirmClearDemo(true)
    } else if (step.actionType === 'open_team') {
      onClose?.()
      onOpenTeam?.()
    } else if (step.actionType === 'focus_settings') {
      onClose?.()
      onFocusSettings?.()
    } else if (step.actionType === 'go_products') {
      onClose?.()
      safeNavigate(router, '/products')
    } else if (step.actionType === 'go_whatsapp') {
      onClose?.()
      safeNavigate(router, '/whatsapp')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-assistant-title"
      data-testid="launch-assistant-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden liquid-glass-modal rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 pt-5 pb-4 sm:px-6 sm:pt-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <SparklesIcon className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 id="launch-assistant-title" className="text-[17px] font-display font-bold text-slate-950">
                Assistant de lancement boutique (sans code)
              </h2>
              <p className="text-[12.5px] text-slate-600">
                Vérifiez les 5 points essentiels pour ouvrir votre espace entreprise sans données fictives.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l’assistant de lancement"
            className="min-w-[36px] min-h-[36px] rounded-xl text-slate-500 hover:text-slate-950 hover:bg-white/70 flex items-center justify-center shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4 accordee-scroll">

        {/* Readiness Progress Bar */}
        <div className="p-4 rounded-2xl bg-white/65 border border-white space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-slate-900">
              Progression : <span className="font-mono-num">{readiness.completedCount}/{readiness.totalCount}</span> étapes prêtes
            </span>
            <span className={`text-[12px] font-mono-num font-bold ${readiness.readyForLaunch ? 'text-emerald-700' : 'text-amber-700'}`}>
              {readiness.percent}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-900/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 transition-all duration-300"
              style={{ width: `${readiness.percent}%` }}
            />
          </div>
          <div className="text-[11.5px] text-slate-600">
            Mode WhatsApp actif : <strong className="text-slate-900">{readiness.modeLabel}</strong>
          </div>
        </div>

        {feedback && (
          <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[12.5px] text-emerald-900">
            {feedback}
          </div>
        )}
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-[12.5px] text-red-800">
            {error}
          </div>
        )}

        {/* 5 Guided Launch Steps */}
        <div className="space-y-2.5">
          {readiness.steps.map((step, index) => (
            <div
              key={step.id}
              data-testid={`launch-step-${step.id}`}
              className="p-4 rounded-2xl bg-white/70 border border-white space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono-num font-bold shrink-0 mt-0.5 ${
                      step.done
                        ? 'bg-emerald-600 text-white'
                        : step.partial
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {step.done ? <CheckIcon className="w-3.5 h-3.5" /> : index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-slate-950">{step.title}</div>
                    <p className="text-[12px] text-slate-600 mt-0.5 leading-relaxed">{step.description}</p>
                  </div>
                </div>
                {step.actionType !== 'done' && (
                  <button
                    type="button"
                    onClick={() => triggerStepAction(step)}
                    className={`h-8 px-3 rounded-xl text-[12px] font-medium whitespace-nowrap shrink-0 ${
                      step.done
                        ? 'liquid-glass-pill text-slate-700 hover:text-slate-950'
                        : 'liquid-glass-btn-primary text-white'
                    }`}
                  >
                    {step.actionLabel}
                  </button>
                )}
              </div>

              {step.id === 'clean_data' && confirmClearDemo && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] text-amber-950 font-medium">
                    Effacer les prospects, commandes et messages d’exemple (le catalogue et l’équipe restent intacts) ?
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmClearDemo(false)}
                      className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-[12px] text-slate-700"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      disabled={clearingDemo}
                      onClick={handleConfirmResetDemo}
                      data-testid="launch-confirm-reset-demo-btn"
                      className="h-8 px-3 rounded-lg bg-red-600 text-white text-[12px] font-medium disabled:opacity-50"
                    >
                      {clearingDemo ? 'Nettoyage…' : 'Confirmer la remise à zéro'}
                    </button>
                  </div>
                </div>
              )}

              {step.id === 'team_whatsapp' && workers.length > 0 && (
                <div className="pt-2 border-t border-slate-900/[0.06] space-y-2">
                  <div className="text-[11px] font-medium text-slate-500">
                    Numéros WhatsApp directs par membre (modifiables ici en 1 clic)
                  </div>
                  <div className="space-y-1.5">
                    {workers.filter((w) => w.active !== false).map((worker) => (
                      <div key={worker.id} className="flex flex-wrap items-center gap-2">
                        <span className="w-28 text-[12px] font-medium text-slate-800 truncate">
                          {worker.shortName || worker.firstName}
                        </span>
                        <input
                          type="tel"
                          value={phoneDrafts[worker.id] ?? ''}
                          onChange={(e) =>
                            setPhoneDrafts((prev) => ({ ...prev, [worker.id]: e.target.value }))
                          }
                          placeholder="Ex. +226 70 00 00 00"
                          aria-label={`Numéro WhatsApp de ${worker.shortName || worker.firstName}`}
                          className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] font-mono-num outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingWorkerId === worker.id}
                          onClick={() => handleSaveAgentPhone(worker)}
                          className="h-8 px-3 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          {savingWorkerId === worker.id ? 'Enregistrement…' : 'Enregistrer'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6 border-t border-emerald-950/[0.08] bg-white/55 shrink-0">
          <span className="text-[11.5px] text-slate-600">
            Aucune ligne de code requise · vos réglages restent enregistrés sur le serveur.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-800"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  )
}
