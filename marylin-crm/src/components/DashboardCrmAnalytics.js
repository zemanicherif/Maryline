import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  computeLeadSourceDistribution,
  computeMonthlyCrmMetrics,
  computeSalesVolumeSummary,
  formatCfa,
  formatCompactCfa,
} from '../lib/crm-metrics'

function ConversionTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload
  if (!row) return null
  return (
    <div className="p-3 rounded-xl bg-slate-900/95 text-white shadow-xl border border-white/15 space-y-1.5 text-[12px] tabular-nums">
      <div className="font-semibold text-emerald-300 border-b border-white/10 pb-1">
        {row.fullLabel}
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Taux de conversion</span>
        <span className="font-mono-num font-semibold text-emerald-300">{row.conversionRate}%</span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Gagnés / Clôturés</span>
        <span className="font-mono-num font-semibold text-white">
          {row.wonCount} / {row.closedCount}
        </span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Prospects créés</span>
        <span className="font-mono-num text-slate-200">{row.createdCount}</span>
      </div>
    </div>
  )
}

function SourceTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const item = payload[0]?.payload
  if (!item) return null
  return (
    <div className="p-3 rounded-xl bg-slate-900/95 text-white shadow-xl border border-white/15 space-y-1.5 text-[12px] tabular-nums">
      <div className="font-semibold text-white border-b border-white/10 pb-1 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
        <span>{item.label}</span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Prospects</span>
        <span className="font-mono-num font-semibold text-emerald-300">
          {item.count} ({item.sharePct}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Montant cumulé</span>
        <span className="font-mono-num text-white">{formatCfa(item.amount)}</span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Ventes gagnées</span>
        <span className="font-mono-num text-slate-200">{item.wonCount}</span>
      </div>
    </div>
  )
}

function SalesVolumeTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload
  if (!row) return null
  return (
    <div className="p-3 rounded-xl bg-slate-900/95 text-white shadow-xl border border-white/15 space-y-1.5 text-[12px] tabular-nums">
      <div className="font-semibold text-emerald-300 border-b border-white/10 pb-1">
        {row.fullLabel}
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Volume des ventes</span>
        <span className="font-mono-num font-semibold text-emerald-300">
          {formatCfa(row.salesVolume)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-5">
        <span className="text-slate-300">Pipeline ouvert</span>
        <span className="font-mono-num text-sky-300">
          {formatCfa(row.pipelineVolume)}
        </span>
      </div>
      {row.ordersCount > 0 && (
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-300">Commandes directes</span>
          <span className="font-mono-num text-slate-200">{row.ordersCount}</span>
        </div>
      )}
    </div>
  )
}

