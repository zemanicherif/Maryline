/**
 * Liquid Glass skeleton loaders matching Maryline CRM's translucent surfaces
 * in both light and Obsidian-Emerald dark themes.
 */
export function SkeletonBlock({ className = '' }) {
  return <div className={`liquid-glass-skeleton rounded-lg ${className}`} aria-hidden="true" />
}

export function ProductCatalogSkeleton({ count = 6 }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Chargement du catalogue produits"
      className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4"
    >
      <span className="sr-only">Chargement du catalogue…</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="p-4 sm:p-5 rounded-2xl liquid-glass-card flex flex-col justify-between gap-4"
        >
          <div className="space-y-3.5">
            <SkeletonBlock className="aspect-[16/11] sm:aspect-[4/3] w-full rounded-xl" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <SkeletonBlock className="w-5 h-5 rounded-full" />
                <SkeletonBlock className="w-5 h-5 rounded-full" />
                <SkeletonBlock className="w-5 h-5 rounded-full" />
              </div>
              <SkeletonBlock className="h-4 w-20 rounded-md" />
            </div>
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <SkeletonBlock className="h-3 w-28" />
                  <SkeletonBlock className="h-4 w-3/4" />
                </div>
                <SkeletonBlock className="h-4 w-20 shrink-0" />
              </div>
              <SkeletonBlock className="h-3 w-full" />
              <SkeletonBlock className="h-3 w-2/3" />
            </div>
          </div>
          <div className="pt-3 border-t border-emerald-950/[0.07] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <SkeletonBlock className="h-5 w-16" />
              <SkeletonBlock className="w-6 h-6 rounded-md" />
              <SkeletonBlock className="w-6 h-6 rounded-md" />
            </div>
            <div className="flex items-center gap-1.5">
              <SkeletonBlock className="h-7 w-20 rounded-lg" />
              <SkeletonBlock className="h-7 w-14 rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function CardsWorkspaceSkeleton({
  count = 4,
  columnsClass = 'grid-cols-1 md:grid-cols-2 gap-4',
  label = 'Chargement en cours',
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={`grid ${columnsClass}`}>
      <span className="sr-only">{label}…</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="p-5 rounded-2xl liquid-glass-card space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1">
              <SkeletonBlock className="w-9 h-9 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-4 w-2/3" />
              </div>
            </div>
            <SkeletonBlock className="h-5 w-16 rounded-md shrink-0" />
          </div>
          <SkeletonBlock className="h-3 w-full" />
          <SkeletonBlock className="h-3 w-4/5" />
          <div className="pt-2 flex items-center justify-between gap-2">
            <SkeletonBlock className="h-7 w-24 rounded-lg" />
            <SkeletonBlock className="h-7 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function TableWorkspaceSkeleton({ rows = 6, label = 'Chargement du tableau' }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="p-4 md:p-6 space-y-3">
      <span className="sr-only">{label}…</span>
      <div className="rounded-2xl liquid-glass-card p-3 sm:p-4 space-y-3">
        <div className="grid grid-cols-4 gap-3 pb-2 border-b border-emerald-950/[0.06]">
          <SkeletonBlock className="h-3.5 w-24" />
          <SkeletonBlock className="h-3.5 w-20" />
          <SkeletonBlock className="h-3.5 w-20" />
          <SkeletonBlock className="h-3.5 w-16 ml-auto" />
        </div>
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 py-1.5">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <SkeletonBlock className="w-8 h-8 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1 max-w-xs">
                <SkeletonBlock className="h-3.5 w-3/4" />
                <SkeletonBlock className="h-2.5 w-1/2" />
              </div>
            </div>
            <SkeletonBlock className="hidden sm:block h-5 w-24 rounded-md" />
            <SkeletonBlock className="h-4 w-20 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function TableRowsSkeleton({ rows = 4, colSpan = 7 }) {
  return Array.from({ length: rows }).map((_, idx) => (
    <tr key={idx}>
      <td colSpan={colSpan} className="px-4 py-3">
        <SkeletonBlock className="h-8 w-full rounded-xl" />
      </td>
    </tr>
  ))
}

export function ListSkeleton({ rows = 5, label = 'Chargement de la liste' }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="p-3.5 space-y-3">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-start gap-2.5 p-2 rounded-xl">
          <SkeletonBlock className="w-9 h-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3.5 w-1/2" />
              <SkeletonBlock className="h-2.5 w-12 shrink-0" />
            </div>
            <SkeletonBlock className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function LeadCardsSkeleton({ count = 4 }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Chargement des prospects récents"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
    >
      <span className="sr-only">Chargement des prospects…</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="p-3.5 rounded-xl liquid-glass-card space-y-2.5">
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="w-8 h-8 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1">
              <SkeletonBlock className="h-3.5 w-3/4" />
              <SkeletonBlock className="h-2.5 w-1/2" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <SkeletonBlock className="h-4 w-16 rounded-md" />
            <SkeletonBlock className="h-3.5 w-20" />
          </div>
        </div>
      ))}
    </div>
  )
}
