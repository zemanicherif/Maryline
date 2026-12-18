import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import CrmShell from '../components/CrmShell'
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  DocumentTextIcon,
  MapPinIcon,
  OrdersIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  TrashIcon,
  TruckIcon,
  WalletIcon,
  WhatsappIcon,
} from '../components/Icons'
import {
  buildInvoiceWhatsAppShareText,
  exportOrderInvoicePdf,
  generateOrderInvoiceHtml,
  getInvoiceNumber,
} from '../lib/invoice-pdf'
import { LeadEditorModal } from '../components/LeadModal'
import { canViewMargins } from '../lib/auth-session'
import { authFetch } from '../lib/client-auth'
import { TableRowsSkeleton } from '../components/LiquidSkeleton'
import {
  COURIER_PRESETS,
  ORDER_FLOW_STEPS,
  ORDER_STATUSES,
  OUAGA_DELIVERY_ZONES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  buildClientCourierNotification,
  buildCourierWhatsAppDispatch,
  computeCatalogSummary,
  computeCourierDispatchSummary,
  computeCustomerLoyalty,
  computeOrderRemainingToCollect,
  computeOrderTotal,
  computeProductStockBreakdown,
  evaluateOrderDiscountGuardrail,
  filterCourierTourOrders,
  filterOrders,
  formatCfa,
  formatCompactCfa,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getNextOrderStatus,
  getOrderCollectedAmount,
  getOrderPaymentStatus,
  getOrderStatusMeta,
  getOrderStepProgress,
  getPaymentMethodMeta,
  getPaymentStatusMeta,
  getSourceMeta,
  inferOrderCourier,
  inferOrderDeliveryZone,
  isDhlOrExportOrder,
  normalizePaymentMethod,
  sortOrders,
} from '../lib/crm-metrics'
import { useTeamSession } from '../lib/team-session-context'

const INITIAL_ORDER_FORM = {
  lead_id: '',
  customer_name: '',
  customer_phone: '',
  product_id: '',
  qty: '1',
  variant: 'M',
  unit_price: '',
  discount_reason: '',
  confirmBelowCost: false,
  delivery_zone: 'Ouaga 2000',
  courier_name: 'Moussa (Coursier)',
  delivery_method: 'Coursier Ouaga 2000, Ouagadougou',
  tracking_ref: '',
  payment_status: 'cod',
  payment_method: 'especes',
  amount_paid: '',
  expected_date: '',
  notes: '',
}

function formatWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length === 8) return `226${digits}`
  return digits
}

