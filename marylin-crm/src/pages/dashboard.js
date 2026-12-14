import { useEffect, useMemo, useState, useRef } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { motion, MotionConfig } from 'framer-motion'
import CrmShell from '../components/CrmShell'
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CloseIcon,
  CurrencyCfaIcon,
  CustomersIcon,
  FolderIcon,
  SparklesIcon,
  TasksIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import PeriodSelector from '../components/PeriodSelector'
import TeamPerformanceCard from '../components/TeamPerformanceCard'
import DashboardOrdersKanban from '../components/DashboardOrdersKanban'
import {
  applyOptimisticOrderStatus,
  computeDashboardKpis,
  computeFunnelData,
  computeRecordDayAnalysis,
  computeSourceBreakdown,
  computeTeamPerformance,
  formatCfa,
  formatCompactCfa,
  formatRelativeActivity,
  getDashboardPeriodMeta,
  getStageMeta,
} from '../lib/crm-metrics'
import { TEAM_MEMBERS } from '../lib/team-directory'
import { authFetch } from '../lib/client-auth'

const DashboardRevenueChart = dynamic(
  () => import('../components/DashboardRevenueChart'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center text-[12px] text-slate-500">
        Chargement du graphique…
      </div>
    ),
  }
)

const DashboardCrmAnalytics = dynamic(
  () => import('../components/DashboardCrmAnalytics'),
  {
    ssr: false,
    loading: () => (
      <div className="p-5 rounded-2xl liquid-glass-card h-72 flex items-center justify-center text-[12px] text-slate-500">
        Chargement des graphiques CRM…
      </div>
    ),
  }
)

function CountUp({ targetValue, formatFn = (v) => v, duration = 1200, className = '' }) {
  const numericTarget = Number(targetValue) || 0
  const [displayValue, setDisplayValue] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)
  const elRef = useRef(null)
  const rafRef = useRef(null)
  const animatedTargetRef = useRef(null)
  const currentValueRef = useRef(0)

  useEffect(() => {
    const node = elRef.current
    if (!node) return undefined

    const runAnimation = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      const isInitial = animatedTargetRef.current === null
      const startFrom = isInitial ? 0 : currentValueRef.current
      const effectiveDuration = isInitial ? duration : Math.min(duration, 550)
      animatedTargetRef.current = numericTarget
      setIsAnimating(true)
      if (isInitial) {
        currentValueRef.current = 0
        setDisplayValue(0)
      }
      let startTimestamp = null

      const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp
        const elapsed = timestamp - startTimestamp
        const progress = Math.min(elapsed / effectiveDuration, 1)
        const eased = 1 - Math.pow(1 - progress, 2.5)
        const nextVal = Math.round(startFrom + (numericTarget - startFrom) * eased)
        currentValueRef.current = nextVal
        setDisplayValue(nextVal)

        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step)
        } else {
          currentValueRef.current = numericTarget
          setDisplayValue(numericTarget)
          setIsAnimating(false)
          rafRef.current = null
        }
      }

      rafRef.current = requestAnimationFrame(step)
    }

    if (typeof IntersectionObserver === 'undefined') {
      runAnimation()
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && animatedTargetRef.current !== numericTarget) {
            runAnimation()
          } else if (
            !entry.isIntersecting &&
            typeof window !== 'undefined' &&
            entry.boundingClientRect.top > window.innerHeight
          ) {
            animatedTargetRef.current = null
            currentValueRef.current = 0
            setDisplayValue(0)
          }
        }
      },
      { threshold: 0.12 }
    )

    observer.observe(node)
    return () => {
      observer.disconnect()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [numericTarget, duration])

  return (
    <span
      ref={elRef}
      className={`tabular-nums transition-colors duration-200 ${
        isAnimating ? 'text-emerald-700' : ''
      } ${className}`}
    >
      {formatFn(displayValue)}
    </span>
  )
}

