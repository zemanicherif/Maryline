import Link from 'next/link'
import { ArrowRightIcon, CheckIcon, CloseIcon } from './Icons'

const STATUS_META = {
  pending: { label: 'À confirmer', textClass: 'text-amber-800' },
  executed: { label: 'Exécuté', textClass: 'text-emerald-800' },
  cancelled: { label: 'Annulé', textClass: 'text-slate-500' },
  error: { label: 'Non exécuté', textClass: 'text-red-700' },
}

export default function AiActionCards({
  messageId,
  actions = [],
  busyKey = '',
  onDecision,
}) {
  if (!Array.isArray(actions) || actions.length === 0) return null

  const pendingValidCount = actions.filter((a) => a.status === 'pending' && a.valid).length
  const isConfirmAllBusy = busyKey === `${messageId}::all`

  return (
    <div className="mt-3 pt-3 border-t border-slate-200/75 space-y-2.5" data-testid="ai-action-cards">
      {pendingValidCount > 1 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11.5px] font-medium text-slate-600 tabular-nums">
            {pendingValidCount} actions préparées pour validation
          </span>
          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={() => onDecision?.(messageId, null, 'confirm_all')}
            className="h-8 px-3 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <CheckIcon className="w-3.5 h-3.5" />
            <span>{isConfirmAllBusy ? 'Exécution…' : `Tout confirmer (${pendingValidCount})`}</span>
          </button>
        </div>
      )}

      {actions.map((action) => {
        const meta = !action.valid
          ? { label: 'Information requise', textClass: 'text-amber-800' }
          : STATUS_META[action.status] || STATUS_META.pending
        const actionBusy = busyKey === `${messageId}::${action.id}` || isConfirmAllBusy

        return (
          <div
            key={action.id}
            data-testid="ai-action-card"
            data-action-status={action.valid ? action.status : 'invalid'}
            className={`rounded-xl border p-3.5 transition-colors ${
              action.status === 'executed'
                ? 'bg-emerald-50/60 border-emerald-200/90'
                : action.status === 'cancelled'
                  ? 'bg-slate-50/70 border-slate-200/80 opacity-80'
                  : 'bg-white/90 border-slate-200/90'
            }`}
          >
            {/* Unboxed typographic metadata line */}
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-slate-700 font-semibold truncate">{action.categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold whitespace-nowrap ${meta.textClass}`}>{meta.label}</span>
              </div>
              {action.targetRoute && action.status === 'executed' && (
                <Link
                  href={action.targetRoute}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap shrink-0"
                >
                  <span>{action.targetLabel || 'Ouvrir'}</span>
                  <ArrowRightIcon className="w-3 h-3" />
                </Link>
              )}
            </div>

            <div className="mt-1 text-[13.5px] font-semibold text-slate-950 leading-snug">
              {action.title}
            </div>

            {Array.isArray(action.details) && action.details.length > 0 && (
              <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[12px] tabular-nums border-t border-slate-100 pt-2">
                {action.details.map((detail, idx) => (
                  <div key={idx} className="flex items-baseline gap-1.5 min-w-0">
                    <dt className="text-slate-500 shrink-0">{detail.label} :</dt>
                    <dd className="text-slate-900 font-medium truncate">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {!action.valid && action.validationError && (
              <p className="mt-2 text-[12px] text-amber-900 leading-relaxed">
                {action.validationError}
              </p>
            )}

            {action.resultSummary && (
              <p
                className={`mt-2 text-[12px] font-medium leading-relaxed ${
                  action.status === 'error'
                    ? 'text-red-700'
                    : action.status === 'executed'
                      ? 'text-emerald-900'
                      : 'text-slate-600'
                }`}
              >
                {action.resultSummary}
              </p>
            )}

            {action.valid && action.status === 'pending' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => onDecision?.(messageId, action.id, 'confirm')}
                  className="h-9 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 accordee-transition"
                >
                  <CheckIcon className="w-3.5 h-3.5" />
                  <span>{actionBusy ? 'Exécution…' : 'Confirmer et exécuter'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => onDecision?.(messageId, action.id, 'cancel')}
                  className="h-9 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 accordee-transition"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                  <span>Annuler</span>
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