export default function OrdersPage() {
  const router = useRouter()
  const teamSession = useTeamSession()
  const activeMemberId = teamSession?.activeMember?.id || ''

  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [serverCanViewMargins, setServerCanViewMargins] = useState(false)
  const [loading, setLoading] = useState(true)

  const [viewMode, setViewMode] = useState('all') // 'all' | 'courier'
  const [statusFilter, setStatusFilter] = useState('all')
  const [courierFilter, setCourierFilter] = useState('pending') // 'pending' | 'cod' | 'dhl' | 'delivered'
  const [zoneFilter, setZoneFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('expected_date')
  const [sortDir, setSortDir] = useState('asc')

  const [drawerOrderId, setDrawerOrderId] = useState(null)
  const [updatingOrderId, setUpdatingOrderId] = useState(null)
  const [collectMethodByOrder, setCollectMethodByOrder] = useState({})
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false)
  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [createError, setCreateError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(INITIAL_ORDER_FORM)

  const showMargins = Boolean(serverCanViewMargins && canViewMargins(teamSession?.activeMember))
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const loadData = useCallback(async () => {
    try {
      const [oRes, lRes] = await Promise.all([authFetch('/api/orders'), authFetch('/api/leads')])
      if (oRes.ok) {
        const data = await oRes.json()
        setOrders(data.orders || [])
        setProducts(data.products || [])
        setCounts(data.counts || null)
        setServerCanViewMargins(Boolean(data.canViewMargins))
      }
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData, activeMemberId])

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.view === 'courier') {
      setViewMode('courier')
    }
    if (router.query.new === '1') {
      setCreateOpen(true)
      setCreateError('')
      if (router.query.productId) {
        setForm((prev) => ({
          ...prev,
          product_id: String(router.query.productId),
          unit_price: '',
          confirmBelowCost: false,
        }))
      }
    }
  }, [router.isReady, router.query])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 3200)
  }

  const visibleOrders = useMemo(() => {
    const filtered = filterOrders(orders, { status: statusFilter, search })
    return sortOrders(filtered, sortBy, sortDir)
  }, [orders, statusFilter, search, sortBy, sortDir])

  const courierSummary = useMemo(
    () => computeCourierDispatchSummary(orders, todayIso),
    [orders, todayIso]
  )

  const availableZones = useMemo(() => {
    const zoneSet = new Set(OUAGA_DELIVERY_ZONES)
    for (const o of orders) {
      const z = inferOrderDeliveryZone(o)
      if (z) zoneSet.add(z)
    }
    return Array.from(zoneSet)
  }, [orders])

  const courierOrders = useMemo(
    () =>
      filterCourierTourOrders(orders, {
        filter: courierFilter,
        zone: zoneFilter,
        search,
        todayIso,
      }),
    [orders, courierFilter, zoneFilter, search, todayIso]
  )

  const dispatchWhatsAppText = useMemo(() => {
    const zoneTitle = zoneFilter === 'all' ? 'Tournée Ouagadougou & Expéditions' : `Zone : ${zoneFilter}`
    return buildCourierWhatsAppDispatch(
      courierOrders,
      zoneTitle,
      new Date().toLocaleDateString('fr-FR')
    )
  }, [courierOrders, zoneFilter])

  const drawerOrder = useMemo(
    () => orders.find((o) => o.id === drawerOrderId) || null,
    [orders, drawerOrderId]
  )

  const stockBreakdown = useMemo(
    () => computeProductStockBreakdown(products, orders, leads),
    [products, orders, leads]
  )

  const summary = useMemo(() => computeCatalogSummary(products, orders), [products, orders])
  const retoucheCount = useMemo(() => orders.filter((o) => o.status === 'retouche').length, [orders])
  const deliveredCount = useMemo(() => orders.filter((o) => o.status === 'livree').length, [orders])

  const selectedProduct = products.find((p) => String(p.id) === String(form.product_id)) || products[0] || null
  const selectedStockInfo = selectedProduct
    ? stockBreakdown[selectedProduct.id] || {
        physicalStock: Number(selectedProduct.stock) || 0,
        reservedStock: 0,
        availableStock: Number(selectedProduct.stock) || 0,
      }
    : null

  const effectiveUnitPrice = form.unit_price !== ''
    ? Math.max(0, Number(form.unit_price) || 0)
    : Math.max(0, Number(selectedProduct?.price) || 0)

  const orderQty = Math.max(1, Number(form.qty) || 1)
  const previewTotal = computeOrderTotal([{ qty: orderQty, unit_price: effectiveUnitPrice }])

  const linkedLead = useMemo(
    () => leads.find((l) => String(l.id) === String(form.lead_id)) || null,
    [leads, form.lead_id]
  )
  const linkedLoyalty = useMemo(
    () => (linkedLead ? computeCustomerLoyalty(linkedLead, orders) : null),
    [linkedLead, orders]
  )

  const guardrail = useMemo(() => {
    if (!selectedProduct) return null
    return evaluateOrderDiscountGuardrail(
      [{ product_id: selectedProduct.id, qty: orderQty, unit_price: effectiveUnitPrice }],
      products,
      { canSeeExactMargins: showMargins }
    )
  }, [selectedProduct, orderQty, effectiveUnitPrice, products, showMargins])

  const isSubmitBlockedByMargin = Boolean(
    guardrail?.belowCost && !(showMargins && form.confirmBelowCost)
  )

  function handleSort(column) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(column)
      setSortDir(column === 'total' ? 'desc' : 'asc')
    }
  }

  async function patchOrder(orderId, payload, successMessage) {
    setUpdatingOrderId(orderId)
    try {
      const res = await authFetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, ...payload }),
      })
      if (res.ok) {
        const data = await res.json()
        setOrders(data.orders || [])
        if (data.products) setProducts(data.products)
        setCounts(data.counts || null)
        if (successMessage) flash(successMessage)
        return data.order || null
      }
    } finally {
      setUpdatingOrderId(null)
    }
    return null
  }

  async function handleStatusChange(orderId, nextStatus) {
    await patchOrder(
      orderId,
      { status: nextStatus },
      `Statut mis à jour : ${getOrderStatusMeta(nextStatus).label}.`
    )
  }

  async function handleDeliverAndCollect(order) {
    const selectedMethod = normalizePaymentMethod(
      collectMethodByOrder[order.id] || order.payment_method || 'especes'
    )
    const remaining = computeOrderRemainingToCollect(order)
    const methodLabel = getPaymentMethodMeta(selectedMethod).label
    await patchOrder(
      order.id,
      {
        action: 'deliver_and_collect',
        payment_method: selectedMethod,
      },
      remaining > 0
        ? `${order.order_number} livrée & encaissée (${formatCfa(order.total)} · ${methodLabel}) · Synchronisée avec la Caisse.`
        : `${order.order_number} confirmée livrée · Synchronisée avec la Caisse.`
    )
  }

  async function handleCreateOrder(e) {
    e.preventDefault()
    if (!form.customer_name.trim() || !selectedProduct || submitting || isSubmitBlockedByMargin) return
    setCreateError('')
    setSubmitting(true)
    try {
      const composedDeliveryMethod =
        form.delivery_zone === 'Showroom Ouaga 2000'
          ? 'Showroom Ouaga 2000, Ouagadougou'
          : form.delivery_zone.includes('DHL')
            ? form.delivery_zone
            : `Coursier ${form.delivery_zone}, Ouagadougou`

      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: form.lead_id || null,
          customer_name: form.customer_name,
          customer_phone: form.customer_phone,
          delivery_zone: form.delivery_zone,
          courier_name: form.courier_name,
          delivery_method: form.delivery_method.trim() || composedDeliveryMethod,
          tracking_ref: form.tracking_ref.trim(),
          payment_status: form.payment_status,
          payment_method: form.payment_method,
          amount_paid: form.payment_status === 'partial' ? Number(form.amount_paid) || 0 : undefined,
          expected_date: form.expected_date || undefined,
          notes: form.notes,
          discount_reason: form.discount_reason.trim(),
          confirmBelowCost: Boolean(showMargins && form.confirmBelowCost),
          items: [
            {
              product_id: selectedProduct.id,
              product_name: selectedProduct.name,
              variant: form.variant,
              qty: orderQty,
              unit_price: effectiveUnitPrice,
            },
          ],
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCreateError(data.error || 'Impossible d’enregistrer cette commande.')
        return
      }
      setOrders(data.orders || [])
      if (data.products) setProducts(data.products)
      setCounts(data.counts || null)
      setCreateOpen(false)
      setForm(INITIAL_ORDER_FORM)
      flash(`Commande ${data.order.order_number} créée (${formatCfa(data.order.total)}).`)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDeleteOrder(orderId) {
    const res = await authFetch('/api/orders', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId }),
    })
    if (res.ok) {
      const data = await res.json()
      setOrders(data.orders || [])
      if (data.products) setProducts(data.products)
      setCounts(data.counts || null)
      if (drawerOrderId === orderId) setDrawerOrderId(null)
      flash('Commande supprimée.')
    }
  }

  function applyDiscountPreset(pct) {
    if (!selectedProduct) return
    const base = Math.max(0, Number(selectedProduct.price) || 0)
    if (pct === 0) {
      setForm((prev) => ({
        ...prev,
        unit_price: '',
        discount_reason: '',
        confirmBelowCost: false,
      }))
      return
    }
    const discounted = Math.round((base * (100 - pct)) / 100 / 500) * 500
    setForm((prev) => ({
      ...prev,
      unit_price: String(discounted),
      discount_reason: prev.discount_reason || `Remise VIP -${pct}%`,
      confirmBelowCost: false,
    }))
  }

  function openWhatsAppMessage(text, phone = '') {
    const cleanPhone = formatWhatsAppPhone(phone)
    const encoded = encodeURIComponent(text)
    const url = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  function handleExportInvoice(order) {
    if (!order) return
    const success = exportOrderInvoicePdf(order)
    if (!success) {
      setInvoiceModalOrder(order)
      flash('Aperçu de la facture affiché (autorisez les fenêtres pop-up pour l’impression directe).')
    } else {
      flash(`Facture ${getInvoiceNumber(order)} générée. Choisissez « Enregistrer au format PDF » à l'impression.`)
    }
  }

  return (
    <CrmShell
      active="orders"
      breadcrumb={viewMode === 'courier' ? 'Tournée coursiers & Expéditions' : 'Suivi des commandes'}
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      {/* Top Mode & Filter Bar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Primary Workspace Mode Switcher */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/55 border border-white/80 shrink-0"
            role="tablist"
            aria-label="Mode d’affichage des commandes"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'all'}
              data-testid="orders-view-all"
              onClick={() => setViewMode('all')}
              className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap accordee-transition ${
                viewMode === 'all' ? 'liquid-glass-nav-active text-slate-950 font-semibold' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <OrdersIcon className="w-3.5 h-3.5" />
              <span>Toutes les commandes</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'courier'}
              data-testid="orders-view-courier"
              onClick={() => setViewMode('courier')}
              className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap accordee-transition ${
                viewMode === 'courier' ? 'liquid-glass-nav-active text-slate-950 font-semibold' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <TruckIcon className="w-3.5 h-3.5" />
              <span>Tournée coursiers</span>
              <span className="font-mono-num text-[11px] text-emerald-800 font-semibold">
                {courierSummary.pendingDeliveriesCount}
              </span>
            </button>
          </div>

          {/* Contextual Sub-filters */}
          {viewMode === 'all' && (
            <div className="flex items-center gap-1 overflow-x-auto max-w-full" role="tablist" aria-label="Filtrer les commandes par statut">
              {[
                { key: 'all', label: 'Toutes', count: orders.length },
                ...ORDER_STATUSES.map((s) => ({
                  key: s.value,
                  label: s.label,
                  count: orders.filter((o) => o.status === s.value).length,
                })),
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === item.key}
                  onClick={() => setStatusFilter(item.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                    statusFilter === item.key ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-700 hover:bg-white/45'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono-num text-[11px] text-slate-500">{item.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {viewMode === 'courier' && (
            <button
              type="button"
              data-testid="courier-whatsapp-sheet-btn"
              onClick={() => setDispatchModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium whitespace-nowrap shrink-0 shadow-sm accordee-transition"
            >
              <WhatsappIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Feuille tournée</span>
              <span className="sm:hidden">Tournée</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCreateError('')
              setCreateOpen(true)
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 accordee-transition"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Nouvelle commande</span>
          </button>
        </div>
      </div>

      {/* Main Orders Workspace */}
      <div className="p-4 md:p-6 space-y-5 flex-1 overflow-y-auto accordee-scroll">
        {viewMode === 'courier' ? (
          <>
            {/* Courier Dispatch KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">Colis à livrer</div>
                <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num" data-testid="courier-kpi-pending">
                  {courierSummary.pendingDeliveriesCount}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num">
                  Dont {courierSummary.inTransitCount} en route
                </div>
              </div>

              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">À encaisser à la livraison</div>
                <div className="mt-1 text-[22px] font-semibold text-amber-700 font-mono-num" data-testid="courier-kpi-cod">
                  {formatCompactCfa(courierSummary.codToCollectCfa)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num">
                  {courierSummary.codOrdersCount} colis COD
                </div>
              </div>

              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">Encaissés aujourd’hui</div>
                <div className="mt-1 text-[22px] font-semibold text-emerald-700 font-mono-num" data-testid="courier-kpi-collected">
                  {formatCompactCfa(courierSummary.collectedTodayCfa)}
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-mono-num">{courierSummary.deliveredTodayCount} livrée{courierSummary.deliveredTodayCount > 1 ? 's' : ''}</span>
                  <Link href="/caisse" className="text-emerald-800 font-medium hover:underline">
                    Voir Caisse →
                  </Link>
                </div>
              </div>

              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">DHL & Extérieur</div>
                <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">
                  {courierSummary.dhlCount}
                </div>
                <div className="text-[11px] text-slate-500">Abidjan · Paris Express</div>
              </div>
            </div>

            {/* Courier Tour Shell */}
            <section
              aria-label="Tournée coursiers et paiements à la livraison"
              className="liquid-glass-shell rounded-[20px] overflow-hidden"
            >
              {/* Toolbar */}
              <div className="px-4 py-3 border-b border-white/75 bg-white/25 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtrer la tournée">
                  {[
                    { key: 'pending', label: 'À livrer', count: courierSummary.pendingDeliveriesCount },
                    { key: 'cod', label: 'À encaisser (COD)', count: courierSummary.codOrdersCount },
                    { key: 'dhl', label: 'DHL / Export', count: courierSummary.dhlCount },
                    { key: 'delivered', label: 'Livrées & encaissées', count: deliveredCount },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={courierFilter === tab.key}
                      data-testid={`courier-filter-${tab.key}`}
                      onClick={() => setCourierFilter(tab.key)}
                      className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12px] font-medium whitespace-nowrap accordee-transition ${
                        courierFilter === tab.key
                          ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                          : 'text-slate-700 hover:bg-white/50'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="font-mono-num text-[11px] text-slate-500">{tab.count}</span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    aria-label="Filtrer par quartier ou zone"
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="h-9 px-2.5 rounded-xl liquid-glass-input text-[12px] text-slate-800 outline-none"
                  >
                    <option value="all">Toutes les zones (Ouaga + DHL)</option>
                    {availableZones.map((zone) => (
                      <option key={zone} value={zone}>{zone}</option>
                    ))}
                  </select>

                  <label className="flex items-center gap-2 h-9 px-3 rounded-xl liquid-glass-input flex-1 sm:w-60">
                    <SearchIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cliente, N°, coursier, quartier…"
                      className="w-full text-[12px] text-slate-900 placeholder:text-slate-500 outline-none bg-transparent"
                    />
                  </label>
                </div>
              </div>

              {/* Dispatch Cards Grid */}
              <div className="p-4 bg-white/15 backdrop-blur-lg">
                {loading ? (
                  <div className="py-10 text-center text-[13px] text-slate-500">Chargement de la tournée…</div>
                ) : courierOrders.length === 0 ? (
                  <div className="py-12 text-center space-y-2.5">
                    <TruckIcon className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-[13px] text-slate-600">
                      Aucun colis dans cette sélection pour le moment.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {courierOrders.map((order) => {
                      const statusMeta = getOrderStatusMeta(order.status)
                      const zone = inferOrderDeliveryZone(order)
                      const courier = inferOrderCourier(order)
                      const remaining = computeOrderRemainingToCollect(order)
                      const paidAmount = getOrderCollectedAmount(order)
                      const payStatus = getOrderPaymentStatus(order)
                      const selectedCollectMethod = normalizePaymentMethod(
                        collectMethodByOrder[order.id] || order.payment_method || 'especes'
                      )
                      const isDelivered = order.status === 'livree'
                      const isUpdating = updatingOrderId === order.id
                      const dhlExport = isDhlOrExportOrder(order)

                      return (
                        <article
                          key={order.id}
                          data-testid={`courier-card-${order.order_number}`}
                          className="p-4 rounded-2xl liquid-glass-card flex flex-col justify-between gap-3.5"
                        >
                          {/* Header: Order # + Status + Payment State + Full-width Zone */}
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setDrawerOrderId(order.id)}
                                  className="font-mono-num text-[13.5px] font-bold text-slate-900 hover:text-emerald-800"
                                >
                                  {order.order_number}
                                </button>
                                <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusMeta.bg}`}>
                                  {statusMeta.label}
                                </span>
                                {dhlExport && order.tracking_ref && (
                                  <span className="font-mono-num text-[11px] text-slate-600">
                                    #{order.tracking_ref}
                                  </span>
                                )}
                              </div>

                              {/* Single Semantic Payment Indicator */}
                              <div className="shrink-0">
                                {isDelivered || remaining === 0 ? (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-semibold">
                                    <CheckIcon className="w-3 h-3" />
                                    <span>Encaissé · {getPaymentMethodMeta(order.payment_method).shortLabel}</span>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/90 text-amber-900 text-[11px] font-semibold font-mono-num">
                                    <WalletIcon className="w-3 h-3" />
                                    <span>À encaisser : {formatCfa(remaining)}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-slate-700">
                              <MapPinIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span className="font-medium">{zone}</span>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              <span className="text-slate-500 font-mono-num whitespace-nowrap">
                                Échéance {formatShortDate(order.expected_date)}
                              </span>
                            </div>
                          </div>

                          {/* Client & Items Block */}
                          <div className="p-3 rounded-xl bg-white/55 border border-white/85 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold text-slate-900 shrink-0"
                                style={{ background: getAvatarGradient(order.customer_name) }}
                              >
                                {getInitials(order.customer_name)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-slate-900 truncate">
                                  {order.customer_name}
                                </div>
                                <div className="text-[11.5px] font-mono-num text-slate-600 truncate">
                                  {order.customer_phone || 'Téléphone non renseigné'}
                                </div>
                                <div className="text-[11.5px] text-slate-600 truncate mt-0.5">
                                  {(order.items || []).map((i) => `${i.qty}× ${i.product_name}`).join(', ')}
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0 font-mono-num">
                              <div className="text-[13.5px] font-bold text-slate-900">{formatCfa(order.total)}</div>
                              {payStatus === 'partial' && paidAmount > 0 && !isDelivered && (
                                <div className="text-[10.5px] text-emerald-700">
                                  Acompte {formatCompactCfa(paidAmount)}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Courier Assignment & 1-Tap Collection Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <select
                                aria-label={`Coursier pour ${order.order_number}`}
                                disabled={isUpdating || isDelivered}
                                value={courier}
                                onChange={(e) =>
                                  patchOrder(
                                    order.id,
                                    { courier_name: e.target.value },
                                    `Coursier mis à jour : ${e.target.value}.`
                                  )
                                }
                                className="h-8 px-2 rounded-lg liquid-glass-input text-[11.5px] font-medium text-slate-800 outline-none max-w-[165px]"
                              >
                                {Array.from(new Set([...COURIER_PRESETS, courier])).map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => openWhatsAppMessage(buildClientCourierNotification(order), order.customer_phone)}
                                title="Prévenir la cliente sur WhatsApp"
                                aria-label={`Prévenir ${order.customer_name} sur WhatsApp`}
                                className="h-8 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-emerald-800 hover:bg-white inline-flex items-center gap-1 shrink-0"
                              >
                                <WhatsappIcon className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Cliente</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setDrawerOrderId(order.id)}
                                className="h-8 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-700 hover:bg-white shrink-0"
                              >
                                Détails
                              </button>

                              <button
                                type="button"
                                onClick={() => handleExportInvoice(order)}
                                title="Exporter / Imprimer la facture PDF"
                                aria-label={`Facture PDF pour ${order.order_number}`}
                                className="h-8 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-700 hover:text-slate-950 hover:bg-white inline-flex items-center gap-1 shrink-0"
                              >
                                <PrinterIcon className="w-3.5 h-3.5 text-slate-600" />
                                <span className="hidden sm:inline">Facture</span>
                              </button>
                            </div>

                            {!isDelivered ? (
                              <div className="flex items-center gap-1.5 ml-auto">
                                {remaining > 0 && (
                                  <select
                                    aria-label={`Moyen d'encaissement pour ${order.order_number}`}
                                    disabled={isUpdating}
                                    value={selectedCollectMethod}
                                    onChange={(e) =>
                                      setCollectMethodByOrder((prev) => ({
                                        ...prev,
                                        [order.id]: e.target.value,
                                      }))
                                    }
                                    className="h-8 px-2 rounded-lg liquid-glass-input text-[11.5px] font-medium text-slate-800 outline-none"
                                  >
                                    {PAYMENT_METHODS.map((pm) => (
                                      <option key={pm.value} value={pm.value}>{pm.shortLabel}</option>
                                    ))}
                                  </select>
                                )}

                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  data-testid={`deliver-collect-btn-${order.order_number}`}
                                  onClick={() => handleDeliverAndCollect(order)}
                                  className="h-8 px-3 rounded-lg liquid-glass-btn-primary text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                                >
                                  <CheckIcon className="w-3.5 h-3.5" />
                                  <span>{remaining > 0 ? 'Livré & encaissé' : 'Confirmer livraison'}</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-500 font-mono-num ml-auto">
                                {order.collected_at ? `Encaissée le ${formatShortDate(order.collected_at)}` : 'Livrée & soldée'}
                              </span>
                            )}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Compact Tabular KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">Commandes en cours</div>
                <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">{summary.activeOrders}</div>
              </div>
              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">Retouches atelier</div>
                <div className="mt-1 text-[22px] font-semibold text-amber-700 font-mono-num">{retoucheCount}</div>
              </div>
              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">À encaisser (coursiers)</div>
                <div className="mt-1 text-[22px] font-semibold text-emerald-700 font-mono-num">
                  {formatCompactCfa(courierSummary.codToCollectCfa)}
                </div>
              </div>
              <div className="p-4 rounded-2xl liquid-glass-card">
                <div className="text-[12px] text-slate-600">Volume actif</div>
                <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">{formatCompactCfa(summary.ordersVolume)}</div>
              </div>
            </div>

            {/* Main Styled Table Container using liquid-glass-shell */}
            <section
              aria-label="Tableau de suivi des commandes clients"
              className="liquid-glass-shell rounded-[20px] overflow-hidden"
            >
              {/* Table Search & Summary Toolbar */}
              <div className="px-4 py-3 border-b border-white/75 bg-white/25 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 h-9 px-3 rounded-xl liquid-glass-input w-full sm:w-80">
                  <SearchIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher N°, cliente, article, livraison…"
                    className="w-full text-[12.5px] text-slate-900 placeholder:text-slate-500 outline-none bg-transparent"
                  />
                </label>
                <div className="flex items-center gap-4 text-[12px] text-slate-800 font-mono-num">
                  <span>{visibleOrders.length} commande{visibleOrders.length > 1 ? 's' : ''}</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span>CA livré : <strong className="text-emerald-800">{formatCompactCfa(summary.deliveredRevenue)}</strong></span>
                </div>
              </div>

              {/* Styled Orders Data Table */}
              <div className="overflow-x-auto bg-white/15 backdrop-blur-lg">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/75 bg-white/30 text-[11px] font-semibold uppercase tracking-wider text-slate-700 whitespace-nowrap">
                      <th className="py-2.5 pl-4 pr-2.5">
                        <button
                          type="button"
                          onClick={() => handleSort('order_number')}
                          className="inline-flex items-center gap-1 hover:text-slate-950"
                        >
                          <span>N° Commande</span>
                          {sortBy === 'order_number' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5">
                        <button
                          type="button"
                          onClick={() => handleSort('customer_name')}
                          className="inline-flex items-center gap-1 hover:text-slate-950"
                        >
                          <span>Cliente</span>
                          {sortBy === 'customer_name' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5">Articles</th>
                      <th className="py-2.5 px-2.5">
                        <button
                          type="button"
                          onClick={() => handleSort('expected_date')}
                          className="inline-flex items-center gap-1 hover:text-slate-950"
                        >
                          <span>Livraison & Échéance</span>
                          {sortBy === 'expected_date' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('total')}
                          className="inline-flex items-center gap-1 hover:text-slate-950 ml-auto"
                        >
                          <span>Montant</span>
                          {sortBy === 'total' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                        </button>
                      </th>
                      <th className="py-2.5 px-2.5">
                        <button
                          type="button"
                          onClick={() => handleSort('status')}
                          className="inline-flex items-center gap-1 hover:text-slate-950"
                        >
                          <span>Statut dynamique</span>
                          {sortBy === 'status' && <span>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                        </button>
                      </th>
                      <th className="py-2.5 pl-2.5 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.06] text-[12.5px]">
                    {loading ? (
                      <TableRowsSkeleton rows={4} colSpan={7} />
                    ) : visibleOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center">
                          <div className="space-y-2.5">
                            <OrdersIcon className="w-7 h-7 text-slate-400 mx-auto" />
                            <p className="text-[13px] text-slate-600">
                              Aucune commande ne correspond à ce filtre.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setCreateError('')
                                setCreateOpen(true)
                              }}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
                            >
                              <PlusIcon className="w-3.5 h-3.5" />
                              <span>Enregistrer une commande</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      visibleOrders.map((order) => {
                        const statusMeta = getOrderStatusMeta(order.status)
                        const progress = getOrderStepProgress(order.status)
                        const nextStatus = getNextOrderStatus(order.status)
                        const nextMeta = nextStatus ? getOrderStatusMeta(nextStatus) : null
                        const isUpdating = updatingOrderId === order.id
                        const isDrawerSelected = drawerOrderId === order.id
                        const remaining = computeOrderRemainingToCollect(order)

                        return (
                          <tr
                            key={order.id}
                            className={`accordee-transition ${
                              isDrawerSelected ? 'bg-white/60' : 'hover:bg-white/40'
                            }`}
                          >
                            <td className="py-3 pl-4 pr-2.5 align-middle whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setDrawerOrderId(order.id)}
                                className="text-left group"
                              >
                                <div className="font-mono-num font-semibold text-slate-900 group-hover:text-emerald-800 whitespace-nowrap">
                                  {order.order_number}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {getSourceMeta(order.channel).label}
                                </div>
                              </button>
                            </td>

                            <td className="py-3 px-2.5 align-middle">
                              <button
                                type="button"
                                onClick={() => setDrawerOrderId(order.id)}
                                className="flex items-center gap-2 text-left min-w-0"
                              >
                                <span
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[10.5px] font-semibold text-slate-900 shrink-0"
                                  style={{ background: getAvatarGradient(order.customer_name) }}
                                >
                                  {getInitials(order.customer_name)}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 truncate max-w-[130px]">{order.customer_name}</div>
                                  <div className="text-[11px] text-slate-500 font-mono-num whitespace-nowrap">
                                    {order.customer_phone || 'Sans numéro'}
                                  </div>
                                </div>
                              </button>
                            </td>

                            <td className="py-3 px-2.5 align-middle max-w-[160px]">
                              <div className="text-slate-900 truncate">
                                {(order.items || []).map((i) => `${i.qty}× ${i.product_name}`).join(', ')}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {(order.items || []).map((i) => i.variant).filter(Boolean).join(' · ') || 'Standard'}
                              </div>
                            </td>

                            <td className="py-3 px-2.5 align-middle max-w-[165px]">
                              <div className="text-slate-800 truncate">{inferOrderDeliveryZone(order)}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {inferOrderCourier(order)} · {formatShortDate(order.expected_date)}
                              </div>
                            </td>

                            <td className="py-3 px-2.5 align-middle text-right font-mono-num whitespace-nowrap">
                              <div className="font-semibold text-slate-900">{formatCfa(order.total)}</div>
                              {order.status !== 'annulee' && (
                                <div className={`text-[10.5px] ${remaining > 0 ? 'text-amber-700 font-medium' : 'text-emerald-700'}`}>
                                  {remaining > 0
                                    ? `COD ${formatCompactCfa(remaining)}`
                                    : `Encaissé · ${getPaymentMethodMeta(order.payment_method).shortLabel}`}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-2.5 align-middle">
                              <div className="flex items-center gap-1.5">
                                <div className="space-y-1">
                                  <select
                                    aria-label={`Statut de la commande ${order.order_number}`}
                                    disabled={isUpdating}
                                    value={order.status}
                                    onChange={(e) => handleStatusChange(order.id, e.target.value)}
                                    className={`h-7 w-[126px] px-2 rounded-lg text-[11.5px] font-medium border outline-none accordee-transition ${statusMeta.bg}`}
                                  >
                                    {ORDER_STATUSES.map((st) => (
                                      <option key={st.value} value={st.value}>
                                        {st.label}
                                      </option>
                                    ))}
                                  </select>
                                  <div className="flex items-center gap-1" aria-label={`Progression ${progress.stepIndex} sur ${progress.totalSteps}`}>
                                    {ORDER_FLOW_STEPS.map((stepKey, idx) => {
                                      const activeStep = !progress.isCancelled && idx < progress.stepIndex
                                      return (
                                        <span
                                          key={stepKey}
                                          className="h-1 w-[27px] rounded-full accordee-transition"
                                          style={{
                                            backgroundColor: activeStep ? statusMeta.color : 'rgba(148, 163, 184, 0.3)',
                                          }}
                                        />
                                      )
                                    })}
                                  </div>
                                </div>

                                {nextMeta && (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleStatusChange(order.id, nextStatus)}
                                    title={`Passer à : ${nextMeta.label}`}
                                    aria-label={`Passer ${order.order_number} à ${nextMeta.label}`}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-lg liquid-glass-pill text-[11px] font-medium text-slate-700 hover:text-slate-950 hover:bg-white whitespace-nowrap shrink-0 accordee-transition"
                                  >
                                    <span>Avancer</span>
                                    <ArrowRightIcon className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="py-3 pl-2.5 pr-4 align-middle text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleExportInvoice(order)}
                                  title="Exporter / Imprimer la facture PDF"
                                  aria-label={`Facture PDF pour ${order.order_number}`}
                                  className="h-7 px-2 rounded-lg liquid-glass-pill text-[11px] font-medium text-slate-700 hover:text-slate-950 hover:bg-white inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <PrinterIcon className="w-3.5 h-3.5 text-slate-600" />
                                  <span>Facture</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDrawerOrderId(order.id)}
                                  className="h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-800 hover:bg-white whitespace-nowrap"
                                >
                                  Détails
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOrder(order.id)}
                                  aria-label={`Supprimer commande ${order.order_number}`}
                                  className="w-7 h-7 rounded-lg liquid-glass-pill text-slate-500 hover:text-red-600 flex items-center justify-center shrink-0"
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Interactive Order Detail Drawer */}
      {drawerOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Détail commande ${drawerOrder.order_number}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawerOrderId(null)
          }}
        >
          <div className="w-full max-w-md h-full liquid-glass-modal border-l border-white/90 p-6 overflow-y-auto accordee-scroll space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[12px] font-mono-num text-slate-600">
                  {drawerOrder.order_number} <span aria-hidden="true">·</span> Prévue {formatShortDate(drawerOrder.expected_date)}
                </div>
                <h2 className="text-[19px] font-semibold text-slate-900 mt-0.5">{drawerOrder.customer_name}</h2>
                <div className="text-[12.5px] text-slate-600 mt-0.5">
                  {drawerOrder.customer_phone || 'Sans numéro'} <span aria-hidden="true">·</span> {getSourceMeta(drawerOrder.channel).label}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOrderId(null)}
                aria-label="Fermer le détail de la commande"
                className="p-1.5 rounded-lg liquid-glass-pill text-slate-600 hover:text-slate-950"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
              <div className="text-[12px] font-medium text-slate-700">Workflow & statut dynamique</div>
              <div className="grid grid-cols-2 gap-2">
                {ORDER_STATUSES.map((st) => {
                  const isCurrent = drawerOrder.status === st.value
                  return (
                    <button
                      key={st.value}
                      type="button"
                      onClick={() => handleStatusChange(drawerOrder.id, st.value)}
                      className={`flex items-center justify-between px-3 h-9 rounded-xl text-[12px] font-medium border accordee-transition ${
                        isCurrent
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'liquid-glass-pill text-slate-700 hover:bg-white'
                      }`}
                    >
                      <span>{st.label}</span>
                      {isCurrent && <CheckIcon className="w-3.5 h-3.5" />}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Livraison, Coursier & Paiement COD */}
            <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-slate-800">Livraison, coursier & encaissement</span>
                <span className="text-[11px] font-mono-num font-semibold text-amber-800">
                  {computeOrderRemainingToCollect(drawerOrder) > 0
                    ? `À encaisser : ${formatCfa(computeOrderRemainingToCollect(drawerOrder))}`
                    : `Encaissé (${getPaymentMethodMeta(drawerOrder.payment_method).shortLabel})`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600">Zone / Quartier</span>
                  <select
                    value={inferOrderDeliveryZone(drawerOrder)}
                    onChange={(e) =>
                      patchOrder(drawerOrder.id, { delivery_zone: e.target.value }, `Zone mise à jour : ${e.target.value}.`)
                    }
                    className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[12px] outline-none"
                  >
                    {Array.from(new Set([...OUAGA_DELIVERY_ZONES, inferOrderDeliveryZone(drawerOrder)])).map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600">Coursier / Transport</span>
                  <select
                    value={inferOrderCourier(drawerOrder)}
                    onChange={(e) =>
                      patchOrder(drawerOrder.id, { courier_name: e.target.value }, `Coursier assigné : ${e.target.value}.`)
                    }
                    className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[12px] outline-none"
                  >
                    {Array.from(new Set([...COURIER_PRESETS, inferOrderCourier(drawerOrder)])).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600">Statut paiement</span>
                  <select
                    value={getOrderPaymentStatus(drawerOrder)}
                    disabled={drawerOrder.status === 'livree'}
                    onChange={(e) =>
                      patchOrder(
                        drawerOrder.id,
                        { payment_status: e.target.value },
                        `Paiement : ${getPaymentStatusMeta(e.target.value).label}.`
                      )
                    }
                    className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[12px] outline-none"
                  >
                    {PAYMENT_STATUSES.map((ps) => (
                      <option key={ps.value} value={ps.value}>{ps.shortLabel}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600">Moyen de règlement</span>
                  <select
                    value={normalizePaymentMethod(drawerOrder.payment_method)}
                    onChange={(e) =>
                      patchOrder(
                        drawerOrder.id,
                        { payment_method: e.target.value },
                        `Moyen : ${getPaymentMethodMeta(e.target.value).label}.`
                      )
                    }
                    className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[12px] outline-none"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.value} value={pm.value}>{pm.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              {drawerOrder.status !== 'livree' && drawerOrder.status !== 'annulee' && (
                <button
                  type="button"
                  disabled={updatingOrderId === drawerOrder.id}
                  onClick={() => handleDeliverAndCollect(drawerOrder)}
                  className="w-full h-9 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <CheckIcon className="w-4 h-4" />
                  <span>
                    {computeOrderRemainingToCollect(drawerOrder) > 0
                      ? `Livré & encaissé (${formatCfa(computeOrderRemainingToCollect(drawerOrder))})`
                      : 'Confirmer la livraison'}
                  </span>
                </button>
              )}
            </div>

            <div className="p-4 rounded-2xl liquid-glass-card space-y-2.5">
              <div className="text-[12px] font-medium text-slate-700">Articles commandés</div>
              <div className="divide-y divide-slate-900/[0.06]">
                {(drawerOrder.items || []).map((item, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between gap-2 text-[13px]">
                    <div>
                      <div className="font-medium text-slate-900">{item.product_name}</div>
                      <div className="text-[11.5px] text-slate-500">
                        Qté {item.qty} <span aria-hidden="true">·</span> {item.variant || 'Standard'}
                      </div>
                    </div>
                    <span className="font-mono-num font-medium text-slate-900">
                      {formatCfa(item.qty * item.unit_price)}
                    </span>
                  </div>
                ))}
              </div>
              {Number(drawerOrder.discount_cfa) > 0 && (
                <div className="pt-2 border-t border-slate-900/[0.06] flex items-center justify-between text-[12px] text-emerald-800">
                  <span>{drawerOrder.discount_reason || 'Remise accordée'}</span>
                  <span className="font-mono-num font-semibold">-{formatCfa(drawerOrder.discount_cfa)}</span>
                </div>
              )}
              <div className="pt-2.5 border-t border-slate-900/[0.08] flex items-center justify-between text-[14px] font-semibold">
                <span className="text-slate-700">Total commande</span>
                <span className="font-mono-num text-emerald-700">{formatCfa(drawerOrder.total)}</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl liquid-glass-card space-y-2 text-[12.5px]">
              <div className="font-medium text-slate-800">Mode de livraison & notes</div>
              <div className="text-slate-700">{drawerOrder.delivery_method}</div>
              {drawerOrder.tracking_ref && (
                <div className="font-mono-num text-[12px] text-slate-600">Suivi : {drawerOrder.tracking_ref}</div>
              )}
              {drawerOrder.notes && <p className="text-slate-600 pt-1">{drawerOrder.notes}</p>}
              <button
                type="button"
                onClick={() => openWhatsAppMessage(buildClientCourierNotification(drawerOrder), drawerOrder.customer_phone)}
                className="mt-2 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium"
              >
                <WhatsappIcon className="w-3.5 h-3.5" />
                <span>Prévenir {drawerOrder.customer_name.split(' ')[0]} sur WhatsApp</span>
              </button>
            </div>

            {/* Facture PDF & Reçu officiel de vente */}
            <div className="p-4 rounded-2xl liquid-glass-card space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <DocumentTextIcon className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-[12.5px] font-semibold text-slate-900">
                      Facture officielle ({getInvoiceNumber(drawerOrder)})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Format A4 / PDF officiel Maryline avec récapitulatif
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleExportInvoice(drawerOrder)}
                  className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  <span>Exporter PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setInvoiceModalOrder(drawerOrder)}
                  className="h-9 px-3 rounded-xl liquid-glass-pill hover:bg-white text-slate-800 text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <DocumentTextIcon className="w-3.5 h-3.5 text-slate-600" />
                  <span>Aperçu</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => openWhatsAppMessage(buildInvoiceWhatsAppShareText(drawerOrder), drawerOrder.customer_phone)}
                className="w-full h-8 px-3 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200/80 text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <WhatsappIcon className="w-3.5 h-3.5" />
                <span>Partager le récapitulatif sur WhatsApp</span>
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => handleDeleteOrder(drawerOrder.id)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-red-50 text-red-700 border border-red-200/80 text-[12.5px] font-medium hover:bg-red-100"
              >
                <TrashIcon className="w-3.5 h-3.5" />
                <span>Supprimer la commande</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Courier Sheet Modal */}
      {dispatchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Feuille de tournée coursier WhatsApp"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDispatchModalOpen(false)
          }}
        >
          <div className="w-full max-w-lg liquid-glass-modal rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/80 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                  <TruckIcon className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-slate-900">Feuille de tournée coursier</h2>
                  <p className="text-[11.5px] text-slate-500">
                    Prête à copier ou envoyer sur WhatsApp au livreur
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDispatchModalOpen(false)}
                aria-label="Fermer la feuille de tournée"
                className="p-1.5 rounded-lg liquid-glass-pill text-slate-600"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-300 font-mono text-[11.5px] leading-relaxed max-h-80 overflow-y-auto whitespace-pre-wrap select-all">
              {dispatchWhatsAppText}
            </pre>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(dispatchWhatsAppText)
                    flash('Feuille de tournée copiée dans le presse-papier.')
                  }
                }}
                className="h-9 px-3.5 rounded-lg liquid-glass-pill text-[12.5px] font-medium text-slate-700 inline-flex items-center gap-1.5"
              >
                <CopyIcon className="w-3.5 h-3.5" />
                <span>Copier</span>
              </button>
              <button
                type="button"
                onClick={() => openWhatsAppMessage(dispatchWhatsAppText)}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5"
              >
                <WhatsappIcon className="w-4 h-4" />
                <span>Envoyer au coursier</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice PDF In-App Preview Modal */}
      {invoiceModalOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Aperçu facture ${getInvoiceNumber(invoiceModalOrder)}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setInvoiceModalOrder(null)
          }}
        >
          <div className="w-full max-w-4xl max-h-[92vh] flex flex-col liquid-glass-modal rounded-2xl overflow-hidden shadow-2xl border border-white/80">
            <div className="px-5 py-3.5 border-b border-white/80 bg-white/40 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <PrinterIcon className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-slate-900">
                    Facture {getInvoiceNumber(invoiceModalOrder)} · {invoiceModalOrder.customer_name}
                  </h2>
                  <p className="text-[11.5px] text-slate-500">
                    Document officiel pour commande et encaissement boutique
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportOrderInvoicePdf(invoiceModalOrder)}
                  className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  <span>Imprimer / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => openWhatsAppMessage(buildInvoiceWhatsAppShareText(invoiceModalOrder), invoiceModalOrder.customer_phone)}
                  className="h-8 px-3 rounded-lg liquid-glass-pill hover:bg-white text-slate-800 text-[12px] font-medium inline-flex items-center gap-1.5"
                >
                  <WhatsappIcon className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceModalOrder(null)}
                  aria-label="Fermer l'aperçu facture"
                  className="p-1.5 rounded-lg liquid-glass-pill text-slate-600 hover:text-slate-950"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[500px] max-h-[70vh] p-3 bg-slate-100/60 overflow-hidden">
              <iframe
                srcDoc={generateOrderInvoiceHtml(invoiceModalOrder)}
                title={`Facture ${getInvoiceNumber(invoiceModalOrder)}`}
                className="w-full h-full rounded-xl bg-white shadow-sm border border-slate-200"
              />
            </div>

            <div className="px-5 py-2.5 border-t border-white/80 bg-white/30 flex items-center justify-between text-[11.5px] text-slate-600">
              <span>💡 Pour enregistrer en PDF : cliquez sur <strong>Imprimer / PDF</strong> puis sélectionnez <strong>« Enregistrer au format PDF »</strong>.</span>
              <button
                type="button"
                onClick={() => setInvoiceModalOrder(null)}
                className="px-3 py-1 rounded-lg liquid-glass-pill hover:bg-white text-slate-700 font-medium"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Order Modal with VIP Discount Guardrail, Live Stock & Courier/COD */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Nouvelle commande"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false)
          }}
        >
          <form
            onSubmit={handleCreateOrder}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto accordee-scroll liquid-glass-modal rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-slate-900">Enregistrer une commande boutique</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Fermer la nouvelle commande"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/60"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-[12.5px]" role="alert">
                {createError}
              </div>
            )}

            <label className="block space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-slate-700">Prospect / Client CRM lié (optionnel)</span>
                {linkedLoyalty && (
                  <span className="text-[11.5px] font-semibold text-emerald-800">
                    {linkedLoyalty.tierMeta.shortLabel} · {linkedLoyalty.orderCount} cmd{linkedLoyalty.orderCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <select
                value={form.lead_id}
                onChange={(e) => {
                  const lead = leads.find((l) => String(l.id) === e.target.value)
                  setForm({
                    ...form,
                    lead_id: e.target.value,
                    customer_name: lead?.nom || form.customer_name,
                    customer_phone: lead?.telephone || form.customer_phone,
                  })
                }}
                className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
              >
                <option value="">Saisie libre…</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>{l.nom || l.telephone}</option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Cliente *</span>
                <input
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  placeholder="Ex. Aminata Diallo"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Téléphone</span>
                <input
                  value={form.customer_phone}
                  onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                  placeholder="+226 70…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-2 block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Article catalogue *</span>
                <select
                  value={form.product_id || (selectedProduct ? String(selectedProduct.id) : '')}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      product_id: e.target.value,
                      unit_price: '',
                      discount_reason: '',
                      confirmBelowCost: false,
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCfa(p.price)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Quantité</span>
                <input
                  type="number"
                  min="1"
                  value={form.qty}
                  onChange={(e) => setForm({ ...form, qty: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                />
              </label>
            </div>

            {selectedStockInfo && (
              <div
                className={`text-[11.5px] font-mono-num px-3 py-1.5 rounded-lg border ${
                  orderQty > selectedStockInfo.availableStock
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-white/60 border-white/85 text-slate-700'
                }`}
              >
                Dispo immédiate : <strong>{selectedStockInfo.availableStock}</strong> · Réservé : {selectedStockInfo.reservedStock} · Stock physique : {selectedStockInfo.physicalStock}
                {orderQty > selectedStockInfo.availableStock && ' (quantité supérieure au disponible !)'}
              </div>
            )}

            {/* VIP Price Override & Margin Guardrail */}
            <div className="p-3.5 rounded-xl bg-white/55 border border-white/85 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-slate-800">
                  Tarif & Remise VIP (garde-fou marge)
                </span>
                <div className="flex items-center gap-1">
                  {[
                    { pct: 0, label: 'Normal' },
                    { pct: 10, label: '-10% VIP' },
                    { pct: 15, label: '-15% VIP' },
                  ].map((preset) => (
                    <button
                      key={preset.pct}
                      type="button"
                      onClick={() => applyDiscountPreset(preset.pct)}
                      className="h-6 px-2 rounded-md liquid-glass-pill text-[11px] font-medium text-slate-700 hover:bg-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11.5px] font-medium text-slate-600">
                    Prix unitaire facturé (CFA)
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    aria-label="Prix unitaire facturé"
                    value={form.unit_price !== '' ? form.unit_price : String(selectedProduct?.price || '')}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        unit_price: e.target.value,
                        confirmBelowCost: false,
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11.5px] font-medium text-slate-600">
                    Motif remise (optionnel)
                  </span>
                  <input
                    value={form.discount_reason}
                    onChange={(e) => setForm({ ...form, discount_reason: e.target.value })}
                    placeholder="Ex. Geste fidélité VIP"
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                  />
                </label>
              </div>

              {guardrail && (guardrail.belowCost || guardrail.lowMargin || guardrail.discountCfa > 0) && (
                <div
                  role={guardrail.belowCost ? 'alert' : 'status'}
                  data-testid="order-margin-guardrail"
                  className={`p-2.5 rounded-lg border text-[12px] space-y-2 ${
                    guardrail.belowCost
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : guardrail.lowMargin
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="font-medium">{guardrail.message}</div>
                  {guardrail.belowCost && showMargins && (
                    <label className="flex items-center gap-2 text-[11.5px] font-semibold text-red-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.confirmBelowCost}
                        onChange={(e) => setForm({ ...form, confirmBelowCost: e.target.checked })}
                        className="rounded border-red-300"
                      />
                      <span>Autoriser exceptionnellement sous le seuil de rentabilité</span>
                    </label>
                  )}
                  {guardrail.belowCost && !showMargins && (
                    <div className="text-[11px] text-red-800">
                      Validation bloquée : augmentez le prix unitaire pour préserver la rentabilité.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Zone, Coursier & Paiement COD */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Zone / Quartier</span>
                <select
                  value={form.delivery_zone}
                  onChange={(e) => {
                    const zone = e.target.value
                    setForm((prev) => ({
                      ...prev,
                      delivery_zone: zone,
                      delivery_method: zone.includes('Showroom')
                        ? 'Showroom Ouaga 2000, Ouagadougou'
                        : zone.includes('DHL')
                          ? zone
                          : `Coursier ${zone}, Ouagadougou`,
                      courier_name: zone.includes('DHL')
                        ? 'DHL Express'
                        : zone.includes('Showroom')
                          ? 'Retrait Showroom'
                          : prev.courier_name === 'Retrait Showroom' || prev.courier_name === 'DHL Express'
                            ? 'Moussa (Coursier)'
                            : prev.courier_name,
                    }))
                  }}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                >
                  {OUAGA_DELIVERY_ZONES.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Coursier / Retrait</span>
                <select
                  value={form.courier_name}
                  onChange={(e) => setForm({ ...form, courier_name: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                >
                  {COURIER_PRESETS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Paiement</span>
                <select
                  value={form.payment_status}
                  onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps.value} value={ps.value}>{ps.label}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Moyen de règlement</span>
                <select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.value} value={pm.value}>{pm.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {form.payment_status === 'partial' && (
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Acompte déjà versé (CFA)</span>
                <input
                  type="number"
                  min="0"
                  max={previewTotal}
                  value={form.amount_paid}
                  onChange={(e) => setForm({ ...form, amount_paid: e.target.value })}
                  placeholder="Ex. 20000"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] font-mono-num outline-none"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Taille / Coloris</span>
                <input
                  value={form.variant}
                  onChange={(e) => setForm({ ...form, variant: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Réf. suivi / Précision</span>
                <input
                  value={form.tracking_ref}
                  onChange={(e) => setForm({ ...form, tracking_ref: e.target.value })}
                  placeholder="Ex. DHL-… ou repère"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between text-[13px]">
              <span className="text-slate-700">
                Total calculé
                {guardrail?.discountCfa > 0 ? ` (-${formatCfa(guardrail.discountCfa)})` : ''}
              </span>
              <span className="font-mono-num font-semibold text-emerald-800">{formatCfa(previewTotal)}</span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-slate-700"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting || isSubmitBlockedByMargin}
                className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium disabled:opacity-45"
              >
                {submitting ? 'Création…' : 'Valider la commande'}
              </button>
            </div>
          </form>
        </div>
      )}

      {notice && (
        <div role="status" className="fixed right-5 bottom-20 md:bottom-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[12.5px] shadow-lg max-w-[calc(100vw-2.5rem)]">
          {notice}
        </div>
      )}

      <LeadEditorModal open={leadEditorOpen} lead={null} onClose={() => setLeadEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