function AnimatedProgressBar({ targetPct = 0, color = '#16A34A', duration = 1150, minPct = 4 }) {
  const numericTarget = Math.max(0, Math.min(100, Number(targetPct) || 0))
  const [widthPct, setWidthPct] = useState(0)
  const barRef = useRef(null)
  const rafRef = useRef(null)
  const animatedTargetRef = useRef(null)

  useEffect(() => {
    const node = barRef.current
    if (!node) return undefined

    const runAnimation = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      animatedTargetRef.current = numericTarget
      const finalPct = Math.max(numericTarget, minPct)
      setWidthPct(0)
      let startTimestamp = null

      const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp
        const progress = Math.min((timestamp - startTimestamp) / duration, 1)
        const eased = 1 - Math.pow(1 - progress, 2.5)
        setWidthPct(Math.round(finalPct * eased * 10) / 10)

        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step)
        } else {
          setWidthPct(finalPct)
          rafRef.current = null
        }
      }

      rafRef.current = requestAnimationFrame(step)
    }

    if (typeof IntersectionObserver === 'undefined') {
      runAnimation()
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && animatedTargetRef.current !== numericTarget) {
            runAnimation()
          } else if (
            !entry.isIntersecting &&
            typeof window !== 'undefined' &&
            entry.boundingClientRect.top > window.innerHeight
          ) {
            animatedTargetRef.current = null
            setWidthPct(0)
          }
        }
      },
      { threshold: 0.15 }
    )

    observer.observe(node)
    return () => {
      observer.disconnect()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [numericTarget, duration, minPct])

  return (
    <div ref={barRef} className="h-2 rounded-full bg-white/70 overflow-hidden border border-white">
      <div
        className="h-full rounded-full"
        style={{ width: `${widthPct}%`, backgroundColor: color }}
      />
    </div>
  )
}

function StatsCard({
  title,
  value,
  formatFn,
  changeValue,
  changePrefix = '+',
  changeSuffix = '%',
  subtitle,
  icon: Icon,
  loading,
  tone = 'emerald',
  delay = 0,
}) {
  const toneClasses = tone === 'amber' ? 'text-amber-700' : 'text-emerald-700'

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -5 }}
      className="liquid-glass-card liquid-glass-card-hover liquid-glass-spring p-5 rounded-2xl flex items-start justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-slate-600 truncate">{title}</p>
        <h2 className="mt-2 text-[26px] font-display font-bold tracking-tight text-slate-950 tabular-nums">
          {loading ? '—' : <CountUp targetValue={value} formatFn={formatFn} duration={1150} />}
        </h2>
        <div className="mt-2 flex items-center gap-2 text-[12px] tabular-nums">
          <span className={`inline-flex items-center gap-0.5 font-semibold whitespace-nowrap shrink-0 ${toneClasses}`}>
            <ArrowUpRightIcon className="w-3.5 h-3.5 shrink-0" />
            <span>
              {loading ? (
                '—'
              ) : (
                <CountUp
                  targetValue={changeValue}
                  duration={1050}
                  formatFn={(v) => `${changePrefix}${v}${changeSuffix}`}
                  className={toneClasses}
                />
              )}
            </span>
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-600 truncate">{subtitle}</span>
        </div>
      </div>

      <div className="w-10 h-10 rounded-xl bg-white/75 border border-white flex items-center justify-center text-slate-700 shadow-sm shrink-0">
        <Icon className="w-4 h-4" />
      </div>
    </motion.article>
  )
}

