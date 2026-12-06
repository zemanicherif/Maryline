import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRightIcon } from './Icons'
import {
  formatCompactCfa,
  formatShortDate,
  getNextOrderStatus,
  getOrderStatusMeta,
  groupOrdersByStatus,
  hasExceededDragThreshold,
} from '../lib/crm-metrics'

function summarizeOrderItems(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  if (items.length === 0) return order?.delivery_method || 'Commande boutique'
  const first = items[0]
  const baseName = [first?.product_name, first?.variant].filter(Boolean).join(' · ')
  if (items.length === 1) return baseName || 'Article commandé'
  return `${baseName} (+${items.length - 1})`
}

function OrderCardContent({ order, compact = false, onAdvance, updatingId }) {
  const nextStatus = getNextOrderStatus(order?.status)
  const nextMeta = nextStatus ? getOrderStatusMeta(nextStatus) : null
  const isUpdating = Number(updatingId) === Number(order?.id)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono-num font-semibold text-slate-600 tabular-nums truncate">
          {order?.order_number || `#${order?.id}`}
        </span>
        <span className="text-[12px] font-mono-num font-bold text-slate-950 tabular-nums shrink-0">
          {formatCompactCfa(order?.total)}
        </span>
      </div>

      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-slate-900 truncate leading-snug">
          {order?.customer_name || 'Client'}
        </div>
        <div className="text-[11.5px] text-slate-500 truncate mt-0.5">
          {summarizeOrderItems(order)}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-900/[0.06] text-[11px] text-slate-500 tabular-nums">
        <span className="truncate">
          {order?.expected_date ? `Prévu ${formatShortDate(order.expected_date)}` : order?.delivery_method || 'À planifier'}
        </span>

        {!compact && nextMeta && onAdvance && (
          <button
            type="button"
            data-no-drag="true"
            disabled={isUpdating}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onAdvance(order.id, nextStatus)
            }}
            aria-label={`Passer ${order?.order_number || order?.customer_name} vers ${nextMeta.label}`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 hover:bg-emerald-50 border border-slate-200/90 hover:border-emerald-300 text-[10.5px] font-semibold text-slate-700 hover:text-emerald-800 whitespace-nowrap shrink-0 accordee-transition disabled:opacity-50"
          >
            <span>→ {nextMeta.label}</span>
          </button>
        )}
      </div>
    </div>
  )
}

