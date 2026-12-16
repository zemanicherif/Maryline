import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/router'
import { AnimatePresence, motion } from 'framer-motion'
import CrmShell from '../components/CrmShell'
import ProductPhotoCarousel, {
  CAROUSEL_SLIDE_VARIANTS,
  CategoryStudioSilhouette,
} from '../components/ProductPhotoCarousel'
import ProductPhotoManager from '../components/ProductPhotoManager'
import WhatsappFollowUpModal from '../components/WhatsappFollowUpModal'
import VideoReelModal from '../components/VideoReelModal'
import { ProductCatalogSkeleton } from '../components/LiquidSkeleton'
import {
  BellIcon,
  ChevronIcon,
  CloseIcon,
  CustomersIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ProductsIcon,
  SearchIcon,
  TrashIcon,
  VideoReelIcon,
  WhatsappIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { canViewMargins } from '../lib/auth-session'
import { authFetch } from '../lib/client-auth'
import { safeNavigate } from '../lib/safe-navigation'
import {
  PRODUCT_CATEGORIES,
  computeCatalogSummary,
  computeProductMargin,
  computeProductSizeStockDetails,
  computeProductStockBreakdown,
  evaluateRestockWaitlist,
  filterProducts,
  formatCfa,
  formatCompactCfa,
  getAvatarGradient,
  getInitials,
  matchCustomersForProduct,
  parseProductVariantSizes,
} from '../lib/crm-metrics'
import {
  getNextCarouselIndex,
  normalizeProductPhotos,
} from '../lib/product-photos'
import { useTeamSession } from '../lib/team-session-context'

export default function ProductsPage() {
  const router = useRouter()
  const teamSession = useTeamSession()
  const activeMemberId = teamSession?.activeMember?.id || ''
  const photoSectionRef = useRef(null)

  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [leads, setLeads] = useState([])
  const [waitlist, setWaitlist] = useState([])
  const [videoBrand, setVideoBrand] = useState({
    boutiqueName: 'MARYLINE',
    boutiqueSubtitle: 'FP ONLINE STORE',
    businessPhone: '',
  })
  const [counts, setCounts] = useState(null)
  const [serverCanViewMargins, setServerCanViewMargins] = useState(false)
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Chemises',
    price: '',
    cost_price: '',
    stock: '5',
    variants: '',
    size_stocks: {},
    description: '',
    photos: [],
  })
  const [saving, setSaving] = useState(false)
  const [lightbox, setLightbox] = useState(null)
  const [matchModal, setMatchModal] = useState(null) // { product, matches, isNewArrival }
  const [waitlistModal, setWaitlistModal] = useState(null) // { product: product | null }
  const [waitlistForm, setWaitlistForm] = useState({
    product_id: '',
    lead_id: '',
    customer_name: '',
    customer_phone: '',
    desired_size: '',
    desired_color: '',
    notes: '',
    create_lead: true,
  })
  const [savingWaitlist, setSavingWaitlist] = useState(false)
  const [whatsappTarget, setWhatsappTarget] = useState(null) // { lead, initialMessage }
  const [videoProduct, setVideoProduct] = useState(null)
  const [lightboxFailedUrls, setLightboxFailedUrls] = useState({})
  const lightboxTouchRef = useRef(null)
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')

  const showMargins = Boolean(serverCanViewMargins && canViewMargins(teamSession?.activeMember))

  const loadData = useCallback(async () => {
    try {
      const [pRes, oRes, lRes, wRes, settingsRes] = await Promise.all([
        authFetch('/api/products'),
        authFetch('/api/orders'),
        authFetch('/api/leads'),
        authFetch('/api/restock-waitlist'),
        authFetch('/api/settings'),
      ])
      if (pRes.ok) {
        const data = await pRes.json()
        setProducts(data.products || [])
        setCounts(data.counts || null)
        setServerCanViewMargins(Boolean(data.canViewMargins))
      }
      if (oRes.ok) setOrders((await oRes.json()).orders || [])
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
      if (wRes.ok) setWaitlist((await wRes.json()).waitlist || [])
      if (settingsRes?.ok) {
        const { settings = {} } = await settingsRes.json()
        setVideoBrand({
          boutiqueName: settings.boutique_name || 'MARYLINE',
          boutiqueSubtitle: settings.boutique_subtitle || 'FP ONLINE STORE',
          businessPhone: settings.business_phone || '',
        })
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData, activeMemberId])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 3800)
  }

  const stockBreakdown = useMemo(
    () => computeProductStockBreakdown(products, orders, leads),
    [products, orders, leads]
  )

  const waitlistEval = useMemo(
    () => evaluateRestockWaitlist(waitlist, products, orders, leads),
    [waitlist, products, orders, leads]
  )

  const visibleProducts = useMemo(() => {
    const filtered = filterProducts(products, { category, stockFilter: 'all', search })
    if (stockFilter === 'all') return filtered
    return filtered.filter((p) => {
      const sb = stockBreakdown[p.id]
      const avail = sb ? sb.availableStock : Number(p.stock) || 0
      if (stockFilter === 'in_stock') return avail > 0
      if (stockFilter === 'low') return avail <= 3
      if (stockFilter === 'waitlist') {
        const w = waitlistEval.byProductId[p.id]
        return Boolean(w && (w.readyCount > 0 || w.waitingCount > 0))
      }
      return true
    })
  }, [products, category, stockFilter, search, stockBreakdown, waitlistEval])

  const summary = useMemo(() => computeCatalogSummary(products, orders), [products, orders])

  const stockTotals = useMemo(() => {
    let available = 0
    let reserved = 0
    let lowAvailable = 0
    for (const p of products) {
      if (p.active === false) continue
      const sb = stockBreakdown[p.id] || {
        physicalStock: Number(p.stock) || 0,
        reservedStock: 0,
        availableStock: Number(p.stock) || 0,
      }
      available += sb.availableStock
      reserved += sb.reservedStock
      if (sb.availableStock <= 3) lowAvailable += 1
    }
    return { available, reserved, lowAvailable }
  }, [products, stockBreakdown])

  const matchesByProductId = useMemo(() => {
    const map = {}
    for (const p of products) {
      map[p.id] = matchCustomersForProduct(p, leads, orders)
    }
    return map
  }, [products, leads, orders])

  const lightboxSlides = useMemo(
    () =>
      lightbox
        ? normalizeProductPhotos(lightbox.product?.photos, lightbox.product?.variants)
        : [],
    [lightbox]
  )

  function stepLightbox(direction) {
    setLightbox((prev) => {
      if (!prev || lightboxSlides.length <= 1) return prev
      return {
        ...prev,
        index: getNextCarouselIndex(prev.index, lightboxSlides.length, direction),
        direction: direction === 'prev' ? -1 : 1,
        zoomed: false,
      }
    })
  }

  function jumpLightbox(targetIndex) {
    setLightbox((prev) => {
      if (!prev) return prev
      const currentIdx = prev.index % Math.max(1, lightboxSlides.length)
      if (targetIndex === currentIdx) return prev
      return {
        ...prev,
        index: targetIndex,
        direction: targetIndex > currentIdx ? 1 : -1,
        zoomed: false,
      }
    })
  }

  function handleLightboxTouchStart(event) {
    if (lightboxSlides.length <= 1) return
    const touch = event.touches?.[0]
    if (!touch) return
    lightboxTouchRef.current = { x: touch.clientX, y: touch.clientY }
  }

  function handleLightboxTouchEnd(event) {
    const start = lightboxTouchRef.current
    lightboxTouchRef.current = null
    if (!start || lightboxSlides.length <= 1) return
    const touch = event.changedTouches?.[0]
    if (!touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      stepLightbox(dx < 0 ? 'next' : 'prev')
    }
  }

  useEffect(() => {
    if (!lightbox || !lightbox.autoPlay || lightboxSlides.length <= 1) return undefined
    const timer = window.setInterval(() => {
      setLightbox((prev) =>
        prev
          ? {
              ...prev,
              index: getNextCarouselIndex(prev.index, lightboxSlides.length, 'next'),
              direction: 1,
              zoomed: false,
            }
          : null
      )
    }, 3400)
    return () => window.clearInterval(timer)
  }, [lightbox?.product?.id, lightbox?.autoPlay, lightboxSlides.length])

  useEffect(() => {
    if (!modalOpen && !lightbox && !matchModal && !waitlistModal) return undefined
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (whatsappTarget) return
        if (waitlistModal) setWaitlistModal(null)
        else if (matchModal) setMatchModal(null)
        else if (lightbox) setLightbox(null)
        else if (modalOpen) setModalOpen(false)
      } else if (lightbox && lightboxSlides.length > 1) {
        if (e.key === 'ArrowRight') {
          setLightbox((prev) =>
            prev
              ? {
                  ...prev,
                  index: getNextCarouselIndex(prev.index, lightboxSlides.length, 'next'),
                  direction: 1,
                  zoomed: false,
                }
              : null
          )
        } else if (e.key === 'ArrowLeft') {
          setLightbox((prev) =>
            prev
              ? {
                  ...prev,
                  index: getNextCarouselIndex(prev.index, lightboxSlides.length, 'prev'),
                  direction: -1,
                  zoomed: false,
                }
              : null
          )
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalOpen, lightbox, matchModal, waitlistModal, whatsappTarget, lightboxSlides.length])

  function openNewModal() {
    setEditing(null)
    setForm({
      name: '',
      sku: '',
      category: 'Chemises',
      price: '',
      cost_price: '',
      stock: '5',
      variants: 'S, M, L',
      size_stocks: { S: 2, M: 2, L: 1 },
      description: '',
      photos: [],
    })
    setModalOpen(true)
  }

  function openEditModal(product, focusPhotos = false) {
    setEditing(product)
    const details = computeProductSizeStockDetails(product)
    const initialSizeStocks = {}
    for (const d of details) {
      initialSizeStocks[d.size] = d.stock
    }
    setForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      price: String(product.price),
      cost_price:
        showMargins && product.cost_price !== undefined && product.cost_price !== null
          ? String(product.cost_price)
          : '',
      stock: String(product.stock),
      variants: product.variants || '',
      size_stocks: initialSizeStocks,
      description: product.description || '',
      photos: normalizeProductPhotos(product.photos, product.variants),
    })
    setModalOpen(true)
    if (focusPhotos) {
      window.setTimeout(() => {
        photoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
    }
  }

  function openWaitlistModal(product = null, preferredSize = '') {
    const targetProduct = product || products[0] || null
    const parsedSizes = targetProduct ? parseProductVariantSizes(targetProduct.variants) : []
    const zeroSize = targetProduct
      ? computeProductSizeStockDetails(targetProduct).find((s) => s.stock === 0)?.size || ''
      : ''
    setWaitlistForm({
      product_id: targetProduct ? String(targetProduct.id) : '',
      lead_id: '',
      customer_name: '',
      customer_phone: '',
      desired_size: preferredSize || zeroSize || parsedSizes[0] || '',
      desired_color: '',
      notes: '',
      create_lead: true,
    })
    setWaitlistModal({ product })
  }

  async function handleSaveProduct(e) {
    e.preventDefault()
    if (!form.name.trim() || saving) return
    setSaving(true)
    try {
      const payload = {
        ...(editing ? { id: editing.id } : {}),
        name: form.name,
        sku: form.sku,
        category: form.category,
        price: Number(form.price) || 0,
        stock: Number(form.stock) || 0,
        size_stocks: form.size_stocks,
        variants: form.variants,
        description: form.description,
        photos: form.photos,
        ...(showMargins && form.cost_price !== '' ? { cost_price: Number(form.cost_price) || 0 } : {}),
      }
      const res = await authFetch('/api/products', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const data = await res.json()
        const nextProducts = data.products || []
        setProducts(nextProducts)
        setCounts(data.counts || null)
        setServerCanViewMargins(Boolean(data.canViewMargins))
        setModalOpen(false)
        if (!editing && data.product) {
          const suggested = matchCustomersForProduct(data.product, leads, orders)
          if (suggested.length > 0) {
            setMatchModal({ product: data.product, matches: suggested, isNewArrival: true })
            flash(`Nouvel arrivage ajouté · ${suggested.length} client(s) compatibles trouvés.`)
          } else {
            flash('Produit ajouté au catalogue.')
          }
        } else if (editing && data.product) {
          const updatedEval = evaluateRestockWaitlist(waitlist, nextProducts, orders, leads)
          const readyForProduct = updatedEval.byProductId[data.product.id]?.readyEntries || []
          if (readyForProduct.length > 0) {
            openWaitlistModal(data.product)
            flash(`Réassort détecté · ${readyForProduct.length} cliente(s) en attente à prévenir sur WhatsApp !`)
          } else {
            flash('Produit, tailles et photos mis à jour.')
          }
        } else {
          flash('Produit ajouté au catalogue.')
        }
      } else {
        flash('Impossible d’enregistrer le produit. Vérifiez la taille des images.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function adjustStock(product, delta) {
    const nextStock = Math.max(0, (Number(product.stock) || 0) + delta)
    const res = await authFetch('/api/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: product.id, stock: nextStock }),
    })
    if (res.ok) {
      const data = await res.json()
      const nextProducts = data.products || []
      setProducts(nextProducts)
      setCounts(data.counts || null)
      if (delta > 0) {
        const updatedEval = evaluateRestockWaitlist(waitlist, nextProducts, orders, leads)
        const readyForProduct = updatedEval.byProductId[product.id]?.readyEntries || []
        if (readyForProduct.length > 0) {
          flash(`Stock mis à jour · ${readyForProduct.length} cliente(s) en attente à prévenir !`)
        }
      }
    }
  }

  async function handleCreateWaitlistEntry(e) {
    e.preventDefault()
    if (savingWaitlist) return
    const targetProductId = waitlistModal?.product?.id || waitlistForm.product_id
    if (!targetProductId) {
      flash('Sélectionnez un produit pour enregistrer la demande.')
      return
    }
    if (!waitlistForm.customer_name.trim() && !waitlistForm.customer_phone.trim()) {
      flash('Renseignez le nom ou le numéro WhatsApp de la cliente.')
      return
    }
    setSavingWaitlist(true)
    try {
      const res = await authFetch('/api/restock-waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: Number(targetProductId),
          lead_id: waitlistForm.lead_id ? Number(waitlistForm.lead_id) : null,
          customer_name: waitlistForm.customer_name,
          customer_phone: waitlistForm.customer_phone,
          desired_size: waitlistForm.desired_size,
          desired_color: waitlistForm.desired_color,
          notes: waitlistForm.notes,
          create_lead: waitlistForm.create_lead,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setWaitlist(data.waitlist || [])
        if (data.counts) setCounts(data.counts)
        setWaitlistForm((prev) => ({
          ...prev,
          lead_id: '',
          customer_name: '',
          customer_phone: '',
          desired_color: '',
          notes: '',
        }))
        if (waitlistForm.create_lead) {
          const lRes = await authFetch('/api/leads')
          if (lRes.ok) setLeads((await lRes.json()).leads || [])
        }
        flash('Cliente ajoutée à la liste d’attente réassort.')
      } else {
        const err = await res.json().catch(() => ({}))
        flash(err.error || 'Impossible d’enregistrer la demande de réassort.')
      }
    } finally {
      setSavingWaitlist(false)
    }
  }

  async function handleUpdateWaitlistStatus(entryId, nextStatus) {
    const res = await authFetch('/api/restock-waitlist', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: entryId, status: nextStatus }),
    })
    if (res.ok) {
      const data = await res.json()
      setWaitlist(data.waitlist || [])
      if (data.counts) setCounts(data.counts)
    }
  }

  async function handleDeleteWaitlistEntry(entryId) {
    const res = await authFetch('/api/restock-waitlist', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: entryId }),
    })
    if (res.ok) {
      const data = await res.json()
      setWaitlist(data.waitlist || [])
      if (data.counts) setCounts(data.counts)
      flash('Demande retirée de la liste d’attente.')
    }
  }

  function handleNotifyWaitlistWhatsapp(entry) {
    setWhatsappTarget({
      lead: {
        id: entry.lead_id,
        nom: entry.customer_name,
        telephone: entry.customer_phone,
        produit: entry.product_name,
        variante: [entry.desired_size, entry.desired_color].filter(Boolean).join(' · '),
        montant_potentiel: Number(entry.product?.price) || 0,
        statut: 'a_contacter',
      },
      initialMessage: entry.suggestedMessage,
    })
    if (entry.status === 'waiting') {
      handleUpdateWaitlistStatus(entry.id, 'notified')
    }
  }

  async function handleDeleteProduct(product) {
    const res = await authFetch('/api/products', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: product.id }),
    })
    if (res.ok) {
      const data = await res.json()
      setProducts(data.products || [])
      setCounts(data.counts || null)
      flash('Article supprimé du catalogue.')
    }
  }

  const formMarginPreview = showMargins && form.cost_price !== ''
    ? computeProductMargin({ price: form.price, cost_price: form.cost_price })
    : null

  return (
    <CrmShell
      active="products"
      breadcrumb="Catalogue produits"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      {/* Category Filter Toolbar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5 sm:pb-0 accordee-scroll"
          role="tablist"
          aria-label="Filtrer par catégorie homme"
        >
          {[{ key: 'all', label: 'Tout' }, ...PRODUCT_CATEGORIES.map((c) => ({ key: c, label: c }))].map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={category === item.key}
              onClick={() => setCategory(item.key)}
              className={`px-2.5 h-8 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                category === item.key ? 'liquid-glass-nav-active text-slate-950' : 'text-slate-700 hover:bg-white/45'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openWaitlistModal(null)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
              waitlistEval.summary.readyToNotifyCount > 0
                ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                : 'liquid-glass-pill text-slate-800 hover:bg-white'
            }`}
          >
            <BellIcon className="w-3.5 h-3.5" />
            <span>
              {waitlistEval.summary.readyToNotifyCount > 0
                ? `Réassort prêt (${waitlistEval.summary.readyToNotifyCount})`
                : `Liste d’attente (${waitlistEval.summary.totalWaiting})`}
            </span>
          </button>

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 accordee-transition"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Nouvel arrivage / produit</span>
          </button>
        </div>
      </div>

      {/* KPI Strip + Search Bar */}
      <div className="p-4 md:p-6 space-y-5 flex-1 overflow-y-auto accordee-scroll">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Références actives</div>
            <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">{summary.totalProducts}</div>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Stock disponible</div>
            <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">{stockTotals.available}</div>
            <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
              {stockTotals.reserved} réservé{stockTotals.reserved > 1 ? 's' : ''} · {summary.totalUnits} physique{summary.totalUnits > 1 ? 's' : ''}
            </div>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Alertes dispo bas</div>
            <div className="mt-1 text-[22px] font-semibold text-amber-700 font-mono-num">{stockTotals.lowAvailable}</div>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Valeur catalogue</div>
            <div className="mt-1 text-[22px] font-semibold text-emerald-700 font-mono-num">{formatCompactCfa(summary.inventoryValue)}</div>
          </div>
        </div>

        {/* Back-in-Stock Ready Notification Banner */}
        {waitlistEval.summary.readyToNotifyCount > 0 && (
          <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200/90 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <BellIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-emerald-950">
                  Réassort prêt · {waitlistEval.summary.readyToNotifyCount} cliente{waitlistEval.summary.readyToNotifyCount > 1 ? 's' : ''} à prévenir sur WhatsApp
                </div>
                <p className="text-[12px] text-emerald-800 mt-0.5 truncate">
                  {waitlistEval.readyItems
                    .slice(0, 2)
                    .map((item) => `${item.customer_name} (${item.product_name}${item.desired_size ? ` · ${item.desired_size}` : ''})`)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openWaitlistModal(null)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold whitespace-nowrap shrink-0 accordee-transition"
            >
              <WhatsappIcon className="w-3.5 h-3.5" />
              <span>Voir &amp; prévenir</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 h-9 px-3 rounded-xl liquid-glass-input w-full sm:w-72">
            <SearchIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un article, SKU, coloris…"
              className="w-full text-[12.5px] text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
            />
          </label>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            aria-label="Filtrer par disponibilité"
            className="h-9 px-3 rounded-xl liquid-glass-input text-[12.5px] text-slate-700 outline-none"
          >
            <option value="all">Tous les stocks</option>
            <option value="in_stock">Disponibles immédiatement</option>
            <option value="low">Disponible faible (≤ 3)</option>
            <option value="waitlist">Avec liste d’attente réassort</option>
          </select>
        </div>

        {loading ? (
          <ProductCatalogSkeleton count={6} />
        ) : visibleProducts.length === 0 ? (
          <div className="py-12 text-center liquid-glass-card rounded-2xl space-y-2.5">
            <ProductsIcon className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-[13px] text-slate-600">Aucun article ne correspond à ces filtres.</p>
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium"
            >
              Ajouter un produit
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
            {visibleProducts.map((product, idx) => {
              const physical = Number(product.stock) || 0
              const sb = stockBreakdown[product.id] || {
                physicalStock: physical,
                reservedStock: 0,
                availableStock: physical,
              }
              const avail = sb.availableStock
              const stockLabel =
                avail === 0
                  ? 'Épuisé · 0 dispo'
                  : avail <= 3
                    ? `Dispo bas · ${avail}`
                    : `Dispo · ${avail}`
              const stockColor =
                avail === 0 ? 'text-red-700' : avail <= 3 ? 'text-amber-700' : 'text-emerald-700'

              const margin = showMargins ? computeProductMargin(product) : { hasCost: false }
              const matches = matchesByProductId[product.id] || []
              const prodWaitlist = waitlistEval.byProductId[product.id] || {
                waitingCount: 0,
                readyCount: 0,
              }
              return (
                <motion.article
                  key={product.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min(idx * 0.04, 0.24),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="min-w-0 overflow-hidden p-4 sm:p-5 rounded-2xl liquid-glass-card liquid-glass-card-hover flex flex-col justify-between gap-4 accordee-transition"
                >
                  <div className="space-y-3.5 min-w-0">
                    <ProductPhotoCarousel
                      product={product}
                      onOpenLightbox={(p, slideIdx) =>
                        setLightbox({
                          product: p,
                          index: slideIdx,
                          autoPlay: true,
                          direction: 1,
                          zoomed: false,
                        })
                      }
                      onOpenPhotoManager={(p) => openEditModal(p, true)}
                    />

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] text-slate-500 font-mono-num truncate">
                            {product.sku} <span aria-hidden="true">·</span> {product.category}
                          </div>
                          <h3 className="text-[15.5px] font-semibold text-slate-900 mt-0.5 truncate">
                            {product.name}
                          </h3>
                        </div>
                        <span className="font-mono-num text-[14px] font-semibold text-slate-900 whitespace-nowrap shrink-0">
                          {formatCfa(product.price)}
                        </span>
                      </div>

                      <p className="text-[12.5px] text-slate-600 leading-relaxed line-clamp-2">
                        {product.description || 'Création boutique MARYLINE.'}
                      </p>

                      <div className="text-[12px] text-slate-500 space-y-1 min-w-0">
                        <div className="break-words">
                          Variantes : <span className="text-slate-700 font-medium">{product.variants || 'Standard'}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {computeProductSizeStockDetails(product).map((s) =>
                            s.stock === 0 ? (
                              <button
                                key={s.size}
                                type="button"
                                onClick={() => openWaitlistModal(product, s.size)}
                                title={`Mettre une cliente en liste d’attente pour la taille ${s.size}`}
                                className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-rose-50/90 border border-rose-200 text-rose-700 hover:bg-rose-100 accordee-transition"
                              >
                                <strong>{s.size}</strong> : 0 · +Attente
                              </button>
                            ) : (
                              <span
                                key={s.size}
                                className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-white/70 border border-slate-200/85 text-slate-800"
                              >
                                <strong>{s.size}</strong> : {s.stock} dispo
                              </span>
                            )
                          )}
                        </div>
                      </div>

                      {/* Strict RBAC Margin Row (Owner / Authorized only) */}
                      {showMargins && margin.hasCost && (
                        <div
                          className="text-[11.5px] font-mono-num text-emerald-800 pt-0.5"
                          data-testid={`product-margin-${product.id}`}
                        >
                          Achat {formatCfa(margin.costPrice)} · Marge{' '}
                          <strong>
                            {margin.marginCfa >= 0 ? `+${formatCfa(margin.marginCfa)}` : formatCfa(margin.marginCfa)} ({margin.marginPct}%)
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-emerald-950/[0.07] space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`text-[12px] font-semibold font-mono-num whitespace-nowrap ${stockColor}`}>
                          {stockLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustStock(product, -1)}
                          aria-label={`Diminuer stock ${product.name}`}
                          className="w-7 h-7 sm:w-6 sm:h-6 rounded-md liquid-glass-pill text-[12px] font-semibold text-slate-700 hover:bg-white shrink-0 active:scale-95 transition-transform"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustStock(product, 1)}
                          aria-label={`Augmenter stock ${product.name}`}
                          className="w-7 h-7 sm:w-6 sm:h-6 rounded-md liquid-glass-pill text-[12px] font-semibold text-slate-700 hover:bg-white shrink-0 active:scale-95 transition-transform"
                        >
                          +
                        </button>
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 whitespace-nowrap">
                        {sb.reservedStock} réservé{sb.reservedStock > 1 ? 's' : ''} · {sb.physicalStock} physique{sb.physicalStock > 1 ? 's' : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openWaitlistModal(product)}
                          className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                            prodWaitlist.readyCount > 0
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : prodWaitlist.waitingCount > 0
                                ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                : 'liquid-glass-pill text-slate-700 hover:bg-white'
                          }`}
                        >
                          <BellIcon className="w-3.5 h-3.5" />
                          <span>
                            {prodWaitlist.readyCount > 0
                              ? `À prévenir (${prodWaitlist.readyCount})`
                              : prodWaitlist.waitingCount > 0
                                ? `Attente (${prodWaitlist.waitingCount})`
                                : 'Liste d’attente'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setMatchModal({ product, matches, isNewArrival: false })
                          }
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                        >
                          <CustomersIcon className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Clients ({matches.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoProduct(product)}
                          aria-label={`Créer une vidéo publicitaire pour ${product.name}`}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-700 text-white text-[11.5px] font-medium hover:bg-emerald-800 whitespace-nowrap shrink-0 accordee-transition"
                        >
                          <VideoReelIcon className="w-3.5 h-3.5" />
                          <span>Créer une vidéo</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap ml-auto">
                        <button
                          type="button"
                          onClick={() => safeNavigate(router, `/orders?new=1&productId=${product.id}`)}
                          className="h-8 sm:h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                        >
                          Commander
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(product, false)}
                          className="h-8 sm:h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-700 hover:bg-white whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                        >
                          Éditer
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(product)}
                          aria-label={`Supprimer ${product.name}`}
                          className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg liquid-glass-pill text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              )
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Modifier le produit' : 'Nouveau produit'}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false)
          }}
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto accordee-scroll liquid-glass-modal rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-slate-900">
                {editing ? 'Modifier l’article & ses photos' : 'Nouvel arrivage boutique'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fermer la fenêtre produit"
                className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 hover:text-slate-900 flex items-center justify-center"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Nom du produit *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex. Chemise en lin col Mao"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Référence SKU</span>
                <input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="ML-CHM-08"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Catégorie</span>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[13px] outline-none"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className={`grid gap-3 ${showMargins ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Prix de vente (CFA) *</span>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="55000"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                />
              </label>
              {showMargins && (
                <label className="block space-y-1">
                  <span className="text-[12px] font-medium text-slate-700">Prix de revient (CFA)</span>
                  <input
                    type="number"
                    min="0"
                    value={form.cost_price}
                    onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                    placeholder="28000"
                    className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                  />
                </label>
              )}
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Stock physique</span>
                <input
                  type="number"
                  min="0"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                />
              </label>
            </div>

            {showMargins && formMarginPreview?.hasCost && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between text-[12.5px]">
                <span className="text-slate-700">Marge brute estimée (confidentiel gérant)</span>
                <span
                  className={`font-mono-num font-semibold ${
                    formMarginPreview.marginCfa < 0 ? 'text-red-700' : 'text-emerald-800'
                  }`}
                >
                  {formMarginPreview.marginCfa >= 0 ? '+' : ''}
                  {formatCfa(formMarginPreview.marginCfa)} ({formMarginPreview.marginPct}%)
                </span>
              </div>
            )}

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Tailles &amp; coloris (synchronisés avec les photos)</span>
              <input
                value={form.variants}
                onChange={(e) => {
                  const newVariants = e.target.value
                  const parsedSizes = parseProductVariantSizes(newVariants)
                  const nextSizeStocks = {}
                  for (const s of parsedSizes) {
                    nextSizeStocks[s] = form.size_stocks?.[s] !== undefined ? Number(form.size_stocks[s]) : 1
                  }
                  const total = parsedSizes.reduce((acc, sz) => acc + (Number(nextSizeStocks[sz]) || 0), 0)
                  setForm({
                    ...form,
                    variants: newVariants,
                    size_stocks: nextSizeStocks,
                    stock: parsedSizes.length > 0 ? String(total) : form.stock,
                  })
                }}
                placeholder="S, M, L · Vert sauge, Écru"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>

            {form.variants && (
              <div className="p-3.5 rounded-xl bg-white/60 border border-white/90 space-y-2">
                <div className="flex items-center justify-between text-[11.5px] font-medium text-slate-700">
                  <span>Stock par taille (Somme = Stock physique total)</span>
                  <span className="font-mono-num font-semibold text-emerald-800">
                    Total : {form.stock || 0} unités
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {parseProductVariantSizes(form.variants).map((sizeName) => {
                    const qty = form.size_stocks?.[sizeName] ?? 0
                    return (
                      <div
                        key={sizeName}
                        className="flex items-center justify-between gap-1.5 p-2 rounded-lg bg-white/85 border border-slate-200/80"
                      >
                        <span className="text-[12px] font-mono-num font-bold text-slate-900">{sizeName}</span>
                        <input
                          type="number"
                          min="0"
                          aria-label={`Stock taille ${sizeName}`}
                          value={qty}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0)
                            const parsedSizes = parseProductVariantSizes(form.variants)
                            const nextStocks = { ...(form.size_stocks || {}), [sizeName]: val }
                            const total = parsedSizes.reduce((acc, sz) => acc + (Number(nextStocks[sz]) || 0), 0)
                            setForm({ ...form, size_stocks: nextStocks, stock: String(total) })
                          }}
                          className="w-16 h-7 px-2 rounded-md liquid-glass-input text-[12px] font-mono-num text-center outline-none"
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Description</span>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Détails coupe, matière et disponibilité…"
                className="w-full p-3 rounded-lg liquid-glass-input text-[13px] outline-none resize-none"
              />
            </label>

            <div ref={photoSectionRef}>
              <ProductPhotoManager
                photos={form.photos}
                onChange={(nextPhotos) => setForm((prev) => ({ ...prev, photos: nextPhotos }))}
                variants={form.variants}
                onVariantsChange={(nextVariants) =>
                  setForm((prev) => ({ ...prev, variants: nextVariants }))
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-emerald-950/[0.06]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-slate-700"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium disabled:opacity-60"
              >
                {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter au catalogue'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Personal Shopper Suggested Clients Modal */}
      {matchModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Clients suggérés pour ${matchModal.product?.name}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMatchModal(null)
          }}
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-hidden liquid-glass-modal rounded-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-white/75 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-emerald-800">
                  {matchModal.isNewArrival
                    ? 'Suggestion automatique · Nouvel arrivage'
                    : 'Accompagnement Personal Shopper'}
                </div>
                <h2 className="text-[16px] font-semibold text-slate-900 truncate mt-0.5">
                  {matchModal.product?.name} · {formatCfa(matchModal.product?.price)}
                </h2>
                <p className="text-[12px] text-slate-600 mt-0.5">
                  {matchModal.matches.length} client{matchModal.matches.length > 1 ? 's' : ''} compatible{matchModal.matches.length > 1 ? 's' : ''} selon taille, coloris, style et budget.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMatchModal(null)}
                aria-label="Fermer les suggestions clients"
                className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 accordee-scroll">
              {matchModal.matches.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <CustomersIcon className="w-7 h-7 text-slate-300 mx-auto" />
                  <p className="text-[13px] text-slate-600">
                    Aucun client enregistré ne correspond encore aux tailles/coloris de cet article.
                  </p>
                  <p className="text-[11.5px] text-slate-500">
                    Complétez le carnet de style des clients (tailles, couleurs, budget) pour activer le ciblage automatique.
                  </p>
                </div>
              ) : (
                matchModal.matches.map((m) => (
                  <div
                    key={m.lead.id}
                    className="p-3.5 rounded-xl bg-white/60 border border-white/90 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold text-slate-900 shrink-0"
                          style={{ background: getAvatarGradient(m.lead.nom || m.lead.telephone) }}
                        >
                          {getInitials(m.lead.nom, m.lead.telephone)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-slate-900 truncate">
                            {m.lead.nom || m.lead.telephone}
                          </div>
                          <div className="text-[11.5px] text-slate-600 truncate">
                            {m.buyingProfileMeta?.label || 'Profil à préciser'} · {m.loyalty.tierMeta.shortLabel}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setWhatsappTarget({
                            lead: m.lead,
                            initialMessage: m.suggestedMessage,
                          })
                        }
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold whitespace-nowrap shrink-0 accordee-transition"
                      >
                        <WhatsappIcon className="w-3.5 h-3.5" />
                        <span>Proposer sur WhatsApp</span>
                      </button>
                    </div>

                    <div className="text-[11.5px] font-medium text-emerald-800">
                      Critères validés : {m.reasons.join(' · ')}
                    </div>

                    <p className="text-[12px] text-slate-700 bg-white/75 rounded-lg px-3 py-2 border border-white/90 leading-relaxed">
                      {m.suggestedMessage}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Animated Lightbox Gallery Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {lightbox && (
          <motion.div
            key="product-lightbox-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/60 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={`Galerie photos de ${lightbox.product?.name}`}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setLightbox(null)
            }}
          >
            <motion.div
              key="product-lightbox-panel"
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="w-full max-w-3xl max-h-[92vh] overflow-y-auto accordee-scroll liquid-glass-modal rounded-2xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] sm:text-[11.5px] text-slate-500 font-mono-num truncate">
                    {lightbox.product?.sku} · {lightbox.product?.category} · {formatCfa(lightbox.product?.price)}
                  </div>
                  <h2 className="text-[15px] sm:text-[16px] font-semibold text-slate-900 truncate">
                    {lightbox.product?.name}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0">
                  {lightboxSlides.length > 0 && (() => {
                    const safeIdx = lightbox.index % lightboxSlides.length
                    const currentSlide = lightboxSlides[safeIdx]
                    const canZoom = Boolean(currentSlide?.url && !lightboxFailedUrls[currentSlide.url])
                    if (!canZoom) return null
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox((prev) =>
                            prev ? { ...prev, zoomed: !prev.zoomed, autoPlay: false } : null
                          )
                        }
                        className={`inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-lg text-[12px] font-medium transition-colors ${
                          lightbox.zoomed
                            ? 'bg-emerald-700 text-white'
                            : 'liquid-glass-pill text-slate-800 hover:bg-white'
                        }`}
                      >
                        <span>{lightbox.zoomed ? 'Zoom 1x' : 'Zoom'}</span>
                      </button>
                    )
                  })()}
                  {lightboxSlides.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox((prev) => (prev ? { ...prev, autoPlay: !prev.autoPlay } : null))
                      }
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white"
                    >
                      {lightbox.autoPlay ? (
                        <>
                          <PauseIcon className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <PlayIcon className="w-3.5 h-3.5" />
                          <span>Défiler</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const target = lightbox.product
                      setLightbox(null)
                      openEditModal(target, true)
                    }}
                    className="h-8 px-2.5 sm:px-3 rounded-lg liquid-glass-btn-primary text-white text-[12px] font-medium whitespace-nowrap"
                  >
                    Gérer les photos
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightbox(null)}
                    aria-label="Fermer la galerie"
                    className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-700 hover:bg-white flex items-center justify-center"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {lightboxSlides.length > 0 && (() => {
                const safeIdx = lightbox.index % lightboxSlides.length
                const activeSlide = lightboxSlides[safeIdx]
                const hasRealImage = Boolean(activeSlide?.url && !lightboxFailedUrls[activeSlide.url])
                return (
                  <>
                    <div
                      className="relative aspect-[4/3] sm:aspect-[16/10] max-h-[58vh] w-full rounded-xl overflow-hidden bg-[#ECEBE7] border border-slate-900/[0.08] select-none"
                      onTouchStart={handleLightboxTouchStart}
                      onTouchEnd={handleLightboxTouchEnd}
                    >
                      {lightbox.autoPlay && lightboxSlides.length > 1 && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 inset-x-0 z-20 h-[3px] bg-black/15 overflow-hidden"
                        >
                          <motion.div
                            key={`lightbox-progress-${safeIdx}-${lightbox.autoPlay}`}
                            className="h-full bg-gradient-to-r from-emerald-400 via-white to-emerald-200 origin-left"
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 3.4, ease: 'linear' }}
                          />
                        </div>
                      )}

                      <AnimatePresence initial={false} custom={lightbox.direction ?? 1} mode="popLayout">
                        <motion.div
                          key={`${activeSlide.id || safeIdx}-${activeSlide.url || 'studio'}`}
                          custom={lightbox.direction ?? 1}
                          variants={CAROUSEL_SLIDE_VARIANTS}
                          initial="enter"
                          animate="center"
                          exit="exit"
                          className="absolute inset-0 w-full h-full"
                        >
                          {hasRealImage ? (
                            <img
                              src={activeSlide.url}
                              alt={`${lightbox.product?.name} · ${activeSlide.colorName}`}
                              referrerPolicy="no-referrer"
                              draggable={false}
                              onClick={() =>
                                setLightbox((prev) =>
                                  prev ? { ...prev, zoomed: !prev.zoomed, autoPlay: false } : null
                                )
                              }
                              onError={() =>
                                setLightboxFailedUrls((prev) => ({ ...prev, [activeSlide.url]: true }))
                              }
                              className={`w-full h-full object-cover transition-transform duration-300 ease-out ${
                                lightbox.zoomed
                                  ? 'scale-[1.38] cursor-zoom-out'
                                  : 'scale-100 cursor-zoom-in'
                              }`}
                            />
                          ) : (
                            <div
                              className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-6"
                              style={{
                                background: `radial-gradient(circle at 30% 25%, #FFFFFF 0%, ${activeSlide.colorHex || '#E5E7EB'}44 65%, #E7E5E4 100%)`,
                              }}
                            >
                              <CategoryStudioSilhouette
                                category={lightbox.product?.category}
                                colorHex={activeSlide.colorHex || '#D6C3A5'}
                                className="w-28 h-24 sm:w-32 sm:h-28"
                              />
                              <span className="text-[13.5px] sm:text-[14px] font-medium text-slate-800">
                                Teinte {activeSlide.colorName}
                              </span>
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>

                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                      />

                      <div className="pointer-events-none absolute inset-x-4 bottom-3 flex items-center justify-between gap-2 text-white">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/90 shrink-0"
                            style={{ backgroundColor: activeSlide.colorHex || '#E5E7EB' }}
                          />
                          <span className="text-[13px] sm:text-[13.5px] font-medium truncate">
                            {activeSlide.colorName}
                          </span>
                        </div>
                        <span className="text-[11.5px] sm:text-[12px] font-mono-num text-white/90 px-2 py-0.5 rounded-full bg-black/30 backdrop-blur-sm shrink-0">
                          {safeIdx + 1} / {lightboxSlides.length}
                        </span>
                      </div>

                      {lightboxSlides.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => stepLightbox('prev')}
                            aria-label="Photo précédente"
                            className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow flex items-center justify-center hover:scale-105 active:scale-90 transition-transform"
                          >
                            <ChevronIcon direction="left" className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => stepLightbox('next')}
                            aria-label="Photo suivante"
                            className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow flex items-center justify-center hover:scale-105 active:scale-90 transition-transform"
                          >
                            <ChevronIcon direction="right" className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>

                    {/* Clickable Visual Thumbnails Strip */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 accordee-scroll">
                      {lightboxSlides.map((slide, idx) => {
                        const thumbHasImg = Boolean(slide?.url && !lightboxFailedUrls[slide.url])
                        const isSelected = idx === safeIdx
                        return (
                          <motion.button
                            key={slide.id || idx}
                            type="button"
                            onClick={() => jumpLightbox(idx)}
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.96 }}
                            className={`flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border text-left transition-colors shrink-0 ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-50/90 text-slate-950 ring-2 ring-emerald-500/20'
                                : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white'
                            }`}
                          >
                            <span
                              className="w-10 h-8 rounded-lg overflow-hidden border border-slate-200/80 shrink-0 flex items-center justify-center"
                              style={
                                thumbHasImg
                                  ? undefined
                                  : { backgroundColor: `${slide.colorHex || '#E5E7EB'}55` }
                              }
                            >
                              {thumbHasImg ? (
                                <img
                                  src={slide.url}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span
                                  className="w-4 h-4 rounded-full border border-white shadow-sm"
                                  style={{ backgroundColor: slide.colorHex || '#E5E7EB' }}
                                />
                              )}
                            </span>
                            <span className="text-[12px] font-medium whitespace-nowrap">
                              {slide.colorName}
                            </span>
                          </motion.button>
                        )
                      })}
                    </div>
                  </>
                )
              })()}
            </motion.div>
          </motion.div>
        )}
          </AnimatePresence>,
          document.body
        )}

      {/* Restock Waitlist Modal (Global or Per Product) */}
      {waitlistModal && (() => {
        const modalProduct = waitlistModal.product
        const scopedEntries = modalProduct
          ? waitlistEval.items.filter((i) => Number(i.product_id) === Number(modalProduct.id))
          : waitlistEval.items
        const selectedFormProduct =
          modalProduct ||
          products.find((p) => Number(p.id) === Number(waitlistForm.product_id)) ||
          null
        const formSizes = selectedFormProduct ? parseProductVariantSizes(selectedFormProduct.variants) : []

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/25 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={
              modalProduct
                ? `Liste d’attente réassort · ${modalProduct.name}`
                : 'Liste d’attente réassort boutique'
            }
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setWaitlistModal(null)
            }}
          >
            <div className="w-full max-w-2xl max-h-[90vh] overflow-hidden liquid-glass-modal rounded-2xl flex flex-col">
              <div className="px-5 py-4 border-b border-white/75 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-emerald-800">
                    Alertes Réassort · Showroom Ouagadougou
                  </div>
                  <h2 className="text-[16px] font-semibold text-slate-900 truncate mt-0.5">
                    {modalProduct ? modalProduct.name : 'Liste d’attente réassort'}
                  </h2>
                  <p className="text-[12px] text-slate-600 mt-0.5">
                    Notez les clientes intéressées par une taille épuisée et prévenez-les sur WhatsApp dès le retour en stock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWaitlistModal(null)}
                  aria-label="Fermer la liste d’attente réassort"
                  className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5 accordee-scroll">
                {/* Waiting List Entries */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-slate-900">
                      Clientes en liste d’attente ({scopedEntries.length})
                    </h3>
                    {scopedEntries.some((i) => i.isReadyToNotify) && (
                      <span className="text-[11.5px] font-semibold text-emerald-700">
                        {scopedEntries.filter((i) => i.isReadyToNotify).length} prête(s) à prévenir
                      </span>
                    )}
                  </div>

                  {scopedEntries.length === 0 ? (
                    <div className="py-6 px-4 rounded-xl bg-white/55 border border-white/90 text-center space-y-1">
                      <p className="text-[13px] text-slate-600">
                        Aucune cliente enregistrée sur cette liste d’attente pour le moment.
                      </p>
                      <p className="text-[11.5px] text-slate-500">
                        Utilisez le formulaire ci-dessous pour ne plus perdre une vente quand une taille manque.
                      </p>
                    </div>
                  ) : (
                    scopedEntries.map((entry) => {
                      const statusMeta = entry.isReadyToNotify
                        ? {
                            label: `En stock${entry.sizeAvailable !== null ? ` (${entry.sizeAvailable} dispo)` : ''} · À prévenir`,
                            cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
                          }
                        : entry.status === 'notified'
                          ? { label: 'Prévenue sur WhatsApp', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
                          : entry.status === 'converted'
                            ? { label: 'Commande confirmée', cls: 'bg-blue-100 text-blue-800 border-blue-200' }
                            : { label: 'En attente de réassort', cls: 'bg-amber-50 text-amber-800 border-amber-200' }

                      return (
                        <div
                          key={entry.id}
                          className={`p-3.5 rounded-xl border space-y-2.5 ${
                            entry.isReadyToNotify
                              ? 'bg-emerald-50/75 border-emerald-200'
                              : 'bg-white/65 border-white/90'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13.5px] font-semibold text-slate-900">
                                  {entry.customer_name}
                                </span>
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusMeta.cls}`}>
                                  {statusMeta.label}
                                </span>
                              </div>
                              <div className="text-[12px] text-slate-600 mt-0.5 font-mono-num">
                                {entry.customer_phone || 'Sans numéro'}
                                {!modalProduct && ` · ${entry.product_name}`}
                                {entry.desired_size && ` · Taille ${entry.desired_size}`}
                                {entry.desired_color && ` · ${entry.desired_color}`}
                              </div>
                              {entry.notes && (
                                <p className="text-[11.5px] text-slate-600 mt-1">{entry.notes}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleNotifyWaitlistWhatsapp(entry)}
                                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap accordee-transition ${
                                  entry.isReadyToNotify
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'liquid-glass-pill text-slate-800 hover:bg-white'
                                }`}
                              >
                                <WhatsappIcon className="w-3.5 h-3.5" />
                                <span>Prévenir sur WhatsApp</span>
                              </button>

                              {entry.status === 'notified' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateWaitlistStatus(entry.id, 'converted')}
                                  className="h-8 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-blue-700 hover:bg-white whitespace-nowrap"
                                >
                                  Commandée
                                </button>
                              )}
                              {entry.status !== 'waiting' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateWaitlistStatus(entry.id, 'waiting')}
                                  className="h-8 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-600 hover:bg-white whitespace-nowrap"
                                >
                                  Réouvrir
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteWaitlistEntry(entry.id)}
                                aria-label={`Retirer ${entry.customer_name} de la liste d’attente`}
                                className="w-8 h-8 rounded-lg liquid-glass-pill text-slate-400 hover:text-red-600 flex items-center justify-center"
                              >
                                <TrashIcon className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                {/* Add Customer to Waitlist Form */}
                <form
                  onSubmit={handleCreateWaitlistEntry}
                  className="p-4 rounded-xl bg-white/75 border border-white/95 space-y-3"
                >
                  <h3 className="text-[13px] font-semibold text-slate-900">
                    Ajouter une cliente à prévenir au réassort
                  </h3>

                  {!modalProduct && (
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-slate-700">Article demandé *</span>
                      <select
                        required
                        value={waitlistForm.product_id}
                        onChange={(e) => {
                          const prod = products.find((p) => Number(p.id) === Number(e.target.value))
                          const sizes = prod ? parseProductVariantSizes(prod.variants) : []
                          setWaitlistForm((prev) => ({
                            ...prev,
                            product_id: e.target.value,
                            desired_size: sizes[0] || '',
                          }))
                        }}
                        className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                      >
                        <option value="">Choisir un article…</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatCfa(p.price)})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {leads.length > 0 && (
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-slate-700">
                        Cliente existante (optionnel)
                      </span>
                      <select
                        value={waitlistForm.lead_id}
                        onChange={(e) => {
                          const lead = leads.find((l) => Number(l.id) === Number(e.target.value))
                          setWaitlistForm((prev) => ({
                            ...prev,
                            lead_id: e.target.value,
                            customer_name: lead ? lead.nom || '' : prev.customer_name,
                            customer_phone: lead ? lead.telephone || '' : prev.customer_phone,
                          }))
                        }}
                        className="w-full h-9 px-2.5 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                      >
                        <option value="">Nouvelle cliente / saisie libre…</option>
                        {leads.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.nom || l.telephone} {l.telephone ? `(${l.telephone})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-slate-700">Nom de la cliente *</span>
                      <input
                        required
                        value={waitlistForm.customer_name}
                        onChange={(e) =>
                          setWaitlistForm((prev) => ({ ...prev, customer_name: e.target.value }))
                        }
                        placeholder="Ex. Salimata Ouédraogo"
                        className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-slate-700">Téléphone WhatsApp *</span>
                      <input
                        required
                        value={waitlistForm.customer_phone}
                        onChange={(e) =>
                          setWaitlistForm((prev) => ({ ...prev, customer_phone: e.target.value }))
                        }
                        placeholder="+226 70 12 34 56"
                        className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] font-mono-num outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block space-y-1">
                        <span className="text-[11.5px] font-medium text-slate-700">Taille souhaitée</span>
                        <input
                          value={waitlistForm.desired_size}
                          onChange={(e) =>
                            setWaitlistForm((prev) => ({ ...prev, desired_size: e.target.value }))
                          }
                          placeholder="Ex. M, XL, 42"
                          className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] font-mono-num uppercase outline-none"
                        />
                      </label>
                      {formSizes.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {formSizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() =>
                                setWaitlistForm((prev) => ({ ...prev, desired_size: sz }))
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-mono-num border accordee-transition ${
                                waitlistForm.desired_size.toUpperCase() === sz
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-slate-700">Coloris souhaité</span>
                      <input
                        value={waitlistForm.desired_color}
                        onChange={(e) =>
                          setWaitlistForm((prev) => ({ ...prev, desired_color: e.target.value }))
                        }
                        placeholder="Ex. Beige sable, Cognac"
                        className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11.5px] font-medium text-slate-700">Note vendeur</span>
                    <input
                      value={waitlistForm.notes}
                      onChange={(e) =>
                        setWaitlistForm((prev) => ({ ...prev, notes: e.target.value }))
                      }
                      placeholder="Ex. Passe en boutique vendredi après 16h"
                      className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                    />
                  </label>

                  {!waitlistForm.lead_id && (
                    <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(waitlistForm.create_lead)}
                        onChange={(e) =>
                          setWaitlistForm((prev) => ({ ...prev, create_lead: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>Enregistrer aussi cette cliente dans les prospects (Ouagadougou)</span>
                    </label>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={savingWaitlist}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[12.5px] font-semibold disabled:opacity-60"
                    >
                      <BellIcon className="w-3.5 h-3.5" />
                      <span>{savingWaitlist ? 'Enregistrement…' : 'Ajouter à la liste d’attente'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )
      })()}

      {whatsappTarget && (
        <WhatsappFollowUpModal
          lead={whatsappTarget.lead}
          initialMessage={whatsappTarget.initialMessage}
          onClose={() => setWhatsappTarget(null)}
        />
      )}

      {videoProduct && (
        <VideoReelModal
          product={videoProduct}
          catalogProducts={products}
          brand={videoBrand}
          onClose={() => setVideoProduct(null)}
        />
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