function AnimatedCircularGauge({ targetPct = 0, label = 'Cible', amountText, remainingText, targetLabel }) {
  const numericTarget = Math.max(0, Math.min(100, Number(targetPct) || 0))
  const [currentPct, setCurrentPct] = useState(0)
  const gaugeRef = useRef(null)
  const rafRef = useRef(null)
  const animatedTargetRef = useRef(null)

  useEffect(() => {
    const node = gaugeRef.current
    if (!node) return undefined

    const runAnimation = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      animatedTargetRef.current = numericTarget
      setCurrentPct(0)
      let startTimestamp = null
      const duration = 1350

      const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp
        const progress = Math.min((timestamp - startTimestamp) / duration, 1)
        const eased = 1 - Math.pow(1 - progress, 2.5)
        setCurrentPct(Math.round(numericTarget * eased))

        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step)
        } else {
          setCurrentPct(numericTarget)
          rafRef.current = null
        }
      }

      rafRef.current = requestAnimationFrame(step)
    }

    if (typeof IntersectionObserver === 'undefined') {
      runAnimation()
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && animatedTargetRef.current !== numericTarget) {
            runAnimation()
          } else if (
            !entry.isIntersecting &&
            typeof window !== 'undefined' &&
            entry.boundingClientRect.top > window.innerHeight
          ) {
            animatedTargetRef.current = null
            setCurrentPct(0)
          }
        }
      },
      { threshold: 0.2 }
    )

    observer.observe(node)
    return () => {
      observer.disconnect()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [numericTarget])

  const circumference = 314
  const strokeDashoffset = circumference * (1 - currentPct / 100)

  return (
    <motion.div
      ref={gaugeRef}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -4 }}
      className="p-5 rounded-2xl liquid-glass-card liquid-glass-card-hover liquid-glass-spring liquid-glass-lane-pattern flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h3 className="text-[13.5px] font-semibold text-slate-900">Objectif trimestriel de CA</h3>
          <span className="text-[12px] font-mono-num text-emerald-700 font-semibold tabular-nums">
            {currentPct}% atteint
          </span>
        </div>
        <p className="text-[12px] text-slate-600">{targetLabel}</p>
      </div>
      <div className="my-4 flex items-center justify-center">
        <div className="relative w-32 h-32 flex items-center justify-center">
          <svg
            className="w-full h-full transform -rotate-90"
            viewBox="0 0 120 120"
            role="img"
            aria-label={`Objectif atteint à ${currentPct}%`}
          >
            <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(226, 232, 240, 0.85)" strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="#16A34A"
              strokeWidth="12"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute text-center">
            <div className="text-[24px] font-display font-bold text-slate-950 tabular-nums">{currentPct}%</div>
            <div className="text-[10.5px] text-slate-500 font-medium">{label}</div>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between text-[11.5px] text-slate-600 pt-2.5 border-t border-white/60 tabular-nums">
        <span>{amountText}</span>
        <span className="text-emerald-700 font-semibold">{remainingText}</span>
      </div>
    </motion.div>
  )
}

