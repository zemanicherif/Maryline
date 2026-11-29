import { useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { formatCfa, formatCompactCfa } from '../lib/crm-metrics'

function CustomLiquidTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="p-3.5 rounded-2xl bg-slate-900/95 text-white shadow-2xl backdrop-blur-xl border border-white/20 space-y-2 text-[12.5px] tabular-nums">
        <div className="font-semibold text-emerald-400 border-b border-white/10 pb-1 flex items-center justify-between gap-4">
          <span>{label}</span>
          <span className="text-[10px] text-emerald-300 font-mono">ANALYTIQUE</span>
        </div>
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-6">
            <span className="text-slate-300 font-medium">{entry.name} :</span>
            <span className="font-mono-num font-semibold text-emerald-300">
              {formatCfa(entry.value)}
            </span>
          </div>
        ))}
      </div>
    )
  }
  return null
}

export default function DashboardRevenueChart({ data, variant = 'line' }) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[12px] text-slate-400">
        Chargement du graphique…
      </div>
    )
  }

  if (variant === 'line') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.7)" />
          <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} />
          <YAxis stroke="#64748B" fontSize={11} tickLine={false} tickFormatter={(v) => formatCompactCfa(v)} />
          <Tooltip content={<CustomLiquidTooltip />} />
          <Line
            type="monotone"
            dataKey="Pipeline"
            stroke="#2563EB"
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
            activeDot={{ r: 6, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 2 }}
          />
          <Line
            type="monotone"
            dataKey="Chiffre d’affaires"
            stroke="#16A34A"
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: '#16A34A', stroke: '#FFFFFF', strokeWidth: 1.5 }}
            activeDot={{ r: 6, fill: '#16A34A', stroke: '#FFFFFF', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    )
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="colorPipeline" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
          </linearGradient>
          <linearGradient id="colorWon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#16A34A" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#16A34A" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.7)" />
        <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} />
        <YAxis stroke="#64748B" fontSize={11} tickLine={false} tickFormatter={(v) => formatCompactCfa(v)} />
        <Tooltip content={<CustomLiquidTooltip />} />
        <Area
          type="monotone"
          dataKey="Pipeline"
          stroke="#2563EB"
          strokeWidth={2}
          fillOpacity={1}
          fill="url(#colorPipeline)"
        />
        <Area
          type="monotone"
          dataKey="Chiffre d’affaires"
          stroke="#16A34A"
          strokeWidth={2}
          fillOpacity={1}
          fill="url(#colorWon)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