export default function DashboardCrmAnalytics({
  leads = [],
  orders = [],
  kpiPeriod = 'month',
  periodLabel = 'Ce mois',
  loading = false,
  focus = 'all',
  onNewLead,
}) {
  const [mounted, setMounted] = useState(false)
  const [monthsWindow, setMonthsWindow] = useState(6)
  const [sourceScope, setSourceScope] = useState('all')
  const [activeChart, setActiveChart] = useState(focus)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setActiveChart(focus)
  }, [focus])

  const monthlySeries = useMemo(
    () => computeMonthlyCrmMetrics(leads, orders, { monthsCount: monthsWindow }),
    [leads, orders, monthsWindow]
  )

  const sourceDistribution = useMemo(
    () => computeLeadSourceDistribution(leads, sourceScope === 'period' ? kpiPeriod : 'all'),
    [leads, sourceScope, kpiPeriod]
  )

  const summary = useMemo(
    () => computeSalesVolumeSummary(monthlySeries, leads, orders),
    [monthlySeries, leads, orders]
  )

  const activeSources = useMemo(
    () => sourceDistribution.items.filter((item) => item.count > 0),
    [sourceDistribution.items]
  )

  const topSource = activeSources[0] || null
  const hasAnyData = leads.length > 0 || orders.length > 0

  const showConversion = activeChart === 'all' || activeChart === 'conversion'
  const showSources = activeChart === 'all' || activeChart === 'sources'
  const showSales = activeChart === 'all' || activeChart === 'sales'
  const visibleCount = [showConversion, showSources, showSales].filter(Boolean).length

  return (
    <motion.section
      aria-label="Analytique CRM Recharts"
      data-testid="dashboard-crm-analytics"
      initial={{ opacity: 0, y: 35, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: false, margin: '-40px' }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="p-5 rounded-2xl liquid-glass-card space-y-4"
    >
      {/* Top Header & Interactive Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-900/[0.06]">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900">
            Analytique CRM &amp; Performance mensuelle
          </h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-slate-600 mt-1 tabular-nums">
            <span>Conversion mensuelle : <strong className="font-semibold text-slate-900 font-mono-num">{summary.avgConversionRate}%</strong></span>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>
            <span>Volume sur {monthsWindow} mois : <strong className="font-semibold text-emerald-700 font-mono-num">{formatCompactCfa(summary.windowSalesVolume)}</strong></span>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>
            <span>Source majeure : <strong className="font-semibold text-slate-900">{topSource ? `${topSource.short} (${topSource.sharePct}%)` : 'Aucune'}</strong></span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <div className="inline-flex p-0.5 rounded-xl liquid-glass-pill max-w-full overflow-x-auto" role="tablist" aria-label="Choisir la vue analytique">
            {[
              { key: 'all', label: 'Vue complète' },
              { key: 'conversion', label: 'Conversion' },
              { key: 'sources', label: 'Sources' },
              { key: 'sales', label: 'Ventes CFA' },
            ].map((tabItem) => (
              <button
                key={tabItem.key}
                type="button"
                role="tab"
                aria-selected={activeChart === tabItem.key}
                onClick={() => setActiveChart(tabItem.key)}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                  activeChart === tabItem.key
                    ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          <div className="inline-flex p-0.5 rounded-xl liquid-glass-pill shrink-0" role="group" aria-label="Horizon mensuel">
            {[6, 12].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setMonthsWindow(count)}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                  monthsWindow === count
                    ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {count} mois
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading / Empty / Chart Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 py-2" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-3">
              <div className="h-4 w-40 rounded bg-slate-200/70 animate-pulse" />
              <div className="h-56 w-full rounded-xl bg-white/50 animate-pulse" />
            </div>
          ))}
        </div>
      ) : !hasAnyData ? (
        <div className="py-10 px-4 text-center space-y-3">
          <div className="text-[14px] font-semibold text-slate-900">
            Aucune donnée commerciale enregistrée pour le moment
          </div>
          <p className="text-[12.5px] text-slate-600 max-w-md mx-auto">
            Ajoutez votre premier prospect ou enregistrez une commande pour suivre vos taux de conversion mensuels, la répartition par canal et le volume des ventes.
          </p>
          {onNewLead && (
            <button
              type="button"
              onClick={onNewLead}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-[12px] font-medium hover:bg-slate-800 transition-colors"
            >
              Nouveau prospect
            </button>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-6 ${
            visibleCount === 3
              ? 'xl:grid-cols-12'
              : visibleCount === 2
                ? 'lg:grid-cols-2'
                : 'grid-cols-1'
          }`}
        >
          {/* 1. Monthly Conversion Rate (Line / Area + Closed Volume Bars) */}
          {showConversion && (
            <div
              data-testid="chart-monthly-conversion"
              className={`${visibleCount === 3 ? 'xl:col-span-4 xl:pr-5 xl:border-r xl:border-slate-900/[0.06]' : ''} flex flex-col`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-slate-900">
                    Taux de conversion mensuel
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    {summary.windowWonCount} gagné{summary.windowWonCount > 1 ? 's' : ''} sur {summary.windowClosedCount} clôturé{summary.windowClosedCount > 1 ? 's' : ''}
                  </p>
                </div>
                <span className="text-[16px] font-bold font-mono-num text-emerald-700 tabular-nums">
                  {summary.avgConversionRate}%
                </span>
              </div>

              <div className="w-full h-56">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={monthlySeries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="crmConversionFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#16A34A" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#16A34A" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.08)" />
                      <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} />
                      <YAxis
                        domain={[0, 100]}
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip content={<ConversionTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="conversionRate"
                        name="Conversion (%)"
                        stroke="#16A34A"
                        strokeWidth={2.25}
                        fill="url(#crmConversionFill)"
                        animationDuration={350}
                        activeDot={{ r: 5, fill: '#16A34A', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="conversionRate"
                        stroke="#15803D"
                        strokeWidth={2}
                        animationDuration={350}
                        dot={{ r: 3, fill: '#16A34A', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[12px] text-slate-400">
                    Chargement…
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. Lead Source Distribution (Donut + Clean Tabular Breakdown) */}
          {showSources && (
            <div
              data-testid="chart-lead-sources"
              className={`${visibleCount === 3 ? 'xl:col-span-4 xl:pr-5 xl:border-r xl:border-slate-900/[0.06]' : ''} flex flex-col`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-slate-900">
                    Sources des prospects
                  </h3>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    {sourceDistribution.totalLeads} dossier{sourceDistribution.totalLeads > 1 ? 's' : ''} analysé{sourceDistribution.totalLeads > 1 ? 's' : ''}
                  </p>
                </div>
                <div className="inline-flex p-0.5 rounded-lg liquid-glass-pill text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSourceScope('all')}
                    className={`px-2 py-0.5 rounded-md font-medium whitespace-nowrap ${
                      sourceScope === 'all' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Total
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceScope('period')}
                    className={`px-2 py-0.5 rounded-md font-medium whitespace-nowrap ${
                      sourceScope === 'period' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {periodLabel}
                  </button>
                </div>
              </div>

              {activeSources.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-[12.5px] text-slate-500 text-center px-4">
                  Aucun prospect trouvé sur la période « {periodLabel} ».
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-3 flex-1">
                  <div className="w-full sm:w-44 xl:w-full 2xl:w-44 h-48 shrink-0">
                    {mounted ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={activeSources}
                            dataKey="count"
                            nameKey="label"
                            cx="50%"
                            cy="50%"
                            innerRadius={44}
                            outerRadius={70}
                            paddingAngle={3}
                            stroke="rgba(255,255,255,0.85)"
                            strokeWidth={1.5}
                            isAnimationActive={false}
                          >
                            {activeSources.map((entry) => (
                              <Cell key={entry.value} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip content={<SourceTooltip />} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[12px] text-slate-400">
                        Chargement…
                      </div>
                    )}
                  </div>

                  <div className="w-full flex-1 space-y-1.5 text-[12px] tabular-nums">
                    {activeSources.map((src) => (
                      <div
                        key={src.value}
                        className="flex items-center justify-between gap-2 py-1 border-b border-slate-900/[0.05] last:border-b-0"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: src.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-slate-800 truncate">{src.short}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono-num">
                          <span className="text-slate-600">{src.count}</span>
                          <span className="font-semibold text-slate-900 w-9 text-right">{src.sharePct}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. Total Sales Volume (CFA BarChart) */}
          {showSales && (
            <div
              data-testid="chart-sales-volume"
              className={`${visibleCount === 3 ? 'xl:col-span-4' : ''} flex flex-col`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-[13.5px] font-semibold text-slate-900">
                    Volume total des ventes
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    {summary.bestMonth
                      ? `Pic : ${summary.bestMonth.label} (${formatCompactCfa(summary.bestMonth.salesVolume)})`
                      : 'Ventes encaissées et pipeline (CFA)'}
                  </p>
                </div>
                <span className="text-[15px] font-bold font-mono-num text-slate-950 tabular-nums">
                  {formatCompactCfa(summary.allTimeSalesVolume)}
                </span>
              </div>

              <div className="w-full h-56">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.08)" />
                      <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} />
                      <YAxis
                        stroke="#64748B"
                        fontSize={11}
                        tickLine={false}
                        tickFormatter={(v) => formatCompactCfa(v).replace(' CFA', '')}
                      />
                      <Tooltip content={<SalesVolumeTooltip />} />
                      <Bar
                        dataKey="salesVolume"
                        name="Ventes encaissées"
                        fill="#16A34A"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={26}
                        animationDuration={350}
                      />
                      <Bar
                        dataKey="pipelineVolume"
                        name="Pipeline ouvert"
                        fill="#2563EB"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={26}
                        animationDuration={350}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[12px] text-slate-400">
                    Chargement…
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4 pt-2 text-[11.5px] text-slate-600 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A] inline-block" aria-hidden="true" />
                  <span>Ventes ({formatCompactCfa(summary.windowSalesVolume)})</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB] inline-block" aria-hidden="true" />
                  <span>Pipeline ({formatCompactCfa(summary.windowPipelineVolume)})</span>
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </motion.section>
  )
}
