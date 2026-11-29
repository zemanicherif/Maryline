import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import CrmShell from '../components/CrmShell'
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  OrdersIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import {
  ORDER_FLOW_STEPS,
  ORDER_STATUSES,
  computeCatalogSummary,
  computeOrderTotal,
  filterOrders,
  formatCfa,
  formatCompactCfa,
  formatShortDate,
  getAvatarGradient,
  getInitials,
  getNextOrderStatus,
  getOrderStatusMeta,
  getOrderStepProgress,
  getSourceMeta,
  sortOrders,
} from '../lib/crm-metrics'

export default function OrdersPage() {
  const router = useRouter()
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('expected_date')
  const [sortDir, setSortDir] = useState('asc')
  const [drawerOrderId, setDrawerOrderId] = useState(null)
  const [updatingOrderId, setUpdatingOrderId] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({
    lead_id: '',
    customer_name: '',
    customer_phone: '',
    product_id: '',
    qty: '1',
    variant: 'M',
    delivery_method: 'Showroom Plateau, Dakar',
    expected_date: '',
    notes: '',
  })

  async function loadData() {
    try {
      const [oRes, lRes] = await Promise.all([fetch('/api/orders'), fetch('/api/leads')])
      if (oRes.ok) {
        const data = await oRes.json()
        setOrders(data.orders || [])
        setProducts(data.products || [])
        setCounts(data.counts || null)
      }
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.new === '1') {
      setCreateOpen(true)
      if (router.query.productId) {
        setForm((prev) => ({ ...prev, product_id: String(router.query.productId) }))
      }
    }
  }, [router.isReady, router.query])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2600)
  }

  const visibleOrders = useMemo(() => {
    const filtered = filterOrders(orders, { status: statusFilter, search })
    return sortOrders(filtered, sortBy, sortDir)
  }, [orders, statusFilter, search, sortBy, sortDir])

  const drawerOrder = useMemo(
    () => orders.find((o) => o.id === drawerOrderId) || null,
    [orders, drawerOrderId]
  )

  const summary = useMemo(() => computeCatalogSummary(products, orders), [products, orders])
  const retoucheCount = useMemo(() => orders.filter((o) => o.status === 'retouche').length, [orders])
  const deliveredCount = useMemo(() => orders.filter((o) => o.status === 'livree').length, [orders])

  const selectedProduct = products.find((p) => String(p.id) === String(form.product_id)) || products[0] || null
  const previewTotal = computeOrderTotal([
    { qty: Number(form.qty) || 1, unit_price: selectedProduct?.price || 0 },
  ])

  function handleSort(column) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(column)
      setSortDir(column === 'total' ? 'desc' : 'asc')
    }
  }

  async function handleStatusChange(orderId, nextStatus) {
    setUpdatingOrderId(orderId)
    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, status: nextStatus }),
      })
      if (res.ok) {
        const data = await res.json()
        setOrders(data.orders || [])
        setCounts(data.counts || null)
        flash(`Statut mis à jour : ${getOrderStatusMeta(nextStatus).label}.`)
      }
    } finally {
      setUpdatingOrderId(null)
    }
  }

  async function handleCreateOrder(e) {
    e.preventDefault()
    if (!form.customer_name.trim() || !selectedProduct) return
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lead_id: form.lead_id || null,
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        delivery_method: form.delivery_method,
        expected_date: form.expected_date || undefined,
        notes: form.notes,
        items: [
          {
            product_id: selectedProduct.id,
            product_name: selectedProduct.name,
            variant: form.variant,
            qty: Number(form.qty) || 1,
            unit_price: selectedProduct.price,
          },
        ],
      }),
    })
    if (res.ok) {
      const data = await res.json()
      setOrders(data.orders || [])
      setProducts(data.products || [])
      setCounts(data.counts || null)
      setCreateOpen(false)
      setForm({
        lead_id: '',
        customer_name: '',
        customer_phone: '',
        product_id: '',
        qty: '1',
        variant: 'M',
        delivery_method: 'Showroom Plateau, Dakar',
        expected_date: '',
        notes: '',
      })
      flash(`Commande ${data.order.order_number} créée (${formatCfa(data.order.total)}).`)
    }
  }

  async function handleDeleteOrder(orderId) {
    const res = await fetch('/api/orders', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId }),
    })
    if (res.ok) {
      const data = await res.json()
      setOrders(data.orders || [])
      setCounts(data.counts || null)
      if (drawerOrderId === orderId) setDrawerOrderId(null)
      flash('Commande supprimée.')
    }
  }

  return (
    <CrmShell
      active="orders"
      breadcrumb="Suivi des commandes"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      {/* Top Status Filter Bar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filtrer les commandes par statut">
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
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                statusFilter === item.key ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-700 hover:bg-white/45'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono-num text-[11px] text-slate-500">{item.count}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Nouvelle commande</span>
        </button>
      </div>

      {/* Main Orders Workspace */}
      <div className="p-4 md:p-6 space-y-5 flex-1 overflow-y-auto accordee-scroll">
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
            <div className="text-[12px] text-slate-600">Commandes livrées</div>
            <div className="mt-1 text-[22px] font-semibold text-emerald-700 font-mono-num">{deliveredCount}</div>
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
                  [0, 1, 2, 3].map((idx) => (
                    <tr key={idx}>
                      <td colSpan={7} className="px-4 py-4">
                        <div className="h-7 rounded-lg bg-white/70 animate-pulse" />
                      </td>
                    </tr>
                  ))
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
                          onClick={() => setCreateOpen(true)}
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

                        <td className="py-3 px-2.5 align-middle max-w-[145px]">
                          <div className="text-slate-800 truncate">{order.delivery_method}</div>
                          <div className="text-[11px] font-mono-num text-slate-500 whitespace-nowrap">
                            Prévue {formatShortDate(order.expected_date)}
                          </div>
                        </td>

                        <td className="py-3 px-2.5 align-middle text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                          {formatCfa(order.total)}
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
              <div className="pt-2.5 border-t border-slate-900/[0.08] flex items-center justify-between text-[14px] font-semibold">
                <span className="text-slate-700">Total commande</span>
                <span className="font-mono-num text-emerald-700">{formatCfa(drawerOrder.total)}</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl liquid-glass-card space-y-1.5 text-[12.5px]">
              <div className="font-medium text-slate-800">Mode de livraison & notes</div>
              <div className="text-slate-700">{drawerOrder.delivery_method}</div>
              {drawerOrder.notes && <p className="text-slate-600 pt-1">{drawerOrder.notes}</p>}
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

      {/* Create Order Modal */}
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
          <form onSubmit={handleCreateOrder} className="w-full max-w-md liquid-glass-modal rounded-2xl p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-slate-900">Enregistrer une commande boutique</h2>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Prospect CRM lié (optionnel)</span>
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
                  placeholder="+221 77…"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-2 block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Article catalogue *</span>
                <select
                  value={form.product_id || (selectedProduct ? String(selectedProduct.id) : '')}
                  onChange={(e) => setForm({ ...form, product_id: e.target.value })}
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
                <span className="text-[12px] font-medium text-slate-700">Livraison</span>
                <input
                  value={form.delivery_method}
                  onChange={(e) => setForm({ ...form, delivery_method: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
                />
              </label>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between text-[13px]">
              <span className="text-slate-700">Total calculé</span>
              <span className="font-mono-num font-semibold text-emerald-800">{formatCfa(previewTotal)}</span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-slate-700">
                Annuler
              </button>
              <button type="submit" className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium">
                Valider la commande
              </button>
            </div>
          </form>
        </div>
      )}

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={leadEditorOpen} lead={null} onClose={() => setLeadEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
