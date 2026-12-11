import Link from 'next/link'
import { motion } from 'framer-motion'
import { formatCompactCfa } from '../lib/crm-metrics'

export default function TeamPerformanceCard({
  members = [],
  periodLabel = 'Ce mois',
  detailed = false,
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      aria-label={`Performance par commercial(e) — ${periodLabel}`}
      className="p-5 rounded-2xl liquid-glass-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-[14px] font-display font-semibold text-slate-900">
            Performance par commercial(e)
          </h3>
          <p className="text-[12px] text-slate-600 mt-0.5">
            CA encaissé, taux de conversion et relances en attente ({periodLabel.toLowerCase()})
          </p>
        </div>
        <Link
          href="/tasks"
          className="text-[12px] font-medium text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap"
        >
          Gérer les relances →
        </Link>
      </div>

      <div className={`grid grid-cols-1 ${detailed ? 'md:grid-cols-2' : 'md:grid-cols-2'} gap-3`}>
        {members.map((member, index) => (
          <motion.article
            key={member.id}
            whileHover={{ y: -3 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="p-4 rounded-xl bg-white/65 border border-white hover:bg-white/90 shadow-sm space-y-3 accordee-transition"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-white text-[13px] shadow-sm shrink-0"
                  style={{
                    background:
                      member.gradient || 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  }}
                >
                  {String(member.shortName || member.name || 'M')[0].toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-[13px] font-semibold text-slate-900 truncate">
                      {member.name}
                    </h4>
                    {index === 0 && member.wonRevenue > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700 shrink-0">
                        Top CA
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{member.role}</p>
                </div>
              </div>

              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 tabular-nums ${
                  member.pendingFollowups > 0
                    ? 'bg-amber-50 border border-amber-200/80 text-amber-800'
                    : 'bg-emerald-50 border border-emerald-200/80 text-emerald-700'
                }`}
              >
                {member.pendingFollowups > 0
                  ? `${member.pendingFollowups} relance${member.pendingFollowups > 1 ? 's' : ''}`
                  : 'À jour'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-900/[0.06] text-[11.5px]">
              <div>
                <div className="text-slate-500">CA généré</div>
                <div className="font-mono-num font-semibold text-slate-950 text-[13px] mt-0.5 tabular-nums">
                  {formatCompactCfa(member.wonRevenue)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Marge nette</div>
                <div className="font-mono-num font-semibold text-emerald-800 text-[13px] mt-0.5 tabular-nums">
                  {formatCompactCfa(member.netMarginCfa)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Conversion</div>
                <div className="font-mono-num font-semibold text-emerald-700 text-[13px] mt-0.5 tabular-nums">
                  {member.conversionRate}%
                  <span className="text-[10.5px] font-normal text-slate-500 ml-1">
                    ({member.wonCount})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-slate-500">Pipeline</div>
                <div className="font-mono-num font-semibold text-slate-800 text-[13px] mt-0.5 tabular-nums">
                  {formatCompactCfa(member.pipelineValue)}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                <span>
                  {member.totalCount} dossier{member.totalCount > 1 ? 's' : ''} ({member.openCount} ouvert{member.openCount > 1 ? 's' : ''})
                </span>
                <span className="font-mono-num">
                  {member.attainmentPct}% de {formatCompactCfa(member.targetCfa)}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: `${Math.max(member.attainmentPct, member.wonRevenue > 0 ? 6 : 0)}%` }}
                />
              </div>
            </div>
          </motion.article>
        ))}
      </div>
    </motion.section>
  )
}