export default function DashboardPage() {
  const [leads, setLeads] = useState([])
  const [orders, setOrders] = useState([])
  const [stats, setStats] = useState(null)
  const [workers, setWorkers] = useState(TEAM_MEMBERS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [subTab, setSubTab] = useState('overview')
  const [kpiPeriod, setKpiPeriod] = useState('month')
  const [range, setRange] = useState('30J')
  const [chartVariant, setChartVariant] = useState('line')
  const [editorOpen, setEditorOpen] = useState(false)
  const [userPromptInput, setUserPromptInput] = useState('')
  const briefMessageState = useState(
    'Synthèse prête : le pipeline commercial est suivi en continu avec votre équipe.'
  )
  const briefMessage = briefMessageState[0]
  const setBriefMessage = briefMessageState[1]

  const recordAnalysis = useMemo(() => computeRecordDayAnalysis(orders, leads), [orders, leads])
  const [recordModalOpen, setRecordModalOpen] = useState(false)

  async function loadDashboard() {
    setError('')
    try {
      const [leadsRes, statsRes, workersRes, ordersRes] = await Promise.all([
        fetch('/api/leads'),
        fetch('/api/stats'),
        authFetch('/api/workers'),
        fetch('/api/orders'),
      ])
      if (!leadsRes.ok || !statsRes.ok) {
        throw new Error('Impossible de charger les indicateurs.')
      }
      const [leadsData, statsData, workersData, ordersData] = await Promise.all([
        leadsRes.json(),
        statsRes.json(),
        workersRes.ok ? workersRes.json() : Promise.resolve({ workers: TEAM_MEMBERS }),
        ordersRes.ok ? ordersRes.json() : Promise.resolve({ orders: [] }),
      ])
      setLeads(leadsData.leads || [])
      setOrders(Array.isArray(ordersData.orders) ? ordersData.orders : [])
      setStats(statsData)
      if (Array.isArray(workersData.workers) && workersData.workers.length > 0) {
        setWorkers(workersData.workers)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  async function handleOrderStatusChange(orderId, nextStatus) {
    const previousOrders = orders
    setError('')
    setOrders((current) => applyOptimisticOrderStatus(current, orderId, nextStatus))
    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, status: nextStatus }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de mettre à jour le statut de la commande.')
      }
      if (Array.isArray(data.orders)) {
        setOrders(data.orders)
      }
    } catch (err) {
      setOrders(previousOrders)
      setError(err.message || 'Impossible de mettre à jour le statut de la commande.')
    }
  }

  const funnel = useMemo(() => computeFunnelData(leads), [leads])
  const sources = useMemo(() => computeSourceBreakdown(leads), [leads])

  const trendSeries = useMemo(() => {
    const basePipeline = Math.max(stats?.pipeline || 280000, 100000)
    const baseWon = Math.max(stats?.chiffre_affaires || 120000, 35000)
    const labels =
      range === '7J'
        ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Auj']
        : range === '30J'
          ? ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Actuel']
          : ['Août', 'Sept', 'Oct', 'Nov']
    const pipeMultipliers =
      range === '7J'
        ? [0.68, 0.72, 0.76, 0.85, 0.89, 0.94, 1]
        : range === '30J'
          ? [0.55, 0.67, 0.74, 0.88, 0.92, 1]
          : [0.42, 0.65, 0.81, 1]
    const wonMultipliers =
      range === '7J'
        ? [0.45, 0.55, 0.55, 0.72, 0.82, 0.95, 1]
        : range === '30J'
          ? [0.35, 0.5, 0.62, 0.78, 0.9, 1]
          : [0.28, 0.52, 0.76, 1]

    return labels.map((label, idx) => ({
      label,
      Pipeline: Math.round(basePipeline * pipeMultipliers[idx]),
      'Chiffre d’affaires': Math.round(baseWon * wonMultipliers[idx]),
    }))
  }, [stats, range])

  const recentActivities = useMemo(() => {
    if (!leads.length) return []
    return leads
      .slice()
      .sort((a, b) => String(b.date_maj || b.date_creation).localeCompare(String(a.date_maj || a.date_creation)))
      .slice(0, 4)
      .map((lead) => ({
        id: lead.id,
        title: `${lead.nom} · ${getStageMeta(lead.statut).label}`,
        meta: `${lead.produit || 'Commande'} · ${formatCompactCfa(lead.montant_potentiel)}`,
        time: formatRelativeActivity(lead.dernier_contact || lead.date_creation),
      }))
  }, [leads])

  const kpis = useMemo(
    () => computeDashboardKpis(leads, workers, kpiPeriod),
    [leads, workers, kpiPeriod]
  )
  const teamPerformance = useMemo(
    () => computeTeamPerformance(leads, workers, kpiPeriod),
    [leads, workers, kpiPeriod]
  )
  const activePeriodMeta = getDashboardPeriodMeta(kpiPeriod)

  const totalProjects = kpis.totalProjects
  const openProjects = kpis.openProjects
  const openSharePct = kpis.openSharePct

  const activeTasksCount = kpis.activeTasksCount
  const overdueAlerts = kpis.overdueAlerts
  const onTrackPct = kpis.onTrackPct

  const activeWorkersCount = kpis.activeWorkersCount
  const workersLoadPct = kpis.workersLoadPct

  const wonRevenue = kpis.wonRevenue
  const wonCount = kpis.wonCount
  const conversionPct = kpis.conversionPct

  const quarterlyTarget = Math.max(
    250000,
    Math.ceil(((wonRevenue + (kpis.pipelineAmount || stats?.pipeline || 0)) / 100000)) * 100000
  )
  const goalPct = Math.min(100, Math.round((wonRevenue / quarterlyTarget) * 100))
  const remainingGoal = Math.max(0, quarterlyTarget - wonRevenue)

  const subTabs = [
    { key: 'overview', label: "Vue d'ensemble" },
    { key: 'team', label: 'Performance équipe' },
    { key: 'pipeline', label: 'Pipeline & entonnoir' },
    { key: 'sources', label: 'Canaux & Origines' },
  ]

  return (
    <CrmShell
      active="dashboard"
      breadcrumb="Tableau de bord"
      leadCount={stats?.total ?? leads.length}
      overdueCount={stats?.alerte ?? 0}
      workspaceCounts={stats?.workspaceCounts}
      leads={leads}
    >
      <MotionConfig reducedMotion="user">
        {/* Sub-navigation bar with consistent liquid glass aesthetic */}
        <div className="px-4 md:px-6 min-h-11 py-1.5 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto min-w-0" role="tablist" aria-label="Vues du tableau de bord">
            {subTabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={subTab === item.key}
                onClick={() => setSubTab(item.key)}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                  subTab === item.key
                    ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-white/45'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PeriodSelector value={kpiPeriod} onChange={setKpiPeriod} />
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[12px] font-medium hover:bg-slate-800 whitespace-nowrap shrink-0 accordee-transition"
            >
              Nouveau prospect
            </button>
            <Link
              href="/leads"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-slate-700 hover:text-slate-950 whitespace-nowrap shrink-0"
            >
              <span>Prospects</span>
              <ArrowRightIcon className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="p-4 md:p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[13px]" role="alert">
              {error}
            </div>
          )}

          {/* 4 Adapted Framer-Motion Liquid Glass KPI Cards: Projets, Tâches actives, Équipe, Revenus CFA */}
          <section aria-label={`Indicateurs clés — ${activePeriodMeta.label}`} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <StatsCard
              title="Projets & Dossiers"
              value={totalProjects}
              formatFn={(v) => v}
              changeValue={openSharePct}
              changePrefix="+"
              changeSuffix="%"
              subtitle={`${openProjects} actifs · ${activePeriodMeta.label.toLowerCase()}`}
              icon={FolderIcon}
              loading={loading}
              delay={0}
            />
            <StatsCard
              title="Tâches actives"
              value={activeTasksCount}
              formatFn={(v) => v}
              changeValue={onTrackPct}
              changePrefix=""
              changeSuffix="% à jour"
              subtitle={`${overdueAlerts} relance${overdueAlerts > 1 ? 's' : ''}`}
              icon={TasksIcon}
              loading={loading}
              tone={overdueAlerts > 0 ? 'amber' : 'emerald'}
              delay={0.05}
            />
            <StatsCard
              title="Membres d’équipe"
              value={workers.length}
              formatFn={(v) => v}
              changeValue={workersLoadPct}
              changePrefix=""
              changeSuffix="%"
              subtitle={`${activeWorkersCount} mobilisés`}
              icon={CustomersIcon}
              loading={loading}
              delay={0.1}
            />
            <StatsCard
              title="Revenus CFA"
              value={wonRevenue}
              formatFn={formatCompactCfa}
              changeValue={conversionPct}
              changePrefix="+"
              changeSuffix="%"
              subtitle={`${wonCount} vente${wonCount > 1 ? 's' : ''} gagnée${wonCount > 1 ? 's' : ''}`}
              icon={CurrencyCfaIcon}
              loading={loading}
              delay={0.15}
            />
          </section>

          {(subTab === 'overview' || subTab === 'pipeline' || subTab === 'sources') && (
            <DashboardCrmAnalytics
              leads={leads}
              orders={orders}
              kpiPeriod={kpiPeriod}
              periodLabel={activePeriodMeta.label}
              loading={loading}
              focus={subTab === 'sources' ? 'sources' : subTab === 'pipeline' ? 'conversion' : 'all'}
              onNewLead={() => setEditorOpen(true)}
            />
          )}

          {(subTab === 'overview' || subTab === 'pipeline') && (
            <DashboardOrdersKanban
              orders={orders}
              loading={loading}
              onStatusChange={handleOrderStatusChange}
            />
          )}

          {/* Main Dashboard Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            {/* Left 8 Cols: Varied Recharts Chart (LineChart & AreaChart toggle) & Sub-views */}
            <div className="lg:col-span-8 space-y-3.5">
              <motion.section
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="p-5 rounded-2xl liquid-glass-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-slate-900 flex items-center gap-2">
                      <SparklesIcon className="w-4 h-4 text-emerald-600" />
                      <span>Pipeline vs Revenus CFA</span>
                    </h2>
                    <div className="flex items-center gap-4 mt-1.5 text-[12px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className="w-3 h-1 rounded bg-[#2563EB] inline-block" /> Pipeline ouvert
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className="w-3 h-1 rounded bg-[#16A34A] inline-block" /> Chiffre d’affaires
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex p-0.5 rounded-xl liquid-glass-pill" role="group" aria-label="Style de graphique">
                      {[
                        { key: 'line', label: 'Courbes' },
                        { key: 'area', label: 'Aires' },
                      ].map((mode) => (
                        <button
                          key={mode.key}
                          type="button"
                          onClick={() => setChartVariant(mode.key)}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                            chartVariant === mode.key
                              ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                              : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex p-0.5 rounded-xl liquid-glass-pill" role="group" aria-label="Période">
                      {['7J', '30J', '90J'].map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setRange(item)}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                            range === item
                              ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                              : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="w-full h-64">
                  <DashboardRevenueChart data={trendSeries} variant={chartVariant} />
                </div>
              </motion.section>

              {(subTab === 'team' || subTab === 'overview') && (
                <TeamPerformanceCard
                  members={teamPerformance}
                  periodLabel={activePeriodMeta.label}
                  detailed={subTab === 'team'}
                />
              )}

              {(subTab === 'pipeline' || subTab === 'overview') && (
                <motion.section
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="p-5 rounded-2xl liquid-glass-card"
                >
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[13.5px] font-semibold text-slate-900">Entonnoir de conversion</h3>
                    <span className="text-[11.5px] text-slate-500 font-mono-num tabular-nums">
                      <CountUp targetValue={totalProjects} duration={1100} formatFn={(v) => `${v} dossiers suivis`} />
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {funnel.map((stage) => (
                      <div key={stage.value} className="space-y-1">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-slate-800">{stage.label}</span>
                          <span className="font-mono-num text-slate-600 tabular-nums">
                            <CountUp targetValue={stage.count} duration={1050} /> dossier{stage.count > 1 ? 's' : ''} ·{' '}
                            <CountUp targetValue={stage.share} duration={1150} formatFn={(v) => `${v}%`} />
                          </span>
                        </div>
                        <AnimatedProgressBar targetPct={stage.share} color={stage.color} duration={1200} />
                      </div>
                    ))}
                  </div>
                </motion.section>
              )}

              {(subTab === 'sources' || subTab === 'overview') && (
                <motion.section
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="p-5 rounded-2xl liquid-glass-card"
                >
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[13.5px] font-semibold text-slate-900">Performance par canal d&apos;acquisition</h3>
                    <span className="text-[11.5px] text-slate-500 font-mono-num tabular-nums">
                      Montants en CFA
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {sources.map((src) => (
                      <motion.div
                        key={src.value}
                        whileHover={{ y: -3 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                        className="flex items-center justify-between p-3 rounded-xl bg-white/60 border border-white hover:bg-white/85 liquid-glass-spring"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-slate-900 truncate">{src.label}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {src.count} dossier{src.count > 1 ? 's' : ''} · {src.openCount} ouverts
                          </div>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <div className="text-[12.5px] font-mono-num font-semibold text-slate-900 tabular-nums">
                            <CountUp targetValue={src.amount} duration={1250} formatFn={formatCompactCfa} />
                          </div>
                          <div className="text-[11px] text-emerald-700 font-mono-num tabular-nums">
                            <CountUp
                              targetValue={src.percent}
                              duration={1150}
                              formatFn={(v) => `${v}%`}
                              className="text-emerald-700"
                            />
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </motion.section>
              )}

              {/* Bottom Grid: Quarterly Goal & Analysis Prompt */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <AnimatedCircularGauge
                  targetPct={goalPct}
                  label="Cible"
                  targetLabel={`Progression vers ${formatCompactCfa(quarterlyTarget)}`}
                  amountText={`Réalisé : ${formatCompactCfa(wonRevenue)}`}
                  remainingText={`Restant : ${formatCompactCfa(remainingGoal)}`}
                />

                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -4 }}
                  className="p-5 rounded-2xl liquid-glass-card liquid-glass-card-hover liquid-glass-spring liquid-glass-lane-pattern flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-[13.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                        <SparklesIcon className="w-4 h-4 text-emerald-600" />
                        <span>Synthèse commerciale</span>
                      </h3>
                      <span className="text-[11px] font-mono-num text-emerald-700 font-semibold tabular-nums">
                        <CountUp
                          targetValue={conversionPct}
                          duration={1200}
                          formatFn={(v) => `${v}% conv.`}
                          className="text-emerald-700"
                        />
                      </span>
                    </div>
                    <p className="text-[12.5px] text-slate-600 leading-relaxed mb-3">{briefMessage}</p>
                  </div>
                  <div className="space-y-2.5 my-2">
                    <div>
                      <div className="flex justify-between text-[11.5px] text-slate-700 mb-1 tabular-nums">
                        <span>Taux d’activité du pipeline</span>
                        <span className="text-emerald-700 font-mono-num font-semibold">
                          <CountUp
                            targetValue={openSharePct}
                            duration={1200}
                            formatFn={(v) => `${v}%`}
                            className="text-emerald-700"
                          />
                        </span>
                      </div>
                      <AnimatedProgressBar targetPct={openSharePct} color="#16A34A" duration={1250} minPct={6} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setBriefMessage(
                        `Point en direct : ${openProjects} dossiers ouverts pour un potentiel de ${formatCfa(
                          stats?.pipeline ?? 0
                        )}, avec ${wonRevenue ? formatCfa(wonRevenue) : '0 CFA'} déjà encaissés.`
                      )
                    }
                    className="w-full py-2 px-4 rounded-xl bg-slate-900 text-white font-medium text-[12px] hover:bg-slate-800 transition-colors text-center shadow-sm"
                  >
                    Actualiser la synthèse
                  </button>
                </motion.div>
              </div>
            </div>

            {/* Right 4 Cols: Team Members, Real Recent Activities & Quick Interaction */}
            <div className="lg:col-span-4 space-y-3.5">
              <motion.section
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="p-5 rounded-2xl liquid-glass-card border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-white/40 to-teal-500/10"
              >
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[13.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <SparklesIcon className="w-4 h-4 text-emerald-600" />
                    <span>Replay Journée Record</span>
                  </h3>
                  <span className="text-[10.5px] font-mono-num font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full">
                    {recordAnalysis.recordDate ? new Date(recordAnalysis.recordDate).toLocaleDateString('fr-FR') : 'Record'}
                  </span>
                </div>
                <div className="space-y-2 text-[12.5px] mb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Chiffre d’affaires record</span>
                    <span className="font-mono-num font-bold text-slate-900">{formatCfa(recordAnalysis.totalRevenue)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 text-[11.5px]">
                    <span>Volume / Panier moyen</span>
                    <span className="font-mono-num">{recordAnalysis.orderCount} cmds · {formatCompactCfa(recordAnalysis.averageBasket)}</span>
                  </div>
                  {recordAnalysis.topProducts[0] && (
                    <div className="text-[11.5px] text-emerald-800 font-medium truncate pt-1">
                      ⭐ Produit phare : {recordAnalysis.topProducts[0].name} ({recordAnalysis.topProducts[0].qty} ex.)
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setRecordModalOpen(true)}
                  className="w-full h-9 rounded-xl liquid-glass-btn-primary text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <span>Voir le plan de réplication</span>
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </button>
              </motion.section>

              <motion.section
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="p-5 rounded-2xl liquid-glass-card"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-[13.5px] font-semibold text-slate-900">Équipe & Gestionnaires</h3>
                  <span className="text-[11.5px] text-slate-500 font-mono-num tabular-nums">
                    <CountUp targetValue={workers.length} duration={950} formatFn={(v) => `${v} membres`} />
                  </span>
                </div>
                <div className="space-y-2.5">
                  {workers.map((member) => (
                    <motion.div
                      key={member.id || member.name}
                      whileHover={{ x: 2 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white/60 border border-white shadow-sm hover:bg-white/90 accordee-transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-green-700 flex items-center justify-center font-bold text-white text-[12px] shadow-sm shrink-0">
                          {String(member.name || 'M')[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-slate-900 truncate leading-tight">
                            {member.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate leading-tight mt-0.5">
                            {member.role}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono-num text-emerald-700 font-semibold shrink-0 ml-2 tabular-nums">
                        <CountUp
                          targetValue={member.activeLeadCount ?? 0}
                          duration={1000}
                          formatFn={(v) => `${v} dossiers`}
                          className="text-emerald-700"
                        />
                      </span>
                    </motion.div>
                  ))}
                </div>
              </motion.section>

              <motion.section
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="p-5 rounded-2xl liquid-glass-card"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-[13.5px] font-semibold text-slate-900">Activités récentes</h3>
                  <Link href="/leads" className="text-[11.5px] font-medium text-emerald-700 hover:underline">
                    Tout voir
                  </Link>
                </div>
                <div className="space-y-2.5">
                  {recentActivities.length === 0 ? (
                    <p className="text-[12px] text-slate-500">Aucune activité récente enregistrée.</p>
                  ) : (
                    recentActivities.map((act) => (
                      <div
                        key={act.id}
                        className="pb-2.5 border-b border-white/50 last:border-b-0 last:pb-0"
                      >
                        <div className="text-[12px] text-slate-900 font-medium leading-snug">{act.title}</div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          <span className="truncate">{act.meta}</span>
                          <span className="font-mono-num shrink-0 ml-2">{act.time}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </motion.section>

              <motion.section
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="p-5 rounded-2xl liquid-glass-card"
              >
                <h3 className="text-[13.5px] font-semibold text-slate-900 mb-1.5">Note d’analyse rapide</h3>
                <p className="text-[11.5px] text-slate-600 mb-2.5">
                  Saisissez une consigne ou une question pour mettre à jour votre synthèse.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const q = userPromptInput.trim()
                    if (!q) return
                    const qLower = q.toLocaleLowerCase('fr')
                    const matching = leads.filter((l) =>
                      [l.nom, l.ville, l.pays, l.produit, l.responsable]
                        .some((field) => field && String(field).toLocaleLowerCase('fr').includes(qLower))
                    )
                    setBriefMessage(
                      matching.length > 0
                        ? `Résultat pour « ${q} » : ${matching.length} dossier(s) trouvé(s) pour un total de ${formatCfa(
                            matching.reduce((sum, l) => sum + (Number(l.montant_potentiel) || 0), 0)
                          )}.`
                        : `Consigne enregistrée : « ${q} ».`
                    )
                    setUserPromptInput('')
                  }}
                  className="space-y-2"
                >
                  <input
                    type="text"
                    value={userPromptInput}
                    onChange={(e) => setUserPromptInput(e.target.value)}
                    placeholder="Ex: Ouagadougou, Fatou, Robe..."
                    className="w-full px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-slate-900 placeholder-slate-400 text-[12px] focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 px-4 rounded-xl bg-slate-900 text-white font-medium text-[12px] hover:bg-slate-800 transition-colors shadow-sm"
                  >
                    Analyser dans le tableau de bord
                  </button>
                </form>
              </motion.section>
            </div>
          </div>
        </div>
      </MotionConfig>

      {editorOpen && (
        <LeadEditorModal
          open={editorOpen}
          lead={null}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false)
            loadDashboard()
          }}
        />
      )}

      {recordModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Replay Journée Record & Réplication"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRecordModalOpen(false)
          }}
        >
          <div className="w-full max-w-lg liquid-glass-modal rounded-2xl overflow-hidden p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/80 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                  <SparklesIcon className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold text-slate-900">
                    Replay & Réplication de la Journée Record
                  </h3>
                  <p className="text-[12px] text-slate-500">
                    Date clé : {recordAnalysis.recordDate ? new Date(recordAnalysis.recordDate).toLocaleDateString('fr-FR') : ''} ({formatCfa(recordAnalysis.totalRevenue)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRecordModalOpen(false)}
                aria-label="Fermer"
                className="w-7 h-7 rounded-lg liquid-glass-pill flex items-center justify-center text-slate-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="text-[12.5px] font-semibold text-slate-800">
                Plan d’action pour cloner ce succès :
              </div>
              <ul className="space-y-2 text-[12.5px] text-slate-700 bg-white/70 p-3.5 rounded-xl border border-white/90">
                {recordAnalysis.replicationPlaybook.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step.replace(/^\d+\.\s*/, '')}</span>
                  </li>
                ))}
              </ul>

              <div className="space-y-1.5 pt-1">
                <span className="text-[12.5px] font-semibold text-slate-800">
                  Modèle de message WhatsApp de relance (Réplication) :
                </span>
                <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[12px] leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap select-all">
                  {recordAnalysis.replicationWhatsAppTemplate}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/80">
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(recordAnalysis.replicationWhatsAppTemplate)
                    alert('Modèle WhatsApp copié dans le presse-papier !')
                  }
                }}
                className="h-9 px-3.5 rounded-lg liquid-glass-pill text-[12.5px] font-medium text-slate-700"
              >
                Copier le message WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setRecordModalOpen(false)}
                className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[12.5px] font-semibold"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </CrmShell>
  )
}
