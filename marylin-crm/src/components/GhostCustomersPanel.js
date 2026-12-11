import {
  CalendarIcon,
  CheckIcon,
  SearchIcon,
  WhatsappIcon,
} from './Icons'
import {
  GHOST_THRESHOLD_PRESETS,
  formatCfa,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getSourceMeta,
  getStageMeta,
} from '../lib/crm-metrics'

function renderStockLabel(item) {
  if (item.stockStatus === 'in_stock') {
    return (
      <span className="text-[11.5px] font-medium text-emerald-700">
        En stock · {item.stockCount} disp.
      </span>
    )
  }
  if (item.stockStatus === 'low_stock') {
    return (
      <span className="text-[11.5px] font-medium text-amber-700">
        Stock faible · {item.stockCount} restant{item.stockCount > 1 ? 's' : ''}
      </span>
    )
  }
  if (item.stockStatus === 'out_of_stock') {
    return (
      <span className="text-[11.5px] font-medium text-red-600">
        Rupture de stock
      </span>
    )
  }
  return (
    <span className="text-[11.5px] text-slate-500">
      Stock à vérifier
    </span>
  )
}

export default function GhostCustomersPanel({
  ghostData,
  loading = false,
  group = 'all',
  onGroupChange,
  preset = 'standard',
  onPresetChange,
  onlyInStock = false,
  onToggleOnlyInStock,
  search = '',
  onSearchChange,
  scheduledLeadIds = new Set(),
  busyLeadId = null,
  onSelectLead,
  onOpenWhatsapp,
  onMarkContacted,
  onScheduleFollowUp,
  onResetFilters,
}) {
  const { items = [], counts = {}, thresholds = {} } = ghostData || {}

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* 4-Column Summary Strip */}
      <section
        aria-label="Résumé clients fantômes"
        className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/75 bg-white/20 backdrop-blur-lg"
      >
        <div className="px-5 py-3.5 border-b lg:border-b-0 border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Clients fantômes</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">
            {counts.total ?? 0}
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">
            {counts.inStockCount ?? 0} avec article en stock
          </div>
        </div>

        <div className="px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Groupe 1 · Prospects disparus</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-amber-700">
            {counts.disparus ?? 0}
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">
            Jamais acheté · ≥ {thresholds.prospectDays ?? 7} j sans réponse
          </div>
        </div>

        <div className="px-5 py-3.5 border-r border-white/65">
          <div className="text-[11.5px] font-medium text-slate-600">Groupe 2 · Clients dormants</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-indigo-700">
            {counts.dormants ?? 0}
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">
            Déjà acheté · ≥ {thresholds.dormantDays ?? 30} j d’inactivité
          </div>
        </div>

        <div className="px-5 py-3.5">
          <div className="text-[11.5px] font-medium text-slate-600">CA potentiel à récupérer</div>
          <div className="mt-1 text-[20px] font-semibold font-mono-num text-slate-900">
            {formatCfa(counts.recoverableCfa ?? 0)}
          </div>
          <div className="mt-0.5 text-[11.5px] text-slate-500">
            Relances prioritaires ciblées
          </div>
        </div>
      </section>

      {/* Filter & Controls Toolbar */}
      <div className="px-4 md:px-6 py-2.5 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Groupes de clients fantômes"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/55 border border-white/80"
          >
            {[
              { id: 'all', label: 'Tous', count: counts.total ?? 0 },
              { id: 'disparus', label: 'Prospects disparus', count: counts.disparus ?? 0 },
              { id: 'dormants', label: 'Clients dormants', count: counts.dormants ?? 0 },
            ].map((tab) => {
              const active = group === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onGroupChange(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/75'
                  }`}
                >
                  {tab.label} <span className="font-mono-num opacity-80 ml-0.5">{tab.count}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            aria-pressed={onlyInStock}
            onClick={onToggleOnlyInStock}
            className={`h-8 px-3 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 border accordee-transition ${
              onlyInStock
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white/60 text-slate-700 border-white/85 hover:bg-white/90 hover:text-slate-950'
            }`}
          >
            Article en stock ({counts.inStockCount ?? 0})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end min-w-[260px]">
          <label className="flex items-center gap-1.5 text-[12px] text-slate-600 shrink-0">
            <span className="hidden sm:inline">Seuil :</span>
            <select
              aria-label="Seuil d’inactivité des clients fantômes"
              value={preset}
              onChange={(e) => onPresetChange(e.target.value)}
              className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] font-medium text-slate-800 outline-none focus:border-white"
            >
              {GHOST_THRESHOLD_PRESETS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex-1 max-w-xs min-w-[200px] flex items-center gap-2 h-8 px-2.5 rounded-lg liquid-glass-input focus-within:border-white">
            <SearchIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Rechercher un fantôme, article, ville…"
              className="w-full text-[12.5px] text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
            />
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-x-auto accordee-scroll">
        {loading ? (
          <div className="p-10 text-center text-[13px] text-slate-500">
            Analyse des clients fantômes et du stock…
          </div>
        ) : (
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/75 bg-white/35 text-[11.5px] font-medium text-slate-600">
                <th className="w-10 pl-4 pr-1.5 py-2.5 font-mono-num">#</th>
                <th className="px-2.5 py-2.5">Client</th>
                <th className="px-2.5 py-2.5">Groupe</th>
                <th className="px-2.5 py-2.5">Article &amp; stock</th>
                <th className="px-2.5 py-2.5">Silence</th>
                <th className="px-2.5 py-2.5 text-right">Montant</th>
                <th className="pl-2.5 pr-4 py-2.5 text-right">Relance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/60 text-[13px]">
              {items.map((item, idx) => {
                const source = getSourceMeta(item.source)
                const stage = getStageMeta(item.statut)
                const isScheduled = scheduledLeadIds.has(item.id)
                const isBusy = busyLeadId === item.id

                return (
                  <tr
                    key={item.id}
                    onClick={() => onSelectLead(item)}
                    className="hover:bg-white/45 cursor-pointer accordee-transition"
                  >
                    <td className="pl-4 pr-1.5 py-2.5 font-mono-num text-[12px] text-slate-400 align-middle">
                      {idx + 1}
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap align-middle">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[10.5px] font-semibold text-slate-900 shrink-0"
                          style={{ background: getAvatarGradient(item.nom || item.telephone) }}
                        >
                          {getInitials(item.nom, item.telephone)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate max-w-[160px]">
                            {item.nom || 'Client sans nom'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num truncate max-w-[180px]">
                            {item.telephone || item.email || 'Contact à compléter'}
                            {item.ville ? ` · ${item.ville}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap align-middle">
                      <div
                        className={`text-[12px] font-semibold ${
                          item.ghostGroup === 'disparus' ? 'text-amber-700' : 'text-indigo-700'
                        }`}
                      >
                        {item.ghostGroupLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.ghostGroup === 'disparus'
                          ? `${stage.label} · ${source.short}`
                          : `${item.orderCount} cmd · ${source.short}`}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 align-middle whitespace-nowrap">
                      <div className="text-[12.5px] font-medium text-slate-900 truncate max-w-[195px]">
                        {item.produit || 'Article à préciser'}
                        {item.variante ? ` · ${item.variante}` : ''}
                      </div>
                      <div
                        className="mt-0.5 truncate max-w-[195px]"
                        title={item.matchedProduct ? `Catalogue : ${item.matchedProduct.name}` : undefined}
                      >
                        {renderStockLabel(item)}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 whitespace-nowrap align-middle">
                      <div
                        className={`text-[12px] font-mono-num font-semibold ${
                          item.isCritical ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        Il y a {item.idleDays} j
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.isCritical ? 'Critique' : 'À relancer'} ·{' '}
                        {formatShortDate(item.dernier_contact || item.date_cloture || item.date_creation)}
                      </div>
                    </td>

                    <td className="px-2.5 py-2.5 text-right font-mono-num font-semibold text-[12.5px] text-slate-900 whitespace-nowrap align-middle">
                      {formatCfa(item.montant_potentiel)}
                    </td>

                    <td
                      className="pl-2.5 pr-4 py-2.5 whitespace-nowrap align-middle text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onOpenWhatsapp(item)}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold shadow-sm whitespace-nowrap shrink-0 disabled:opacity-50 accordee-transition"
                        >
                          <WhatsappIcon className="w-3.5 h-3.5" />
                          <span>Relancer</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || isScheduled}
                          onClick={() => onScheduleFollowUp(item)}
                          className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                            isScheduled
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'liquid-glass-pill text-slate-800 hover:bg-white/95'
                          }`}
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                          <span>{isScheduled ? 'Planifiée' : 'Planifier'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onMarkContacted(item)}
                          aria-label={`Marquer ${item.nom || 'ce client'} comme relancé`}
                          title="Marquer comme relancé aujourd'hui"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg liquid-glass-pill text-slate-700 hover:text-emerald-700 hover:bg-white/95 disabled:opacity-50 shrink-0 accordee-transition"
                        >
                          <CheckIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}

              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 px-6 text-center">
                    <div className="text-[13.5px] font-medium text-slate-700">
                      Aucun client fantôme ne correspond aux filtres sélectionnés.
                    </div>
                    <p className="mt-1 text-[12px] text-slate-500">
                      Essayez un seuil d’inactivité plus court ou réinitialisez vos filtres.
                    </p>
                    {(group !== 'all' || onlyInStock || search) && (
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="mt-3 inline-flex items-center h-8 px-3.5 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white/95 accordee-transition"
                      >
                        Afficher tous les clients fantômes
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
