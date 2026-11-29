import { CalendarIcon, ChevronDownIcon } from './Icons'
import { DASHBOARD_PERIODS } from '../lib/crm-metrics'

export default function PeriodSelector({
  value = 'month',
  onChange,
  periods = DASHBOARD_PERIODS,
  id = 'dashboard-period-select',
}) {
  return (
    <div className="relative inline-flex items-center">
      <label htmlFor={id} className="sr-only">
        Période des indicateurs KPI
      </label>
      <span className="pointer-events-none absolute left-2.5 text-emerald-700 flex items-center">
        <CalendarIcon className="w-3.5 h-3.5" />
      </span>
      <select
        id={id}
        aria-label="Période des indicateurs KPI"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        className="appearance-none liquid-glass-pill pl-8 pr-7 py-1.5 rounded-xl text-[12px] font-semibold text-slate-800 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500/70 accordee-transition cursor-pointer"
      >
        {periods.map((item) => (
          <option key={item.value} value={item.value} className="bg-white text-slate-900">
            {item.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2 text-slate-500 flex items-center">
        <ChevronDownIcon className="w-3.5 h-3.5" />
      </span>
    </div>
  )
}
