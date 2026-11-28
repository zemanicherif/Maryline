import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import CrmShell from '../components/CrmShell'
import {
  PlusIcon,
  ProductsIcon,
  SearchIcon,
  TrashIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import {
  PRODUCT_CATEGORIES,
  computeCatalogSummary,
  filterProducts,
  formatCfa,
  formatCompactCfa,
} from '../lib/crm-metrics'

export default function ProductsPage() {
  const router = useRouter()
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Robes',
    price: '',
    stock: '5',
    variants: '',
    description: '',
  })
  const [leadEditorOpen, setLeadEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')

  async function loadData() {
    try {
      const [pRes, oRes, lRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/orders'),
        fetch('/api/leads'),
      ])
      if (pRes.ok) {
        const data = await pRes.json()
        setProducts(data.products || [])
        setCounts(data.counts || null)
      }
      if (oRes.ok) setOrders((await oRes.json()).orders || [])
      if (lRes.ok) setLeads((await lRes.json()).leads || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2600)
  }

  const visibleProducts = useMemo(
    () => filterProducts(products, { category, stockFilter, search }),
    [products, category, stockFilter, search]
  )
  const summary = useMemo(() => computeCatalogSummary(products, orders), [products, orders])

  function openNewModal() {
    setEditing(null)
    setForm({
      name: '',
      sku: '',
      category: 'Robes',
      price: '',
      stock: '5',
      variants: 'S, M, L',
      description: '',
    })
    setModalOpen(true)
  }

  function openEditModal(product) {
    setEditing(product)
    setForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      price: String(product.price),
      stock: String(product.stock),
      variants: product.variants || '',
      description: product.description || '',
    })
    setModalOpen(true)
  }

  async function handleSaveProduct(e) {
    e.preventDefault()
    if (!form.name.trim()) return
    const payload = {
      ...(editing ? { id: editing.id } : {}),
      name: form.name,
      sku: form.sku,
      category: form.category,
      price: Number(form.price) || 0,
      stock: Number(form.stock) || 0,
      variants: form.variants,
      description: form.description,
    }
    const res = await fetch('/api/products', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (res.ok) {
      const data = await res.json()
      setProducts(data.products || [])
      setCounts(data.counts || null)
      setModalOpen(false)
      flash(editing ? 'Produit mis à jour.' : 'Produit ajouté au catalogue.')
    }
  }

  async function adjustStock(product, delta) {
    const nextStock = Math.max(0, (Number(product.stock) || 0) + delta)
    const res = await fetch('/api/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: product.id, stock: nextStock }),
    })
    if (res.ok) {
      const data = await res.json()
      setProducts(data.products || [])
      setCounts(data.counts || null)
    }
  }

  async function handleDeleteProduct(product) {
    const res = await fetch('/api/products', {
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

  return (
    <CrmShell
      active="products"
      breadcrumb="Catalogue produits"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setLeadEditorOpen(true)}
    >
      {/* Category Filter Toolbar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filtrer par catégorie">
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

        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Nouveau produit</span>
        </button>
      </div>

      {/* KPI Strip + Search Bar */}
      <div className="p-4 md:p-6 space-y-5 flex-1 overflow-y-auto accordee-scroll">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Références actives</div>
            <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">{summary.totalProducts}</div>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Unités en stock</div>
            <div className="mt-1 text-[22px] font-semibold text-slate-900 font-mono-num">{summary.totalUnits}</div>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Alertes stock bas</div>
            <div className="mt-1 text-[22px] font-semibold text-amber-700 font-mono-num">{summary.lowStockCount}</div>
          </div>
          <div className="p-4 rounded-2xl liquid-glass-card">
            <div className="text-[12px] text-slate-500">Valeur catalogue</div>
            <div className="mt-1 text-[22px] font-semibold text-emerald-700 font-mono-num">{formatCompactCfa(summary.inventoryValue)}</div>
          </div>
        </div>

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
            <option value="in_stock">Disponibles en stock</option>
            <option value="low">Stock faible (≤ 3)</option>
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-[13px] text-slate-400">Chargement du catalogue…</div>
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
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleProducts.map((product) => {
              const stock = Number(product.stock) || 0
              const stockLabel = stock === 0 ? 'Rupture' : stock <= 3 ? `Bas · ${stock}` : `Stock · ${stock}`
              const stockColor = stock === 0 ? 'text-red-700' : stock <= 3 ? 'text-amber-700' : 'text-emerald-700'
              return (
                <article
                  key={product.id}
                  className="p-5 rounded-2xl liquid-glass-card liquid-glass-card-hover flex flex-col justify-between gap-4 accordee-transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11.5px] text-slate-500 font-mono-num">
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

                    <div className="text-[12px] text-slate-500">
                      Variantes : <span className="text-slate-700 font-medium">{product.variants || 'Standard'}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-emerald-950/[0.07] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[12px] font-medium font-mono-num whitespace-nowrap ${stockColor}`}>{stockLabel}</span>
                      <button
                        type="button"
                        onClick={() => adjustStock(product, -1)}
                        aria-label={`Diminuer stock ${product.name}`}
                        className="w-6 h-6 rounded-md liquid-glass-pill text-[12px] font-semibold text-slate-700 hover:bg-white shrink-0"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustStock(product, 1)}
                        aria-label={`Augmenter stock ${product.name}`}
                        className="w-6 h-6 rounded-md liquid-glass-pill text-[12px] font-semibold text-slate-700 hover:bg-white shrink-0"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => router.push(`/orders?new=1&productId=${product.id}`)}
                        className="h-7 px-2.5 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-800 hover:bg-white whitespace-nowrap shrink-0"
                      >
                        Commander
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        className="h-7 px-2 rounded-lg liquid-glass-pill text-[11.5px] font-medium text-slate-700 hover:bg-white whitespace-nowrap shrink-0"
                      >
                        Éditer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        aria-label={`Supprimer ${product.name}`}
                        className="w-7 h-7 rounded-lg liquid-glass-pill text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Modifier le produit' : 'Nouveau produit'}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false)
          }}
        >
          <form onSubmit={handleSaveProduct} className="w-full max-w-md liquid-glass-modal rounded-2xl p-6 space-y-4">
            <h2 className="text-[16px] font-semibold text-slate-900">
              {editing ? 'Modifier l’article' : 'Nouvel article boutique'}
            </h2>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Nom du produit *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex. Robe portefeuille satinée"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Référence SKU</span>
                <input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="ML-ROB-08"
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
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Prix (CFA) *</span>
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
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Stock initial</span>
                <input
                  type="number"
                  min="0"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none font-mono-num"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Tailles & coloris</span>
              <input
                value={form.variants}
                onChange={(e) => setForm({ ...form, variants: e.target.value })}
                placeholder="S, M, L · Vert sauge, Écru"
                className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[13px] outline-none"
              />
            </label>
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
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-9 px-4 rounded-lg liquid-glass-pill text-[13px] font-medium text-slate-700">
                Annuler
              </button>
              <button type="submit" className="h-9 px-4 rounded-lg liquid-glass-btn-primary text-white text-[13px] font-medium">
                {editing ? 'Enregistrer' : 'Ajouter au catalogue'}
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