export default function DashboardOrdersKanban({
  orders = [],
  loading = false,
  onStatusChange,
}) {
  const lanes = useMemo(() => groupOrdersByStatus(orders), [orders])
  const [hotLane, setHotLane] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)
  const [dragVisual, setDragVisual] = useState(null)

  const sessionRef = useRef(null)
  const bindListenersRef = useRef(null)
  const onStatusChangeRef = useRef(onStatusChange)
  onStatusChangeRef.current = onStatusChange

  const totalActiveOrders = useMemo(
    () => lanes.reduce((sum, lane) => sum + lane.orders.length, 0),
    [lanes]
  )
  const totalActiveVolume = useMemo(
    () => lanes.reduce((sum, lane) => sum + lane.totalCfa, 0),
    [lanes]
  )

  async function triggerStatusChange(orderId, nextStatus) {
    if (!onStatusChangeRef.current || !orderId || !nextStatus) return
    setUpdatingId(orderId)
    try {
      await onStatusChangeRef.current(orderId, nextStatus)
    } finally {
      setUpdatingId((prev) => (Number(prev) === Number(orderId) ? null : prev))
    }
  }

  useEffect(() => {
    const handlePointerMove = (ev) => {
      const session = sessionRef.current
      if (!session) return

      const dx = ev.clientX - session.x0
      const dy = ev.clientY - session.y0

      if (!session.on) {
        if (!hasExceededDragThreshold(dx, dy, 6)) return
        session.on = true
        setDragVisual({
          order: session.order,
          left: session.rect.left,
          top: session.rect.top,
          width: session.rect.width,
          dx,
          dy,
        })
      } else {
        setDragVisual((prev) => (prev ? { ...prev, dx, dy } : null))
      }

      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.lane')
      const colId = under?.dataset?.col || null
      if (colId !== session.over) {
        session.over = colId
        setHotLane(colId)
      }
    }

    const cleanupPointerDrag = (shouldCommit) => {
      const session = sessionRef.current
      if (!session) return
      sessionRef.current = null

      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)

      const targetLane = session.over
      const draggedOrder = session.order
      const wasActive = session.on

      setDragVisual(null)
      setHotLane(null)

      if (shouldCommit && wasActive && targetLane && targetLane !== draggedOrder.status) {
        triggerStatusChange(draggedOrder.id, targetLane)
      }
    }

    function handlePointerUp() {
      cleanupPointerDrag(true)
    }

    function handlePointerCancel() {
      cleanupPointerDrag(false)
    }

    bindListenersRef.current = () => {
      window.addEventListener('pointermove', handlePointerMove)
      window.addEventListener('pointerup', handlePointerUp)
      window.addEventListener('pointercancel', handlePointerCancel)
    }

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
    }
  }, [])

  function handleCardPointerDown(ev, order) {
    if (ev.button !== undefined && ev.button !== 0) return
    if (ev.target?.closest?.('[data-no-drag="true"]')) return
    const cardEl = ev.currentTarget
    const rect = cardEl.getBoundingClientRect()

    sessionRef.current = {
      order,
      x0: ev.clientX,
      y0: ev.clientY,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
      },
      on: false,
      over: order.status || null,
    }
    bindListenersRef.current?.()
  }

  return (
    <motion.section
      aria-label="Suivi Kanban des commandes"
      data-testid="dashboard-orders-kanban"
      initial={{ opacity: 0, y: 35, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: false, margin: '-40px' }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="p-5 rounded-2xl liquid-glass-card space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-900/[0.06]">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900">
            Suivi atelier &amp; commandes en direct
          </h2>
          <p className="text-[12px] text-slate-600 mt-0.5 tabular-nums">
            Glissez-déposez une carte commande entre les colonnes pour mettre à jour son statut ({totalActiveOrders} commande{totalActiveOrders > 1 ? 's' : ''} · {formatCompactCfa(totalActiveVolume)}).
          </p>
        </div>

        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl liquid-glass-pill text-[12px] font-medium text-slate-800 hover:text-slate-950 liquid-glass-spring shrink-0"
        >
          <span>Gérer les commandes</span>
          <ArrowRightIcon className="w-3.5 h-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="lane liquid-glass-lane-pattern rounded-xl p-3 space-y-2.5 min-h-[168px]">
              <div className="h-4 w-28 rounded bg-slate-200/70 animate-pulse" />
              <div className="h-20 w-full rounded-xl bg-white/60 animate-pulse" />
            </div>
          ))}
        </div>
      ) : totalActiveOrders === 0 ? (
        <div className="liquid-glass-lane-pattern rounded-xl border border-white/80 py-8 px-4 text-center space-y-2.5">
          <div className="text-[13.5px] font-semibold text-slate-900">
            Aucune commande active dans le pipeline atelier
          </div>
          <p className="text-[12px] text-slate-600 max-w-md mx-auto">
            Créez une nouvelle commande depuis l&apos;espace Commandes pour suivre sa préparation, sa retouche, son expédition et sa livraison ici.
          </p>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-[12px] font-medium hover:bg-slate-800 transition-colors"
          >
            <span>Ouvrir les commandes</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {lanes.map((lane) => {
            const isHot = hotLane === lane.value
            return (
              <div
                key={lane.value}
                data-col={lane.value}
                data-testid={`kanban-lane-${lane.value}`}
                className={`lane liquid-glass-lane-pattern rounded-xl p-3 flex flex-col gap-2.5 min-h-[180px] ${
                  isHot ? 'lane--hot' : ''
                }`}
              >
                <div className="pb-2 border-b border-slate-900/[0.06] space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: lane.color }}
                        aria-hidden="true"
                      />
                      <h3 className="text-[12.5px] font-semibold text-slate-900 truncate">
                        {lane.label}
                      </h3>
                    </div>
                    <span className="px-1.5 py-0.5 rounded-md bg-white/80 border border-slate-900/[0.06] text-[11px] font-mono-num font-semibold text-slate-900 tabular-nums shrink-0">
                      {lane.orders.length}
                    </span>
                  </div>
                  <div className="pl-4 text-[11px] font-mono-num text-slate-500 tabular-nums">
                    {lane.totalCfa > 0 ? formatCompactCfa(lane.totalCfa) : '0 CFA'}
                  </div>
                </div>

                <div className="space-y-2 flex-1">
                  {lane.orders.length === 0 ? (
                    <div className="h-24 rounded-xl border border-dashed border-slate-900/10 flex items-center justify-center text-[11.5px] text-slate-400 px-3 text-center">
                      {isHot ? 'Déposer ici' : 'Aucune commande'}
                    </div>
                  ) : (
                    lane.orders.map((order) => {
                      const isSourceDragging =
                        dragVisual && Number(dragVisual.order?.id) === Number(order.id)
                      return (
                        <article
                          key={order.id}
                          data-testid={`kanban-order-card-${order.id}`}
                          data-order-status={order.status}
                          onPointerDown={(ev) => handleCardPointerDown(ev, order)}
                          className={`ocard rounded-xl p-3 cursor-grab active:cursor-grabbing ${
                            isSourceDragging ? 'ocard--source-dragging' : ''
                          }`}
                        >
                          <OrderCardContent
                            order={order}
                            onAdvance={triggerStatusChange}
                            updatingId={updatingId}
                          />
                        </article>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {dragVisual && (
        <div
          className="ocard--ghost-layer"
          style={{
            left: dragVisual.left,
            top: dragVisual.top,
            width: dragVisual.width,
            transform: `translate3d(${dragVisual.dx}px, ${dragVisual.dy}px, 0)`,
          }}
        >
          <article
            data-testid="kanban-drag-ghost"
            className="ocard ocard--ghost ocard--ghost-pop rounded-xl p-3"
          >
            <OrderCardContent order={dragVisual.order} compact />
          </article>
        </div>
      )}
    </motion.section>
  )
}
