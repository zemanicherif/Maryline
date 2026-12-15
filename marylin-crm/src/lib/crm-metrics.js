export const STAGES = [
  { value: 'nouveau', label: 'Nouveau', tone: 'slate', color: '#64748B', prob: 10 },
  { value: 'a_contacter', label: 'À contacter', tone: 'indigo', color: '#4F46E5', prob: 20 },
  { value: 'discussion', label: 'Échange en cours', tone: 'blue', color: '#2563EB', prob: 40 },
  { value: 'commande_a_confirmer', label: 'À confirmer', tone: 'amber', color: '#D97706', prob: 60 },
  { value: 'commande_en_attente', label: 'En attente', tone: 'orange', color: '#EA580C', prob: 80 },
  { value: 'gagne', label: 'Gagné', tone: 'emerald', color: '#16A34A', prob: 100 },
  { value: 'perdu', label: 'Perdu', tone: 'gray', color: '#9CA3AF', prob: 0 },
]

export const STAGE_PROBABILITIES = Object.fromEntries(
  STAGES.map((stage) => [stage.value, stage.prob])
)

export const SOURCES = [
  { value: 'whatsapp', label: 'WhatsApp', short: 'WhatsApp', color: '#16A34A', desc: 'Conversations directes et commandes rapides' },
  { value: 'facebook_ads', label: 'Publicité Facebook', short: 'Facebook', color: '#2563EB', desc: 'Prospects issus des campagnes Meta Ads' },
  { value: 'facebook_reels', label: 'Reels Facebook', short: 'FB Reels', color: '#0284C7', desc: 'Demandes organiques issues des Reels Facebook' },
  { value: 'instagram_reels', label: 'Reels Instagram', short: 'Instagram', color: '#DB2777', desc: 'Demandes générées par vos vidéos Reels' },
  { value: 'tiktok_reels', label: 'Reels TikTok', short: 'TikTok', color: '#111827', desc: 'Messages et commentaires sur vos looks' },
  { value: 'boutique', label: 'Boutique', short: 'Boutique', color: '#D97706', desc: 'Visites en showroom et ventes comptoir' },
]

export function getStageMeta(value) {
  return STAGES.find((stage) => stage.value === value) || STAGES[0]
}

export function getSourceMeta(value) {
  return SOURCES.find((source) => source.value === value) || {
    value: value || 'autre',
    label: value || 'Autre',
    short: value || 'Autre',
    color: '#6B7280',
    desc: '',
  }
}

export function formatCfa(value) {
  return `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} CFA`
}

export function formatCompactCfa(value) {
  const amount = Number(value || 0)
  if (amount >= 1000000) return `${(amount / 1000000).toFixed(1).replace('.', ',')}M CFA`
  if (amount >= 1000) return `${Math.round(amount / 1000)}k CFA`
  return `${Math.round(amount)} CFA`
}

export function formatShortDate(value) {
  if (!value) return '—'
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

export function formatRelativeActivity(value) {
  if (!value) return '—'
  const days = daysSince(value)
  if (days === null) return '—'
  if (days === 0) return "Aujourd'hui"
  if (days === 1) return 'Hier'
  if (days < 7) return `Il y a ${days} j`
  return `Il y a ${days} j`
}

export function daysSince(value, nowMs = Date.now()) {
  if (!value) return null
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return Math.max(0, Math.floor((nowMs - date.getTime()) / 86400000))
}

export function getInitials(name, fallback = '?') {
  const clean = (name || '').trim()
  if (!clean) return fallback.slice(0, 1).toUpperCase()
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return clean.slice(0, 2).toUpperCase()
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #EEF2FF 0%, #E0E7FF 100%)',
  'linear-gradient(135deg, #FCE7F3 0%, #FBCFE8 100%)',
  'linear-gradient(135deg, #DCFCE7 0%, #BBF7D0 100%)',
  'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
  'linear-gradient(135deg, #E0F2FE 0%, #BAE6FD 100%)',
  'linear-gradient(135deg, #F3E8FF 0%, #E9D5FF 100%)',
]

export function getAvatarGradient(seed) {
  const str = String(seed || 'M')
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]
}

export function filterLeads(leads, { tab = 'ouverts', sourceFilter = 'all', stageFilter = 'all', search = '' } = {}, nowMs = Date.now()) {
  const term = search.trim().toLocaleLowerCase('fr')
  return leads.filter((lead) => {
    const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'
    if (tab === 'ouverts' && isClosed) return false
    if (tab === 'moi' && (!['MARYLINE', 'Moi', 'Fatou'].includes(lead.responsable) || isClosed)) return false
    if (tab === 'gagne' && lead.statut !== 'gagne') return false
    if (tab === 'perdu' && lead.statut !== 'perdu') return false
    if (tab === 'relances') {
      const idle = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
      if (isClosed || idle < 7) return false
    }
    if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false
    if (stageFilter !== 'all' && lead.statut !== stageFilter) return false
    if (term) {
      const haystack = [lead.nom, lead.telephone, lead.email, lead.produit, lead.variante, lead.pays, lead.ville, lead.responsable]
      if (!haystack.some((val) => val && String(val).toLocaleLowerCase('fr').includes(term))) {
        return false
      }
    }
    return true
  })
}

export function computeTabCounts(leads, nowMs = Date.now()) {
  let ouverts = 0
  let moi = 0
  let gagne = 0
  let perdu = 0
  let relances = 0

  for (const lead of leads) {
    const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'
    if (!isClosed) {
      ouverts++
      if (['MARYLINE', 'Moi', 'Fatou'].includes(lead.responsable)) moi++
      const idle = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
      if (idle >= 7) relances++
    }
    if (lead.statut === 'gagne') gagne++
    if (lead.statut === 'perdu') perdu++
  }

  return {
    ouverts,
    moi,
    gagne,
    perdu,
    relances,
    tous: leads.length,
  }
}

export function computeTableTotals(leads) {
  let montantTotal = 0
  let pondereTotal = 0
  let probSum = 0

  for (const lead of leads) {
    const amount = Number(lead.montant_potentiel) || 0
    const prob = Number(lead.probabilite ?? STAGE_PROBABILITIES[lead.statut] ?? 0)
    montantTotal += amount
    pondereTotal += (amount * prob) / 100
    probSum += prob
  }

  return {
    count: leads.length,
    montantTotal,
    pondereTotal,
    avgProbability: leads.length ? Math.round(probSum / leads.length) : 0,
  }
}

export function computeFunnelData(leads) {
  const orderedStages = STAGES.filter((s) => s.value !== 'perdu')
  const totalNonLost = leads.filter((l) => l.statut !== 'perdu').length || 1
  const stageIndex = Object.fromEntries(orderedStages.map((s, i) => [s.value, i]))

  return orderedStages.map((stage, idx) => {
    const exactCount = leads.filter((l) => l.statut === stage.value).length
    const cumulativeCount = leads.filter((l) => {
      const lIdx = stageIndex[l.statut]
      return lIdx !== undefined && lIdx >= idx
    }).length
    const share = Math.round((cumulativeCount / totalNonLost) * 100)
    return {
      ...stage,
      count: exactCount,
      cumulativeCount,
      share,
    }
  })
}

export function computeSourceBreakdown(leads) {
  const totalPipeline = leads.reduce((sum, l) => sum + (Number(l.montant_potentiel) || 0), 0) || 1
  return SOURCES.map((source) => {
    const matching = leads.filter((l) => l.source === source.value)
    const amount = matching.reduce((sum, l) => sum + (Number(l.montant_potentiel) || 0), 0)
    const openCount = matching.filter((l) => l.statut !== 'gagne' && l.statut !== 'perdu').length
    return {
      ...source,
      count: matching.length,
      openCount,
      amount,
      percent: Math.round((amount / totalPipeline) * 100),
    }
  }).sort((a, b) => b.amount - a.amount)
}

export function groupForecastLeads(leads) {
  const groups = new Map()
  for (const lead of leads) {
    if (lead.statut === 'gagne' || lead.statut === 'perdu') continue
    const key = lead.date_cloture_prevue ? lead.date_cloture_prevue.slice(0, 7) : 'sans-date'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(lead)
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
}

export function groupTasksByUrgency(leads, nowMs = Date.now()) {
  const overdue = []
  const today = []
  const upcoming = []
  const done = []

  const nowDate = new Date(nowMs)
  const todayStartMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate())

  for (const lead of leads) {
    if (lead.statut === 'gagne' || lead.statut === 'perdu') {
      done.push({ ...lead, urgency: 'done', idleDays: 0 })
      continue
    }
    const idleDays = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
    let relanceDiffDays = null
    if (lead.prochaine_relance) {
      const parsed = new Date(lead.prochaine_relance)
      if (!Number.isNaN(parsed.getTime())) {
        const relanceStartMs = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
        relanceDiffDays = Math.round((relanceStartMs - todayStartMs) / 86400000)
      }
    }

    if (idleDays >= 7 || (relanceDiffDays !== null && relanceDiffDays < 0)) {
      overdue.push({ ...lead, urgency: 'overdue', idleDays })
    } else if (relanceDiffDays !== null && relanceDiffDays <= 1) {
      today.push({ ...lead, urgency: 'today', idleDays })
    } else {
      upcoming.push({ ...lead, urgency: 'upcoming', idleDays })
    }
  }

  return { overdue, today, upcoming, done }
}

export function groupCrmTasksByUrgency(tasks, nowMs = Date.now()) {
  const grouped = { overdue: [], today: [], upcoming: [] }
  const now = new Date(nowMs)

  for (const task of tasks) {
    if (task.status !== 'pending') continue
    const dueAt = new Date(task.due_at)
    if (Number.isNaN(dueAt.getTime())) continue
    const urgency = dueAt.getTime() < nowMs
      ? 'overdue'
      : dueAt.getFullYear() === now.getFullYear()
        && dueAt.getMonth() === now.getMonth()
        && dueAt.getDate() === now.getDate()
        ? 'today'
        : 'upcoming'
    grouped[urgency].push({ ...task, urgency })
  }

  return grouped
}

export function filterInboxItems(items, { tab = 'all', search = '' } = {}) {
  const q = search.trim().toLocaleLowerCase('fr')
  return items.filter((item) => {
    if (tab === 'archived') {
      if (!item.archived) return false
    } else {
      if (item.archived) return false
      if (tab === 'unread' && !item.unread) return false
      if (tab === 'alerts' && item.type !== 'alert') return false
      if (tab === 'messages' && item.type !== 'message' && item.type !== 'email') return false
      if (tab === 'orders' && item.type !== 'order') return false
    }
    if (q) {
      return [item.title, item.body, item.lead_name, item.channel]
        .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
    }
    return true
  })
}

export function filterMessageThreads(threads, { tab = 'all', channel = 'all', search = '' } = {}) {
  const q = search.trim().toLocaleLowerCase('fr')
  return threads.filter((thread) => {
    if (tab === 'unread' && (Number(thread.unread_count) || 0) === 0) return false
    if (channel !== 'all' && thread.channel !== channel) return false
    if (q) {
      const lastMsg = thread.messages?.[thread.messages.length - 1]?.text || ''
      return [thread.contact_name, thread.context, lastMsg]
        .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
    }
    return true
  })
}

export function filterEmails(emails, { folder = 'inbox', search = '' } = {}) {
  const q = search.trim().toLocaleLowerCase('fr')
  return emails.filter((email) => {
    if (folder === 'starred') {
      if (!email.starred || email.folder === 'archive') return false
    } else if (email.folder !== folder) {
      return false
    }
    if (q) {
      return [email.subject, email.from_name, email.from_email, email.preview]
        .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
    }
    return true
  })
}

export function filterMeetingsByView(meetings, { view = 'week', todayIso = new Date().toISOString().slice(0, 10) } = {}) {
  if (view === 'today') {
    return meetings.filter((m) => m.date === todayIso)
  }
  if (view === 'week') {
    const startMs = Date.parse(`${todayIso}T00:00:00Z`)
    const endMs = startMs + 7 * 86400000
    return meetings.filter((m) => {
      const t = Date.parse(`${m.date}T00:00:00Z`)
      return !Number.isNaN(t) && t >= startMs - 86400000 && t <= endMs
    })
  }
  return meetings
}

export function filterNotes(notes, { tab = 'all', search = '' } = {}) {
  const q = search.trim().toLocaleLowerCase('fr')
  return notes.filter((note) => {
    if (tab === 'pinned' && !note.pinned) return false
    if (tab === 'meetings' && note.category !== 'Rendez-vous') return false
    if (tab === 'mine' && note.author !== 'MARYLINE') return false
    if (q) {
      return [note.title, note.content, note.lead_name, note.category]
        .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
    }
    return true
  })
}

export const PRODUCT_CATEGORIES = [
  'Chemises',
  'T-shirts',
  'Polos',
  'Pantalons & Jeans',
  'Ensembles lin',
  'Chaussures',
  'Accessoires',
]

export const ORDER_STATUSES = [
  { value: 'en_preparation', label: 'En préparation', color: '#2563EB', bg: 'bg-blue-50 text-blue-700 border-blue-200/80' },
  { value: 'retouche', label: 'Retouche atelier', color: '#D97706', bg: 'bg-amber-50 text-amber-800 border-amber-200/80' },
  { value: 'expediee', label: 'Expédiée', color: '#7C3AED', bg: 'bg-violet-50 text-violet-700 border-violet-200/80' },
  { value: 'livree', label: 'Livrée', color: '#15803D', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
  { value: 'annulee', label: 'Annulée', color: '#6B7280', bg: 'bg-gray-100 text-gray-600 border-gray-200/80' },
]

export function getOrderStatusMeta(status) {
  return ORDER_STATUSES.find((s) => s.value === status) || ORDER_STATUSES[0]
}

export function filterProducts(products, { category = 'all', stockFilter = 'all', search = '' } = {}) {
  const q = search.trim().toLocaleLowerCase('fr')
  return products.filter((product) => {
    if (category !== 'all' && product.category !== category) return false
    const stock = Number(product.stock) || 0
    if (stockFilter === 'in_stock' && stock <= 0) return false
    if (stockFilter === 'low' && stock > 3) return false
    if (q) {
      return [product.name, product.sku, product.category, product.variants, product.description]
        .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
    }
    return true
  })
}

export function filterOrders(orders, { status = 'all', search = '' } = {}) {
  const q = search.trim().toLocaleLowerCase('fr')
  return orders.filter((order) => {
    if (status !== 'all' && order.status !== status) return false
    if (q) {
      const itemNames = (order.items || []).map((it) => it.product_name).join(' ')
      return [order.order_number, order.customer_name, order.delivery_method, order.channel, itemNames]
        .some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
    }
    return true
  })
}

export function computeOrderTotal(items = []) {
  return items.reduce((sum, item) => {
    const qty = Math.max(1, Number(item.qty) || 0)
    const unit = Math.max(0, Number(item.unit_price) || 0)
    return sum + qty * unit
  }, 0)
}

export const ORDER_FLOW_STEPS = ['en_preparation', 'retouche', 'expediee', 'livree']

export function getNextOrderStatus(status) {
  const idx = ORDER_FLOW_STEPS.indexOf(status)
  if (idx === -1 || idx >= ORDER_FLOW_STEPS.length - 1) return null
  return ORDER_FLOW_STEPS[idx + 1]
}

export function getOrderStepProgress(status) {
  if (status === 'annulee') {
    return { stepIndex: 0, totalSteps: ORDER_FLOW_STEPS.length, percent: 0, isCancelled: true }
  }
  const idx = ORDER_FLOW_STEPS.indexOf(status)
  const stepIndex = idx === -1 ? 1 : idx + 1
  return {
    stepIndex,
    totalSteps: ORDER_FLOW_STEPS.length,
    percent: Math.round((stepIndex / ORDER_FLOW_STEPS.length) * 100),
    isCancelled: false,
  }
}

export function sortOrders(orders = [], sortBy = 'expected_date', sortDir = 'asc') {
  const dir = sortDir === 'desc' ? -1 : 1
  return [...orders].sort((a, b) => {
    if (sortBy === 'total') {
      return ((Number(a.total) || 0) - (Number(b.total) || 0)) * dir
    }
    if (sortBy === 'customer_name') {
      return String(a.customer_name || '').localeCompare(String(b.customer_name || ''), 'fr') * dir
    }
    if (sortBy === 'status') {
      return String(a.status || '').localeCompare(String(b.status || ''), 'fr') * dir
    }
    if (sortBy === 'order_number') {
      return String(a.order_number || '').localeCompare(String(b.order_number || ''), 'fr') * dir
    }
    return String(a.expected_date || '').localeCompare(String(b.expected_date || '')) * dir
  })
}

export function computeCatalogSummary(products = [], orders = []) {
  const totalProducts = products.length
  const totalUnits = products.reduce((sum, p) => sum + Math.max(0, Number(p.stock) || 0), 0)
  const lowStockCount = products.filter((p) => (Number(p.stock) || 0) <= 3).length
  const inventoryValue = products.reduce((sum, p) => sum + (Math.max(0, Number(p.stock) || 0) * (Number(p.price) || 0)), 0)

  const activeOrders = orders.filter((o) => o.status !== 'livree' && o.status !== 'annulee').length
  const deliveredRevenue = orders
    .filter((o) => o.status === 'livree')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const ordersVolume = orders
    .filter((o) => o.status !== 'annulee')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0)

  return {
    totalProducts,
    totalUnits,
    lowStockCount,
    inventoryValue,
    activeOrders,
    deliveredRevenue,
    ordersVolume,
  }
}

export const DASHBOARD_PERIODS = [
  { value: 'month', label: 'Ce mois', days: 30 },
  { value: 'quarter', label: 'Trimestre', days: 90 },
  { value: 'year', label: 'Année', days: 365 },
]

export function getDashboardPeriodMeta(period = 'month') {
  return DASHBOARD_PERIODS.find((p) => p.value === period) || DASHBOARD_PERIODS[0]
}

function parseIsoTimestampMs(value) {
  if (!value) return null
  const str = String(value)
  const iso = str.includes('T') ? str : `${str.replace(' ', 'T')}Z`
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? null : ms
}

export function filterLeadsByPeriod(leads = [], period = 'month', nowMs = Date.now()) {
  const { days } = getDashboardPeriodMeta(period)
  const windowMs = days * 86400000
  return leads.filter((lead) => {
    const refMs =
      parseIsoTimestampMs(lead.date_cloture) ??
      parseIsoTimestampMs(lead.date_creation) ??
      parseIsoTimestampMs(lead.dernier_contact)
    if (refMs === null) return true
    return nowMs - refMs <= windowMs
  })
}

function matchesWorkerLead(worker, lead) {
  const resp = String(lead?.responsable || '').trim().toLocaleLowerCase('fr')
  if (!resp) return false
  const candidates = [worker?.shortName, worker?.firstName, worker?.name, worker?.id]
    .filter(Boolean)
    .map((v) => String(v).trim().toLocaleLowerCase('fr'))
  return candidates.some((c) => c === resp || resp.includes(c))
}

export function computeDashboardKpis(leads = [], workers = [], period = 'month', nowMs = Date.now()) {
  const periodLeads = filterLeadsByPeriod(leads, period, nowMs)
  const totalProjects = periodLeads.length
  let openProjects = 0
  let pendingOrders = 0
  let overdueAlerts = 0
  let wonCount = 0
  let lostCount = 0
  let wonRevenue = 0
  let pipelineAmount = 0

  for (const lead of periodLeads) {
    const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'
    const amount = Number(lead.montant_potentiel) || 0
    if (!isClosed) {
      openProjects++
      pipelineAmount += amount
      if (lead.statut === 'commande_en_attente') pendingOrders++
      const idle = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
      if (idle >= 7) overdueAlerts++
    } else if (lead.statut === 'gagne') {
      wonCount++
      wonRevenue += amount
    } else if (lead.statut === 'perdu') {
      lostCount++
    }
  }

  const openSharePct = totalProjects ? Math.round((openProjects / totalProjects) * 100) : 0
  const activeTasksCount = openProjects + pendingOrders
  const onTrackPct = activeTasksCount
    ? Math.max(0, Math.round(((activeTasksCount - overdueAlerts) / activeTasksCount) * 100))
    : 100

  const activeWorkersCount = workers.filter((w) =>
    periodLeads.some((lead) => matchesWorkerLead(w, lead))
  ).length
  const workersLoadPct = workers.length ? Math.round((activeWorkersCount / workers.length) * 100) : 0

  const closedCount = wonCount + lostCount
  const conversionPct = closedCount ? Math.round((wonCount / closedCount) * 100) : 0

  return {
    period,
    periodLeads,
    totalProjects,
    openProjects,
    openSharePct,
    activeTasksCount,
    overdueAlerts,
    onTrackPct,
    totalWorkers: workers.length,
    activeWorkersCount,
    workersLoadPct,
    wonCount,
    wonRevenue,
    pipelineAmount,
    conversionPct,
  }
}

export function computeTeamPerformance(leads = [], workers = [], period = 'month', nowMs = Date.now()) {
  const periodLeads = filterLeadsByPeriod(leads, period, nowMs)
  const periodMultiplier = period === 'year' ? 12 : period === 'quarter' ? 3 : 1

  return workers
    .map((worker) => {
      const assigned = periodLeads.filter((lead) => matchesWorkerLead(worker, lead))
      let openCount = 0
      let wonCount = 0
      let lostCount = 0
      let wonRevenue = 0
      let pipelineValue = 0
      let pendingFollowups = 0

      for (const lead of assigned) {
        const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'
        const amount = Number(lead.montant_potentiel) || 0
        if (!isClosed) {
          openCount++
          pipelineValue += amount
          const idle = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
          const relanceMs = parseIsoTimestampMs(lead.prochaine_relance)
          if (idle >= 7 || (relanceMs !== null && relanceMs <= nowMs)) {
            pendingFollowups++
          }
        } else if (lead.statut === 'gagne') {
          wonCount++
          wonRevenue += amount
        } else if (lead.statut === 'perdu') {
          lostCount++
        }
      }

      const closedCount = wonCount + lostCount
      const conversionRate = closedCount ? Math.round((wonCount / closedCount) * 100) : 0
      const baseTarget = Number(worker?.monthlyTargetCfa) || 700000
      const targetCfa = baseTarget * periodMultiplier
      const attainmentPct = Math.min(100, Math.round((wonRevenue / Math.max(1, targetCfa)) * 100))
      const netMarginCfa = Math.round(wonRevenue * 0.48)
      const netMarginPct = 48

      return {
        id: worker.id,
        name: worker.name,
        shortName: worker.shortName || worker.firstName || worker.name,
        role: worker.role,
        gradient: worker.gradient,
        totalCount: assigned.length,
        openCount,
        wonCount,
        lostCount,
        wonRevenue,
        pipelineValue,
        conversionRate,
        pendingFollowups,
        targetCfa,
        attainmentPct,
        netMarginCfa,
        netMarginPct,
      }
    })
    .sort((a, b) => b.wonRevenue - a.wonRevenue || b.pipelineValue - a.pipelineValue || b.totalCount - a.totalCount)
}

export function normalizeWhatsappPhone(phone = '') {
  const digits = String(phone || '').replace(/\D+/g, '')
  if (digits.length < 6) return ''
  return digits
}

export function buildWhatsappFollowUpMessage(lead = {}) {
  const clientName = String(lead.nom || '').trim()
  const greeting = clientName ? `Bonjour ${clientName},` : 'Bonjour,'
  const itemParts = [lead.produit, lead.variante].filter((v) => v && String(v).trim())
  const itemText = itemParts.length > 0 ? ` concernant votre ${itemParts.join(' (' )}${itemParts.length > 1 ? ')' : ''}` : ' suite à votre demande chez MARYLINE'
  const amount = Number(lead.montant_potentiel) || 0
  const amountText = amount > 0 ? ` (${formatCfa(amount)})` : ''

  let closing = 'Souhaitez-vous finaliser votre commande ou avez-vous besoin d’informations complémentaires ?'
  if (lead.statut === 'commande_a_confirmer' || lead.statut === 'commande_en_attente') {
    closing = 'Pouvez-vous nous confirmer vos disponibilités pour finaliser la livraison ?'
  } else if (lead.statut === 'nouveau' || lead.statut === 'a_contacter') {
    closing = 'Cet article est toujours disponible : souhaitez-vous réserver votre taille ?'
  }

  return `${greeting} c'est l'équipe MARYLINE. Nous revenons vers vous${itemText}${amountText}. ${closing}`
}

export function buildWhatsappFollowUpUrl(lead = {}, customMessage) {
  const message = String(customMessage || buildWhatsappFollowUpMessage(lead)).trim()
  const phone = normalizeWhatsappPhone(lead.telephone)
  const encoded = encodeURIComponent(message)
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`
}

export const TEAM_GENERAL_CHANNEL_ID = 'general'

export function getDirectChannelId(memberA, memberB) {
  const a = String(memberA || '').trim().toLowerCase()
  const b = String(memberB || '').trim().toLowerCase()
  if (!a || !b || a === b) return TEAM_GENERAL_CHANNEL_ID
  const sorted = [a, b].sort((x, y) => x.localeCompare(y))
  return `dm:${sorted[0]}::${sorted[1]}`
}

export function isDirectChannelForMember(channelId, memberId) {
  const cleanChannel = String(channelId || '').trim().toLowerCase()
  const cleanMember = String(memberId || '').trim().toLowerCase()
  if (!cleanChannel.startsWith('dm:') || !cleanMember) return false
  const parts = cleanChannel.slice(3).split('::')
  return parts.length === 2 && (parts[0] === cleanMember || parts[1] === cleanMember)
}

export function getDirectChannelPartnerId(channelId, currentMemberId) {
  const cleanChannel = String(channelId || '').trim().toLowerCase()
  const cleanMember = String(currentMemberId || '').trim().toLowerCase()
  if (!cleanChannel.startsWith('dm:')) return null
  const parts = cleanChannel.slice(3).split('::')
  if (parts.length !== 2) return null
  if (parts[0] === cleanMember) return parts[1]
  if (parts[1] === cleanMember) return parts[0]
  return null
}

export function buildTeamNotificationTargetIds({ channelId = TEAM_GENERAL_CHANNEL_ID, senderId = '', recipientId = '', members = [] }) {
  const cleanSender = String(senderId || '').trim().toLowerCase()
  if (channelId === TEAM_GENERAL_CHANNEL_ID) {
    return members
      .map((m) => String(m.id || '').trim().toLowerCase())
      .filter((id) => id && id !== cleanSender)
  }
  const explicitRecipient = String(recipientId || '').trim().toLowerCase()
  const partnerFromChannel = getDirectChannelPartnerId(channelId, cleanSender)
  const target = explicitRecipient || partnerFromChannel
  if (!target || target === cleanSender) return []
  return [target]
}

export function filterTeamMessagesByChannel(messages = [], channelId = TEAM_GENERAL_CHANNEL_ID, currentMemberId = 'maryline') {
  const cleanChannel = String(channelId || TEAM_GENERAL_CHANNEL_ID).trim().toLowerCase()
  const cleanMember = String(currentMemberId || '').trim().toLowerCase()

  return messages
    .filter((msg) => {
      if (!msg || msg.channelId !== cleanChannel) return false
      if (cleanChannel === TEAM_GENERAL_CHANNEL_ID) return true
      return isDirectChannelForMember(cleanChannel, cleanMember)
    })
    .slice()
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
}

export function computeTeamUnreadState(notifications = [], currentMemberId = 'maryline') {
  const cleanMember = String(currentMemberId || '').trim().toLowerCase()
  const unreadNotifications = notifications
    .filter((n) => n && String(n.recipientId || '').toLowerCase() === cleanMember && !n.read)
    .slice()
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))

  const byChannel = {}
  for (const notif of unreadNotifications) {
    const key = notif.channelId || TEAM_GENERAL_CHANNEL_ID
    byChannel[key] = (byChannel[key] || 0) + 1
  }

  return {
    totalUnread: unreadNotifications.length,
    byChannel,
    unreadNotifications,
  }
}

function capitalizeFrenchLabel(text = '') {
  if (!text) return ''
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function getUtcMonthKey(value) {
  const ms = parseIsoTimestampMs(value)
  if (ms === null) return null
  const date = new Date(ms)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function buildMonthBuckets(monthsCount = 6, nowMs = Date.now()) {
  const count = Math.max(1, Math.min(24, Number(monthsCount) || 6))
  const nowDate = new Date(nowMs)
  const currentYear = nowDate.getUTCFullYear()
  const currentMonth = nowDate.getUTCMonth()
  const shortFmt = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' })
  const fullFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

  const buckets = []
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date(Date.UTC(currentYear, currentMonth - offset, 1))
    const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    const shortLabel = capitalizeFrenchLabel(shortFmt.format(date))
    const label = count > 6 && date.getUTCMonth() === 0
      ? `${shortLabel} ${String(date.getUTCFullYear()).slice(-2)}`
      : shortLabel
    buckets.push({
      monthKey,
      label,
      fullLabel: capitalizeFrenchLabel(fullFmt.format(date)),
      createdCount: 0,
      wonCount: 0,
      lostCount: 0,
      closedCount: 0,
      conversionRate: 0,
      wonLeadsRevenue: 0,
      ordersRevenue: 0,
      ordersCount: 0,
      salesVolume: 0,
      pipelineVolume: 0,
    })
  }
  return buckets
}

export function computeMonthlyCrmMetrics(leads = [], orders = [], { monthsCount = 6, nowMs = Date.now() } = {}) {
  const buckets = buildMonthBuckets(monthsCount, nowMs)
  const byKey = new Map(buckets.map((bucket) => [bucket.monthKey, bucket]))
  const wonLeadIds = new Set()

  for (const lead of leads) {
    if (!lead) continue
    const amount = Math.max(0, Number(lead.montant_potentiel) || 0)
    const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'

    if (lead.statut === 'gagne' && lead.id != null) {
      wonLeadIds.add(String(lead.id))
    }

    const createdKey = getUtcMonthKey(lead.date_creation || lead.dernier_contact)
    if (createdKey && byKey.has(createdKey)) {
      const bucket = byKey.get(createdKey)
      bucket.createdCount += 1
      if (!isClosed) {
        bucket.pipelineVolume += amount
      }
    }

    if (isClosed) {
      const closedKey = getUtcMonthKey(
        lead.date_cloture || lead.date_maj || lead.dernier_contact || lead.date_creation
      )
      if (closedKey && byKey.has(closedKey)) {
        const bucket = byKey.get(closedKey)
        if (lead.statut === 'gagne') {
          bucket.wonCount += 1
          bucket.wonLeadsRevenue += amount
          bucket.salesVolume += amount
        } else {
          bucket.lostCount += 1
        }
      }
    }
  }

  for (const order of orders) {
    if (!order || order.status === 'annulee') continue
    if (order.lead_id != null && wonLeadIds.has(String(order.lead_id))) continue
    const orderKey = getUtcMonthKey(order.created_at || order.expected_date)
    if (!orderKey || !byKey.has(orderKey)) continue
    const bucket = byKey.get(orderKey)
    const total = Math.max(0, Number(order.total) || 0)
    bucket.ordersCount += 1
    bucket.ordersRevenue += total
    bucket.salesVolume += total
  }

  for (const bucket of buckets) {
    bucket.closedCount = bucket.wonCount + bucket.lostCount
    bucket.conversionRate = bucket.closedCount > 0
      ? Math.round((bucket.wonCount / bucket.closedCount) * 100)
      : 0
  }

  return buckets
}

export function computeLeadSourceDistribution(leads = [], period = 'all', nowMs = Date.now()) {
  const scopedLeads = period === 'all' ? leads : filterLeadsByPeriod(leads, period, nowMs)
  const map = new Map(
    SOURCES.map((source) => [
      source.value,
      {
        value: source.value,
        label: source.label,
        short: source.short,
        color: source.color,
        count: 0,
        openCount: 0,
        wonCount: 0,
        amount: 0,
        wonRevenue: 0,
      },
    ])
  )

  for (const lead of scopedLeads) {
    if (!lead) continue
    const rawKey = String(lead.source || 'autre').trim() || 'autre'
    if (!map.has(rawKey)) {
      const meta = getSourceMeta(rawKey)
      map.set(rawKey, {
        value: meta.value,
        label: meta.label,
        short: meta.short,
        color: meta.color,
        count: 0,
        openCount: 0,
        wonCount: 0,
        amount: 0,
        wonRevenue: 0,
      })
    }
    const entry = map.get(rawKey)
    const amount = Math.max(0, Number(lead.montant_potentiel) || 0)
    entry.count += 1
    entry.amount += amount
    if (lead.statut === 'gagne') {
      entry.wonCount += 1
      entry.wonRevenue += amount
    } else if (lead.statut !== 'perdu') {
      entry.openCount += 1
    }
  }

  const totalLeads = scopedLeads.length
  const totalAmount = scopedLeads.reduce((sum, l) => sum + Math.max(0, Number(l?.montant_potentiel) || 0), 0)

  const items = [...map.values()]
    .map((entry) => ({
      ...entry,
      sharePct: totalLeads > 0 ? Math.round((entry.count / totalLeads) * 100) : 0,
      amountPct: totalAmount > 0 ? Math.round((entry.amount / totalAmount) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || b.amount - a.amount)

  return {
    totalLeads,
    totalAmount,
    items,
  }
}

export function computeSalesVolumeSummary(monthlySeries = [], leads = [], orders = []) {
  const windowSalesVolume = monthlySeries.reduce((sum, m) => sum + (Number(m.salesVolume) || 0), 0)
  const windowPipelineVolume = monthlySeries.reduce((sum, m) => sum + (Number(m.pipelineVolume) || 0), 0)
  const windowWonCount = monthlySeries.reduce((sum, m) => sum + (Number(m.wonCount) || 0), 0)
  const windowClosedCount = monthlySeries.reduce((sum, m) => sum + (Number(m.closedCount) || 0), 0)
  const windowCreatedCount = monthlySeries.reduce((sum, m) => sum + (Number(m.createdCount) || 0), 0)

  const avgConversionRate = windowClosedCount > 0
    ? Math.round((windowWonCount / windowClosedCount) * 100)
    : 0

  let bestMonth = null
  for (const bucket of monthlySeries) {
    if ((bucket.salesVolume || 0) > (bestMonth?.salesVolume || 0)) {
      bestMonth = bucket
    }
  }

  const wonLeadIds = new Set()
  let allTimeSalesVolume = 0
  for (const lead of leads) {
    if (lead?.statut === 'gagne') {
      if (lead.id != null) wonLeadIds.add(String(lead.id))
      allTimeSalesVolume += Math.max(0, Number(lead.montant_potentiel) || 0)
    }
  }
  for (const order of orders) {
    if (!order || order.status === 'annulee') continue
    if (order.lead_id != null && wonLeadIds.has(String(order.lead_id))) continue
    allTimeSalesVolume += Math.max(0, Number(order.total) || 0)
  }

  return {
    windowSalesVolume,
    windowPipelineVolume,
    windowWonCount,
    windowClosedCount,
    windowCreatedCount,
    avgConversionRate,
    bestMonth,
    allTimeSalesVolume,
  }
}

export const ORDER_KANBAN_LANES = ORDER_STATUSES.filter((status) => status.value !== 'annulee')

export function hasExceededDragThreshold(dx, dy, thresholdPx = 6) {
  return Math.hypot(Number(dx) || 0, Number(dy) || 0) >= thresholdPx
}

export function groupOrdersByStatus(orders = []) {
  const lanes = ORDER_KANBAN_LANES.map((status) => ({
    ...status,
    orders: [],
    totalCfa: 0,
  }))
  const byStatus = new Map(lanes.map((lane) => [lane.value, lane]))

  for (const order of orders) {
    if (!order || order.status === 'annulee') continue
    const targetLane = byStatus.get(order.status) || byStatus.get('en_preparation')
    if (!targetLane) continue
    targetLane.orders.push(order)
    targetLane.totalCfa += Math.max(0, Number(order.total) || 0)
  }

  return lanes
}

export function applyOptimisticOrderStatus(orders = [], orderId, nextStatus) {
  const numericId = Number(orderId)
  return orders.map((order) =>
    Number(order?.id) === numericId ? { ...order, status: nextStatus } : order
  )
}

export const GHOST_THRESHOLD_PRESETS = [
  { value: 'rapide', label: 'Court (3j / 14j)', prospectDays: 3, dormantDays: 14 },
  { value: 'standard', label: 'Standard (7j / 30j)', prospectDays: 7, dormantDays: 30 },
  { value: 'large', label: 'Long (14j / 60j)', prospectDays: 14, dormantDays: 60 },
]

export const GHOST_FOLLOWUP_ANGLES = [
  { value: 'reprise', label: 'Reprise douce' },
  { value: 'stock', label: 'Article disponible' },
  { value: 'promo', label: 'Offre de retour' },
]

function normalizeSearchToken(text = '') {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function matchProductForLead(lead = {}, products = []) {
  const query = normalizeSearchToken(lead.produit || '')
  if (!query || !Array.isArray(products) || products.length === 0) {
    return { matchedProduct: null, stockStatus: 'unknown', stockCount: null }
  }

  const activeProducts = products.filter((p) => p && p.active !== false)
  let matched = activeProducts.find((p) => {
    const name = normalizeSearchToken(p.name)
    return name && (name === query || name.includes(query) || query.includes(name))
  })

  if (!matched) {
    const queryWords = query.split(' ').filter((w) => w.length >= 3)
    let bestScore = 0
    for (const product of activeProducts) {
      const target = `${normalizeSearchToken(product.name)} ${normalizeSearchToken(product.category)}`
      let score = 0
      for (const word of queryWords) {
        if (target.includes(word)) score += 1
      }
      if (score > bestScore) {
        bestScore = score
        matched = product
      }
    }
    if (bestScore === 0) matched = null
  }

  if (!matched) {
    return { matchedProduct: null, stockStatus: 'unknown', stockCount: null }
  }

  const stockCount = Math.max(0, Number(matched.stock) || 0)
  const stockStatus = stockCount <= 0
    ? 'out_of_stock'
    : stockCount <= 3
      ? 'low_stock'
      : 'in_stock'

  return {
    matchedProduct: matched,
    stockStatus,
    stockCount,
  }
}

function getGhostPresetMeta(preset = 'standard') {
  return GHOST_THRESHOLD_PRESETS.find((p) => p.value === preset) || GHOST_THRESHOLD_PRESETS[1]
}

export function classifyGhostCustomers(
  leads = [],
  orders = [],
  products = [],
  {
    preset = 'standard',
    group = 'all',
    search = '',
    onlyInStock = false,
    prospectDays,
    dormantDays,
  } = {},
  nowMs = Date.now()
) {
  const presetMeta = getGhostPresetMeta(preset)
  const prospectThreshold = Number.isFinite(Number(prospectDays))
    ? Math.max(1, Number(prospectDays))
    : presetMeta.prospectDays
  const dormantThreshold = Number.isFinite(Number(dormantDays))
    ? Math.max(1, Number(dormantDays))
    : presetMeta.dormantDays

  const ordersByLeadKey = new Map()
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || order.status === 'annulee') continue
    const keys = []
    if (order.lead_id != null) keys.push(`id:${order.lead_id}`)
    const phoneDigits = normalizeWhatsappPhone(order.customer_phone)
    if (phoneDigits) keys.push(`phone:${phoneDigits}`)
    const nameKey = normalizeSearchToken(order.customer_name)
    if (nameKey) keys.push(`name:${nameKey}`)

    const orderDate = order.created_at || order.expected_date || ''
    const orderMs = parseIsoTimestampMs(orderDate) || 0
    for (const key of keys) {
      const prev = ordersByLeadKey.get(key) || { count: 0, latestMs: 0, latestDate: '' }
      prev.count += 1
      if (orderMs > prev.latestMs) {
        prev.latestMs = orderMs
        prev.latestDate = orderDate
      }
      ordersByLeadKey.set(key, prev)
    }
  }

  const allGhosts = []

  for (const lead of Array.isArray(leads) ? leads : []) {
    if (!lead || lead.statut === 'perdu') continue

    const leadKeys = [
      lead.id != null ? `id:${lead.id}` : '',
      normalizeWhatsappPhone(lead.telephone) ? `phone:${normalizeWhatsappPhone(lead.telephone)}` : '',
      normalizeSearchToken(lead.nom) ? `name:${normalizeSearchToken(lead.nom)}` : '',
    ].filter(Boolean)

    let linkedOrderStats = null
    for (const key of leadKeys) {
      const candidate = ordersByLeadKey.get(key)
      if (candidate && (!linkedOrderStats || candidate.latestMs > linkedOrderStats.latestMs)) {
        linkedOrderStats = candidate
      }
    }

    const isWonCustomer = lead.statut === 'gagne'
    const contactMs = parseIsoTimestampMs(lead.dernier_contact) || 0
    const majMs = parseIsoTimestampMs(lead.date_maj) || 0
    const closeMs = parseIsoTimestampMs(lead.date_cloture) || 0
    const createdMs = parseIsoTimestampMs(lead.date_creation) || 0
    const orderMs = linkedOrderStats?.latestMs || 0

    let refMs = 0
    if (isWonCustomer) {
      refMs = Math.max(contactMs, closeMs, orderMs, majMs, createdMs)
    } else {
      refMs = contactMs || majMs || createdMs
    }

    if (!refMs) continue
    const idleDays = Math.max(0, Math.floor((nowMs - refMs) / 86400000))

    let ghostGroup = null
    if (isWonCustomer) {
      if (idleDays >= dormantThreshold) ghostGroup = 'dormants'
    } else if (idleDays >= prospectThreshold) {
      ghostGroup = 'disparus'
    }

    if (!ghostGroup) continue

    const stockInfo = matchProductForLead(lead, products)
    const isCritical = ghostGroup === 'disparus'
      ? idleDays >= prospectThreshold * 2
      : idleDays >= dormantThreshold * 2

    allGhosts.push({
      ...lead,
      ghostGroup,
      ghostGroupLabel: ghostGroup === 'disparus' ? 'Prospect disparu' : 'Client dormant',
      ghostSubLabel: ghostGroup === 'disparus' ? 'Jamais acheté · sans réponse' : 'Déjà acheté · inactif',
      idleDays,
      isCritical,
      orderCount: linkedOrderStats?.count || (isWonCustomer ? 1 : 0),
      matchedProduct: stockInfo.matchedProduct,
      stockStatus: stockInfo.stockStatus,
      stockCount: stockInfo.stockCount,
      isInStock: stockInfo.stockStatus === 'in_stock' || stockInfo.stockStatus === 'low_stock',
    })
  }

  allGhosts.sort((a, b) =>
    b.idleDays - a.idleDays ||
    (Number(b.montant_potentiel) || 0) - (Number(a.montant_potentiel) || 0)
  )

  const disparusCount = allGhosts.filter((g) => g.ghostGroup === 'disparus').length
  const dormantsCount = allGhosts.filter((g) => g.ghostGroup === 'dormants').length
  const recoverableCfa = allGhosts.reduce((sum, g) => sum + Math.max(0, Number(g.montant_potentiel) || 0), 0)
  const inStockCount = allGhosts.filter((g) => g.isInStock).length

  const term = String(search || '').trim().toLocaleLowerCase('fr')
  const items = allGhosts.filter((item) => {
    if (group !== 'all' && item.ghostGroup !== group) return false
    if (onlyInStock && !item.isInStock) return false
    if (term) {
      const haystack = [
        item.nom,
        item.telephone,
        item.email,
        item.produit,
        item.variante,
        item.ville,
        item.pays,
        item.responsable,
        item.matchedProduct?.name,
      ]
      if (!haystack.some((v) => v && String(v).toLocaleLowerCase('fr').includes(term))) {
        return false
      }
    }
    return true
  })

  return {
    items,
    allGhosts,
    thresholds: {
      preset: presetMeta.value,
      label: presetMeta.label,
      prospectDays: prospectThreshold,
      dormantDays: dormantThreshold,
    },
    counts: {
      total: allGhosts.length,
      disparus: disparusCount,
      dormants: dormantsCount,
      recoverableCfa,
      inStockCount,
    },
  }
}

export function buildGhostFollowUpMessage(ghostLead = {}, angle = 'reprise') {
  const clientName = String(ghostLead.nom || '').trim()
  const greeting = clientName ? `Bonjour ${clientName},` : 'Bonjour,'
  const itemParts = [ghostLead.produit, ghostLead.variante].filter((v) => v && String(v).trim())
  const itemLabel = itemParts.length > 0 ? itemParts.join(' · ') : 'nos pièces du moment'
  const isDormant = ghostLead.ghostGroup === 'dormants' || ghostLead.statut === 'gagne'

  if (angle === 'stock') {
    if (isDormant) {
      return `${greeting} c'est l'équipe MARYLINE. Comme vous aviez apprécié ${itemLabel}, nous voulions vous prévenir que nos nouveaux arrivages assortis sont disponibles en stock aujourd'hui. Souhaitez-vous recevoir les photos en avant-première ?`
    }
    return `${greeting} bonne nouvelle chez MARYLINE ! L’article ${itemLabel} qui vous intéressait est disponible en stock aujourd'hui. Souhaitez-vous que nous vous réservions votre taille ?`
  }

  if (angle === 'promo') {
    if (isDormant) {
      return `${greeting} merci encore pour votre confiance chez MARYLINE. Pour votre retour, nous vous réservons un avantage fidélité exclusif sur notre nouvelle collection cette semaine. Quel style recherchez-vous en ce moment ?`
    }
    return `${greeting} c'est l'équipe MARYLINE. Pour finaliser votre première commande sur ${itemLabel}, nous pouvons vous proposer un petit geste commercial ou la livraison prioritaire cette semaine. Souhaitez-vous en profiter ?`
  }

  if (isDormant) {
    return `${greeting} c'est l'équipe MARYLINE. Cela fait un petit moment depuis votre dernière commande (${itemLabel}). Nous avons reçu de nouvelles pièces qui correspondent à votre style : souhaitez-vous que je vous envoie une sélection rapide ?`
  }

  return `${greeting} c'est l'équipe MARYLINE. Nous revenons vers vous concernant ${itemLabel} : avez-vous besoin de précisions sur la taille, les coloris ou la livraison pour finaliser ?`
}

// --- Module 2: Style & Buying Profiles (Personal Shopper) ---
export const BUYING_PROFILES = [
  {
    value: 'presse',
    label: 'Client pressé (gain de temps)',
    shortLabel: 'Pressé',
    desc: 'Veut des propositions directes, disponibles immédiatement et prêtes à livrer.',
  },
  {
    value: 'style',
    label: 'Client Réseaux · Style & Notoriété',
    shortLabel: 'Style & Réseaux',
    desc: 'Cherche un accompagnement régulier pour renouveler sa garde-robe.',
  },
]

export const STYLE_CATEGORIES = [
  { value: 'bureau', label: 'Bureau / Formel' },
  { value: 'soiree', label: 'Soirée & Gala' },
  { value: 'decontracte', label: 'Décontracté / Casual' },
]

export function getBuyingProfileMeta(value) {
  return BUYING_PROFILES.find((p) => p.value === value) || null
}

export function getStyleCategoryMeta(value) {
  return STYLE_CATEGORIES.find((s) => s.value === value) || null
}

export function normalizeStyleProfile(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const budget = Math.max(0, Number(source.avg_budget) || 0)
  return {
    top_size: String(source.top_size || '').trim().toUpperCase(),
    bottom_size: String(source.bottom_size || '').trim().toUpperCase(),
    shoe_size: String(source.shoe_size || '').trim().toUpperCase(),
    favorite_colors: String(source.favorite_colors || '').trim(),
    style: STYLE_CATEGORIES.some((s) => s.value === source.style) ? source.style : '',
    avg_budget: budget,
  }
}

function extractVariantSizeSet(variantsText = '') {
  const raw = String(variantsText || '').split('·')[0] || ''
  const sizes = new Set()
  const rangeMatch = raw.match(/\b(\d{2})\s*[–-]\s*(\d{2})\b/)
  if (rangeMatch) {
    const start = Number(rangeMatch[1])
    const end = Number(rangeMatch[2])
    if (start > 0 && end >= start && end - start <= 15) {
      for (let n = start; n <= end; n++) sizes.add(String(n))
    }
  }
  for (const token of raw.split(/[,/;]+/).map((t) => t.trim().toUpperCase()).filter(Boolean)) {
    if (!/\d+\s*[–-]\s*\d+/.test(token)) {
      sizes.add(token)
    }
  }
  return sizes
}

function extractProductColors(product = {}) {
  const colors = []
  if (Array.isArray(product.photos)) {
    for (const p of product.photos) {
      if (p?.colorName) colors.push(String(p.colorName).trim())
    }
  }
  const parts = String(product.variants || '').split('·')
  if (parts.length > 1) {
    for (const c of parts.slice(1).join(' ').split(/[,/;]+/)) {
      const clean = c.trim()
      if (clean && !colors.some((x) => normalizeSearchToken(x) === normalizeSearchToken(clean))) {
        colors.push(clean)
      }
    }
  }
  return colors
}

function inferStyleAffinity(product = {}) {
  const text = normalizeSearchToken(`${product.name || ''} ${product.category || ''} ${product.description || ''}`)
  const affinities = new Set()
  if (/(chemise|tailleur|pantalon|chino|bureau|formel|veste|costume)/.test(text)) affinities.add('bureau')
  if (/(soiree|gala|satin|caftan|brode|ceremonie|dore)/.test(text)) affinities.add('soiree')
  if (/(t shirt|polo|jean|lin|casual|decontracte|sandale|mocassin|ensemble)/.test(text)) affinities.add('decontracte')
  return affinities
}

export function buildPersonalShopperMessage(lead = {}, product = {}, reasons = []) {
  const name = String(lead.nom || '').trim()
  const greeting = name ? `Bonjour ${name},` : 'Bonjour,'
  const productName = String(product.name || 'notre nouvel arrivage').trim()
  const priceText = Number(product.price) > 0 ? ` (${formatCfa(product.price)})` : ''
  const profile = lead.buying_profile || ''
  const style = normalizeStyleProfile(lead.style_profile)

  const sizeHint =
    /chaussure|sandale|mocassin/i.test(`${product.category || ''} ${product.name || ''}`)
      ? style.shoe_size
      : /pantalon|jean/i.test(`${product.category || ''} ${product.name || ''}`)
        ? style.bottom_size
        : style.top_size

  const sizeClause = sizeHint ? ` en taille ${sizeHint}` : ''
  const colorHint = reasons.find((r) => r.startsWith('Coloris '))

  if (profile === 'presse') {
    return `${greeting} c'est MARYLINE. Nous venons de recevoir ${productName}${priceText}${sizeClause}, disponible dès aujourd'hui pour livraison rapide${colorHint ? ` (${colorHint.toLowerCase()})` : ''}. Voulez-vous que je vous bloque la pièce maintenant ?`
  }

  if (profile === 'style') {
    return `${greeting} c'est MARYLINE. En pensant à votre garde-robe, nous venons d'ajouter ${productName}${priceText}${sizeClause}${colorHint ? ` (${colorHint.toLowerCase()})` : ''}. Souhaitez-vous recevoir les photos portées en avant-première pour votre prochain look ?`
  }

  return `${greeting} c'est MARYLINE. Notre nouveauté ${productName}${priceText}${sizeClause} vient d'arriver en boutique. Souhaitez-vous que nous vous la réservions ?`
}

export function matchCustomersForProduct(product = {}, leads = [], orders = []) {
  if (!product || !Array.isArray(leads)) return []
  const productSizes = extractVariantSizeSet(product.variants)
  const productColors = extractProductColors(product)
  const productStyles = inferStyleAffinity(product)
  const productCategory = normalizeSearchToken(product.category || '')
  const productName = normalizeSearchToken(product.name || '')
  const price = Math.max(0, Number(product.price) || 0)

  const isShoe = /chaussure|mocassin|sandale/.test(`${productCategory} ${productName}`)
  const isBottom = /pantalon|jean|chino/.test(`${productCategory} ${productName}`)

  const matches = []

  for (const lead of leads) {
    if (!lead || lead.statut === 'perdu') continue
    const style = normalizeStyleProfile(lead.style_profile)
    const loyalty = computeCustomerLoyalty(lead, orders)
    const reasons = []
    let score = 0

    // 1. Size matching
    const leadVariantTokens = String(lead.variante || '').toUpperCase().split(/[\s·,/-]+/).filter(Boolean)
    const candidateSize = isShoe
      ? (style.shoe_size || leadVariantTokens.find((t) => /^\d{2}$/.test(t)) || '')
      : isBottom
        ? (style.bottom_size || leadVariantTokens.find((t) => /^\d{2}$/.test(t) || /^(XS|S|M|L|XL|XXL)$/.test(t)) || '')
        : (style.top_size || leadVariantTokens.find((t) => /^(XS|S|M|L|XL|XXL)$/.test(t)) || '')

    if (candidateSize && (productSizes.size === 0 || productSizes.has(candidateSize) || productSizes.has('STANDARD'))) {
      score += 35
      reasons.push(`Taille ${candidateSize} dispo`)
    } else if (candidateSize && productSizes.size > 0 && !productSizes.has(candidateSize)) {
      // Mismatched explicit size should penalize strongly
      score -= 25
    }

    // 2. Favorite color matching
    const favColors = style.favorite_colors
      .split(/[,/;]+/)
      .map((c) => c.trim())
      .filter(Boolean)
    let matchedColor = ''
    for (const fav of favColors) {
      const normFav = normalizeSearchToken(fav)
      const hit = productColors.find((pc) => {
        const normPc = normalizeSearchToken(pc)
        return normPc && normFav && (normPc.includes(normFav) || normFav.includes(normPc))
      })
      if (hit) {
        matchedColor = hit
        break
      }
    }
    if (matchedColor) {
      score += 25
      reasons.push(`Coloris ${matchedColor}`)
    }

    // 3. Style category affinity
    if (style.style && productStyles.has(style.style)) {
      score += 22
      const styleMeta = getStyleCategoryMeta(style.style)
      reasons.push(`Style ${styleMeta?.label || style.style}`)
    }

    // 4. Budget fit
    if (style.avg_budget > 0 && price > 0) {
      if (price <= style.avg_budget * 1.2) {
        score += 18
        reasons.push(`Budget ${formatCompactCfa(style.avg_budget)}`)
      } else {
        score -= 10
      }
    }

    // 5. Category / past interest match
    if (lead.produit) {
      const leadProd = normalizeSearchToken(lead.produit)
      const words = leadProd.split(' ').filter((w) => w.length >= 3)
      if (words.some((w) => productName.includes(w) || productCategory.includes(w))) {
        score += 20
        reasons.push(`Intérêt ${lead.produit}`)
      }
    }

    // 6. Buying profile & Loyalty boost
    if (lead.buying_profile === 'style') {
      score += 10
      if (!reasons.some((r) => r.startsWith('Style '))) reasons.push('Profil Style & Réseaux')
    } else if (lead.buying_profile === 'presse' && (Number(product.stock) || 0) > 0) {
      score += 8
      reasons.push('Prêt à livrer')
    }

    if (loyalty.tier === 'vip') {
      score += 10
      reasons.push('Client VIP')
    } else if (loyalty.tier === 'regulier') {
      score += 5
    }

    if (score >= 25 && reasons.length > 0) {
      matches.push({
        lead,
        score,
        reasons: reasons.slice(0, 4),
        loyalty,
        buyingProfileMeta: getBuyingProfileMeta(lead.buying_profile),
        suggestedMessage: buildPersonalShopperMessage(lead, product, reasons),
      })
    }
  }

  return matches.sort((a, b) => b.score - a.score || (b.loyalty?.totalSpent || 0) - (a.loyalty?.totalSpent || 0))
}

// --- Module 3: Loyalty Tiers (VIP / Régulier / Nouveau) & Perks ---
export const LOYALTY_TIERS = [
  {
    value: 'vip',
    label: 'VIP / Ami de la maison',
    shortLabel: 'VIP / Ami',
    tone: 'amber',
  },
  {
    value: 'regulier',
    label: 'Régulier',
    shortLabel: 'Régulier',
    tone: 'emerald',
  },
  {
    value: 'nouveau',
    label: 'Nouveau',
    shortLabel: 'Nouveau',
    tone: 'slate',
  },
]

export function getLoyaltyTierMeta(tier = 'nouveau') {
  return LOYALTY_TIERS.find((t) => t.value === tier) || LOYALTY_TIERS[2]
}

export function computeCustomerLoyalty(lead = {}, orders = [], nowMs = Date.now()) {
  const leadPhone = normalizeWhatsappPhone(lead?.telephone)
  const leadName = normalizeSearchToken(lead?.nom)

  const matchingOrders = []
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || order.status === 'annulee') continue
    const sameId = lead?.id != null && order.lead_id != null && Number(order.lead_id) === Number(lead.id)
    const orderPhone = normalizeWhatsappPhone(order.customer_phone)
    const samePhone = Boolean(leadPhone && orderPhone && leadPhone === orderPhone)
    const orderName = normalizeSearchToken(order.customer_name)
    const sameName = Boolean(leadName && orderName && leadName === orderName)
    if (sameId || samePhone || sameName) {
      matchingOrders.push(order)
    }
  }

  let orderCount = matchingOrders.length
  let totalSpent = matchingOrders.reduce((sum, o) => sum + Math.max(0, Number(o.total) || 0), 0)

  if (lead?.statut === 'gagne' && orderCount === 0) {
    orderCount = 1
    totalSpent = Math.max(0, Number(lead.montant_potentiel) || 0)
  } else if (lead?.statut === 'gagne' && totalSpent === 0) {
    totalSpent = Math.max(0, Number(lead.montant_potentiel) || 0)
  }

  let latestMs = parseIsoTimestampMs(lead?.date_cloture || lead?.dernier_contact) || 0
  for (const o of matchingOrders) {
    const ms = parseIsoTimestampMs(o.created_at || o.expected_date) || 0
    if (ms > latestMs) latestMs = ms
  }
  const recencyDays = latestMs > 0 ? Math.max(0, Math.floor((nowMs - latestMs) / 86400000)) : null

  let tier = 'nouveau'
  if (orderCount >= 3 || (orderCount >= 2 && totalSpent >= 180000)) {
    tier = 'vip'
  } else if (orderCount >= 2 || totalSpent >= 70000) {
    tier = 'regulier'
  }

  const nearVip = tier === 'regulier' && (orderCount === 2 || totalSpent >= 120000)
  const progressOrdersPct = Math.min(100, Math.round((orderCount / 3) * 100))
  const progressSpendPct = Math.min(100, Math.round((totalSpent / 180000) * 100))
  const progressToVipPct = tier === 'vip' ? 100 : Math.max(progressOrdersPct, progressSpendPct)

  const ordersNeeded = Math.max(0, 3 - orderCount)
  const nextStepHint = tier === 'vip'
    ? 'Statut maximal · Ami de la maison'
    : nearVip
      ? 'À 1 commande du palier VIP · geste commercial conseillé'
      : `Encore ${ordersNeeded} commande${ordersNeeded > 1 ? 's' : ''} pour le palier VIP`

  const perks = Array.isArray(lead?.perks) ? lead.perks : []
  const perksTotalValue = perks.reduce((sum, p) => sum + Math.max(0, Number(p?.value_cfa) || 0), 0)

  return {
    tier,
    tierMeta: getLoyaltyTierMeta(tier),
    orderCount,
    totalSpent,
    recencyDays,
    nearVip,
    progressToVipPct,
    nextStepHint,
    perksCount: perks.length,
    perksTotalValue,
    perks,
  }
}

export function computeLoyaltySummary(leads = [], orders = [], nowMs = Date.now()) {
  const wonCustomers = (Array.isArray(leads) ? leads : []).filter((l) => l && l.statut === 'gagne')
  let vipCount = 0
  let regulierCount = 0
  let nouveauCount = 0
  let nearVipCount = 0
  let totalPerksCount = 0

  for (const c of wonCustomers) {
    const loyalty = computeCustomerLoyalty(c, orders, nowMs)
    if (loyalty.tier === 'vip') vipCount++
    else if (loyalty.tier === 'regulier') regulierCount++
    else nouveauCount++
    if (loyalty.nearVip) nearVipCount++
    totalPerksCount += loyalty.perksCount
  }

  return {
    totalCustomers: wonCustomers.length,
    vipCount,
    regulierCount,
    nouveauCount,
    nearVipCount,
    totalPerksCount,
  }
}

// --- Module 4: Cost Price, Margin Guardrail & Physical vs Reserved Stock ---
export function computeProductMargin(product = {}) {
  const price = Math.max(0, Number(product?.price) || 0)
  const rawCost = product?.cost_price
  if (rawCost === undefined || rawCost === null || rawCost === '') {
    return {
      hasCost: false,
      costPrice: null,
      marginCfa: null,
      marginPct: null,
    }
  }
  const costPrice = Math.max(0, Number(rawCost) || 0)
  const marginCfa = price - costPrice
  const marginPct = price > 0 ? Math.round((marginCfa / price) * 100) : 0
  return {
    hasCost: true,
    costPrice,
    marginCfa,
    marginPct,
  }
}

export function evaluateOrderDiscountGuardrail(items = [], products = [], { canSeeExactMargins = false } = {}) {
  const productsById = new Map((Array.isArray(products) ? products : []).map((p) => [Number(p.id), p]))
  let catalogTotal = 0
  let finalTotal = 0
  let totalCost = 0
  let hasCostData = false

  for (const item of Array.isArray(items) ? items : []) {
    const qty = Math.max(1, Number(item.qty) || 1)
    const catalogProduct = item.product_id != null ? productsById.get(Number(item.product_id)) : null
    const catalogUnitPrice = catalogProduct ? Math.max(0, Number(catalogProduct.price) || 0) : Math.max(0, Number(item.unit_price) || 0)
    const unitPrice = item.unit_price !== undefined ? Math.max(0, Number(item.unit_price) || 0) : catalogUnitPrice

    catalogTotal += qty * catalogUnitPrice
    finalTotal += qty * unitPrice

    if (catalogProduct && catalogProduct.cost_price !== undefined && catalogProduct.cost_price !== null) {
      hasCostData = true
      totalCost += qty * Math.max(0, Number(catalogProduct.cost_price) || 0)
    } else if (item.cost_price !== undefined && item.cost_price !== null) {
      hasCostData = true
      totalCost += qty * Math.max(0, Number(item.cost_price) || 0)
    }
  }

  const discountCfa = Math.max(0, catalogTotal - finalTotal)
  const discountPct = catalogTotal > 0 ? Math.round((discountCfa / catalogTotal) * 100) : 0
  const remainingMarginCfa = hasCostData ? finalTotal - totalCost : null
  const remainingMarginPct = hasCostData && finalTotal > 0
    ? Math.round((remainingMarginCfa / finalTotal) * 100)
    : hasCostData && finalTotal === 0 && totalCost > 0
      ? -100
      : null

  const belowCost = Boolean(hasCostData && remainingMarginCfa < 0)
  const lowMargin = Boolean(hasCostData && !belowCost && remainingMarginPct !== null && remainingMarginPct < 15)
  const level = belowCost ? 'loss' : lowMargin ? 'low' : 'ok'

  let message = ''
  if (belowCost) {
    message = canSeeExactMargins
      ? `Seuil de rentabilité dépassé : marge négative (${formatCfa(remainingMarginCfa)}, soit ${remainingMarginPct}%).`
      : 'Remise trop élevée : le prix passe sous le seuil de rentabilité.'
  } else if (lowMargin) {
    message = canSeeExactMargins
      ? `Marge réduite après remise : +${formatCfa(remainingMarginCfa)} (${remainingMarginPct}%).`
      : 'Marge faible après remise : vérifiez le prix accordé.'
  } else if (discountCfa > 0) {
    message = canSeeExactMargins && remainingMarginCfa !== null
      ? `Remise VIP validée (-${formatCfa(discountCfa)}) · Marge restante : +${formatCfa(remainingMarginCfa)} (${remainingMarginPct}%).`
      : `Remise VIP appliquée (-${formatCfa(discountCfa)}).`
  }

  return {
    catalogTotal,
    finalTotal,
    discountCfa,
    discountPct,
    hasCostData,
    level,
    belowCost,
    lowMargin,
    message,
    ...(canSeeExactMargins ? { totalCost, remainingMarginCfa, remainingMarginPct } : {}),
  }
}

export function computeProductStockBreakdown(products = [], orders = [], leads = []) {
  const breakdownByProductId = {}
  const activeReservationsByOrderLeadId = new Set()

  const activeReserveStatuses = new Set(['en_preparation', 'retouche'])
  const activeOrderItems = []

  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || !activeReserveStatuses.has(order.status)) continue
    if (order.lead_id != null) {
      activeReservationsByOrderLeadId.add(Number(order.lead_id))
    }
    for (const item of Array.isArray(order.items) ? order.items : []) {
      activeOrderItems.push(item)
    }
  }

  for (const product of Array.isArray(products) ? products : []) {
    if (!product || product.id == null) continue
    const pid = Number(product.id)
    const physicalStock = Math.max(0, Number(product.stock) || 0)

    let reservedByOrders = 0
    for (const item of activeOrderItems) {
      if (item.product_id != null && Number(item.product_id) === pid) {
        reservedByOrders += Math.max(1, Number(item.qty) || 1)
      }
    }

    let reservedByLeads = 0
    for (const lead of Array.isArray(leads) ? leads : []) {
      if (!lead || (lead.statut !== 'commande_a_confirmer' && lead.statut !== 'commande_en_attente')) {
        continue
      }
      if (lead.id != null && activeReservationsByOrderLeadId.has(Number(lead.id))) {
        continue
      }
      const match = matchProductForLead(lead, [product])
      if (match.matchedProduct && Number(match.matchedProduct.id) === pid) {
        reservedByLeads += 1
      }
    }

    const reservedStock = reservedByOrders + reservedByLeads
    const availableStock = Math.max(0, physicalStock - reservedStock)

    breakdownByProductId[pid] = {
      productId: pid,
      physicalStock,
      reservedByOrders,
      reservedByLeads,
      reservedStock,
      availableStock,
    }
  }

  return breakdownByProductId
}

export function parseProductVariantSizes(variantsText = '') {
  const raw = String(variantsText || '').split('·')[0] || String(variantsText || '')
  const sizes = []
  const seen = new Set()

  const addSize = (token) => {
    const clean = String(token || '').trim().toUpperCase()
    if (!clean || seen.has(clean)) return
    seen.add(clean)
    sizes.push(clean)
  }

  for (const part of raw.split(/[,/;]+/).map((s) => s.trim()).filter(Boolean)) {
    const rangeMatch = part.match(/^(\d{2})\s*[–-]\s*(\d{2})$/)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      if (start > 0 && end >= start && end - start <= 12) {
        for (let n = start; n <= end; n++) addSize(String(n))
        continue
      }
    }
    addSize(part)
  }

  return sizes.length > 0 ? sizes : ['STANDARD']
}

export function normalizeProductSizeStocks(sizeStocks = {}, variantsText = '', fallbackTotal = 0) {
  const sizes = parseProductVariantSizes(variantsText)
  const raw = sizeStocks && typeof sizeStocks === 'object' ? sizeStocks : null
  const hasExplicitSizes = Boolean(
    raw && sizes.some((sz) => raw[sz] !== undefined && raw[sz] !== null && raw[sz] !== '')
  )

  if (hasExplicitSizes) {
    const out = {}
    for (const sz of sizes) {
      out[sz] = Math.max(0, Number(raw[sz]) || 0)
    }
    return out
  }

  const physical = Math.max(0, Number(fallbackTotal) || 0)
  const basePerSize = Math.floor(physical / sizes.length)
  const remainder = physical % sizes.length
  const out = {}
  sizes.forEach((sz, idx) => {
    out[sz] = basePerSize + (idx < remainder ? 1 : 0)
  })
  return out
}

export function computeProductSizeStockDetails(product = {}) {
  const sizes = parseProductVariantSizes(product?.variants)
  const raw = product?.size_stocks && typeof product.size_stocks === 'object' ? product.size_stocks : null
  const hasExplicitSizes = Boolean(
    raw && sizes.some((sz) => raw[sz] !== undefined && raw[sz] !== null && raw[sz] !== '')
  )

  if (hasExplicitSizes) {
    return sizes.map((sizeName) => {
      const qty = Math.max(0, Number(raw[sizeName]) || 0)
      return {
        size: sizeName,
        stock: qty,
        available: qty,
      }
    })
  }

  const physical = Math.max(0, Number(product?.stock) || 0)
  const basePerSize = Math.floor(physical / sizes.length)
  const remainder = physical % sizes.length

  return sizes.map((sizeName, idx) => {
    const qty = basePerSize + (idx < remainder ? 1 : 0)
    return {
      size: sizeName,
      stock: qty,
      available: qty,
    }
  })
}

// --- Module 5: Liste d'Attente Réassort (Back-in-Stock Alerts) ---
export function buildRestockAlertMessage(entry = {}, product = {}) {
  const clientName = String(entry?.customer_name || '').trim()
  const greeting = clientName ? `Bonjour ${clientName},` : 'Bonjour,'
  const productName = String(product?.name || entry?.product_name || 'notre pièce').trim()
  const desiredSize = String(entry?.desired_size || '').trim().toUpperCase()
  const desiredColor = String(entry?.desired_color || '').trim()
  const priceText = Number(product?.price) > 0 ? ` (${formatCfa(product.price)})` : ''
  const sizePart = desiredSize && desiredSize !== 'STANDARD' ? ` en taille ${desiredSize}` : ''
  const colorPart = desiredColor ? ` (${desiredColor})` : ''

  return `${greeting} bonne nouvelle de chez MARYLINE à Ouagadougou ! L’article ${productName}${priceText}${sizePart}${colorPart} que vous attendiez vient d’être réapprovisionné en boutique. Souhaitez-vous que nous vous le mettions de côté dès aujourd’hui ?`
}

export function evaluateRestockWaitlist(waitlist = [], products = [], orders = [], leads = []) {
  const productList = Array.isArray(products) ? products : []
  const productsById = new Map(productList.map((p) => [Number(p.id), p]))
  const stockBreakdown = computeProductStockBreakdown(productList, orders, leads)

  const enriched = []
  const byProductId = {}
  let totalWaiting = 0
  let readyToNotifyCount = 0
  let notifiedCount = 0
  let convertedCount = 0

  for (const rawEntry of Array.isArray(waitlist) ? waitlist : []) {
    if (!rawEntry) continue
    const pid = rawEntry.product_id != null ? Number(rawEntry.product_id) : null
    const product = pid != null ? productsById.get(pid) || null : null
    const desiredSize = String(rawEntry.desired_size || '').trim().toUpperCase()
    const status = ['waiting', 'notified', 'converted'].includes(rawEntry.status)
      ? rawEntry.status
      : 'waiting'

    let overallAvailable = 0
    let physicalStock = 0
    let sizeAvailable = null
    let isBackInStock = false

    if (product && product.active !== false) {
      const sb = stockBreakdown[Number(product.id)]
      physicalStock = sb ? sb.physicalStock : Math.max(0, Number(product.stock) || 0)
      overallAvailable = sb ? sb.availableStock : physicalStock
      const sizeDetails = computeProductSizeStockDetails(product)
      const matchedSize = desiredSize
        ? sizeDetails.find((s) => s.size === desiredSize)
        : null

      if (matchedSize) {
        sizeAvailable = matchedSize.stock
        isBackInStock = matchedSize.stock > 0 && overallAvailable > 0
      } else {
        isBackInStock = overallAvailable > 0
      }
    }

    const isReadyToNotify = status === 'waiting' && isBackInStock

    if (status === 'waiting') totalWaiting += 1
    if (isReadyToNotify) readyToNotifyCount += 1
    if (status === 'notified') notifiedCount += 1
    if (status === 'converted') convertedCount += 1

    const item = {
      ...rawEntry,
      status,
      desired_size: desiredSize,
      product: product || null,
      product_name: product?.name || rawEntry.product_name || 'Article boutique',
      overallAvailable,
      physicalStock,
      sizeAvailable,
      isBackInStock,
      isReadyToNotify,
      suggestedMessage: buildRestockAlertMessage(rawEntry, product || { name: rawEntry.product_name }),
    }

    enriched.push(item)

    if (pid != null) {
      if (!byProductId[pid]) {
        byProductId[pid] = {
          productId: pid,
          allEntries: [],
          waitingEntries: [],
          readyEntries: [],
          waitingCount: 0,
          readyCount: 0,
        }
      }
      byProductId[pid].allEntries.push(item)
      if (status === 'waiting') {
        byProductId[pid].waitingEntries.push(item)
        byProductId[pid].waitingCount += 1
      }
      if (isReadyToNotify) {
        byProductId[pid].readyEntries.push(item)
        byProductId[pid].readyCount += 1
      }
    }
  }

  enriched.sort((a, b) => {
    const rank = (x) => (x.isReadyToNotify ? 0 : x.status === 'waiting' ? 1 : x.status === 'notified' ? 2 : 3)
    const rDiff = rank(a) - rank(b)
    if (rDiff !== 0) return rDiff
    return String(b.created_at || '').localeCompare(String(a.created_at || ''))
  })

  return {
    items: enriched,
    readyItems: enriched.filter((i) => i.isReadyToNotify),
    byProductId,
    summary: {
      total: enriched.length,
      totalWaiting,
      readyToNotifyCount,
      notifiedCount,
      convertedCount,
    },
  }
}

// --- Module: Clôture de Caisse du Soir & Rapprochement ---
export const CFA_DENOMINATIONS = [
  { id: 'b_10000', value: 10000, label: '10 000 CFA', type: 'billet' },
  { id: 'b_5000', value: 5000, label: '5 000 CFA', type: 'billet' },
  { id: 'b_2000', value: 2000, label: '2 000 CFA', type: 'billet' },
  { id: 'b_1000', value: 1000, label: '1 000 CFA', type: 'billet' },
  { id: 'b_500', value: 500, label: '500 CFA (Billet)', type: 'billet' },
  { id: 'c_500', value: 500, label: '500 CFA (Pièce)', type: 'piece' },
  { id: 'c_250', value: 250, label: '250 CFA', type: 'piece' },
  { id: 'c_200', value: 200, label: '200 CFA', type: 'piece' },
  { id: 'c_100', value: 100, label: '100 CFA', type: 'piece' },
  { id: 'c_50', value: 50, label: '50 CFA', type: 'piece' },
  { id: 'c_25', value: 25, label: '25 CFA', type: 'piece' },
]

export function computeDenominationsTotal(counts = {}) {
  let total = 0
  let totalBillets = 0
  let totalPieces = 0
  for (const item of CFA_DENOMINATIONS) {
    const qty = Math.max(0, Number(counts?.[item.id]) || 0)
    const subtotal = qty * item.value
    total += subtotal
    if (item.type === 'billet') totalBillets += subtotal
    else totalPieces += subtotal
  }
  return { total, totalBillets, totalPieces }
}

export function computeCashClosingReconciliation({
  denominations = {},
  startingFloat = 0,
  waveTotal = 0,
  orangeMoneyTotal = 0,
  cardTotal = 0,
  cashExpenses = 0,
  crmExpectedTotal = 0,
} = {}) {
  const { total: countedCash, totalBillets, totalPieces } = computeDenominationsTotal(denominations)
  const float = Math.max(0, Number(startingFloat) || 0)
  const wave = Math.max(0, Number(waveTotal) || 0)
  const om = Math.max(0, Number(orangeMoneyTotal) || 0)
  const card = Math.max(0, Number(cardTotal) || 0)
  const expenses = Math.max(0, Number(cashExpenses) || 0)

  // Espèces nettes encaissées au titre des ventes = Espèces physiques - Fond de caisse initial + Dépenses payées de la caisse
  const netCashSales = countedCash - float + expenses
  const totalCollected = netCashSales + wave + om + card
  const expected = Math.max(0, Number(crmExpectedTotal) || 0)
  const discrepancy = totalCollected - expected

  let status = 'perfect'
  if (discrepancy > 0) status = 'surplus'
  else if (discrepancy < 0) status = 'deficit'

  return {
    countedCash,
    totalBillets,
    totalPieces,
    startingFloat: float,
    netCashSales,
    wave,
    orangeMoney: om,
    card,
    cashExpenses: expenses,
    totalCollected,
    expectedTotal: expected,
    discrepancy,
    status,
  }
}

export function filterOrdersForClosingDate(orders = [], targetDateIso = new Date().toISOString().slice(0, 10)) {
  const cleanTarget = String(targetDateIso || '').slice(0, 10)
  return (Array.isArray(orders) ? orders : []).filter((order) => {
    if (!order || order.status === 'annulee') return false
    const collectedDay = order.collected_at ? String(order.collected_at).slice(0, 10) : ''
    if (collectedDay) {
      return collectedDay === cleanTarget
    }
    const orderDay = String(order.date || order.createdAt || order.created_at || '').slice(0, 10)
    if (orderDay !== cleanTarget) return false
    const payStatus = getOrderPaymentStatus(order)
    return payStatus === 'paid' || order.status === 'livree'
  })
}

export function computeExpectedPaymentBreakdown(orders = []) {
  const totals = { especes: 0, wave: 0, orange_money: 0, carte: 0, total: 0 }
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || order.status === 'annulee') continue
    const paid = getOrderCollectedAmount(order)
    const method = normalizePaymentMethod(order.payment_method)
    if (totals[method] !== undefined) {
      totals[method] += paid
    } else {
      totals.especes += paid
    }
    totals.total += paid
  }
  return totals
}

export function buildCashClosingWhatsAppReport({
  reconciliation,
  agentName = 'Commercial Showroom',
  boutiqueName = 'MARYLINE',
  dateFormatted = new Date().toLocaleDateString('fr-FR'),
  notes = '',
}) {
  const r = reconciliation || {}
  const statusLine =
    r.discrepancy === 0
      ? '🟢 CAISSE PARFAITE (Écart 0 CFA)'
      : r.discrepancy > 0
        ? `🔵 EXCÉDENT DE CAISSE : +${formatCfa(r.discrepancy)}`
        : `🔴 MANQUANT EN CAISSE : ${formatCfa(r.discrepancy)}`

  return `CLÔTURE DE CAISSE DU SOIR · ${boutiqueName.toUpperCase()}
📅 Date : ${dateFormatted}
👤 Responsable : ${agentName}

📊 CHIFFRE D'AFFAIRES CRM :
• CA attendu : ${formatCfa(r.expectedTotal || 0)}

💰 ENCAISSEMENTS DU JOUR :
• Espèces physiques en caisse : ${formatCfa(r.countedCash || 0)}
• Fond de caisse déduit : -${formatCfa(r.startingFloat || 0)}
• Sorties / Dépenses caisse : +${formatCfa(r.cashExpenses || 0)}
➔ Espèces nettes encaissées : ${formatCfa(r.netCashSales || 0)}
• Wave : ${formatCfa(r.wave || 0)}
• Orange Money : ${formatCfa(r.orangeMoney || 0)}
• Carte / Virement : ${formatCfa(r.card || 0)}
──────────────────
TOTAL ENCAISSÉ : ${formatCfa(r.totalCollected || 0)}

⚖️ RAPPROCHEMENT :
${statusLine}
${notes ? `\n📝 Note du vendeur : ${notes}` : ''}

Rapport certifié et validé par ${agentName}.`
}

// --- Module 4 (Feature #4): Tournée Coursiers & Paiement à la livraison (Ouagadougou + DHL) ---
export const PAYMENT_METHODS = [
  { value: 'especes', label: 'Espèces', shortLabel: 'Espèces' },
  { value: 'wave', label: 'Wave', shortLabel: 'Wave' },
  { value: 'orange_money', label: 'Orange Money', shortLabel: 'OM' },
  { value: 'carte', label: 'Carte / Virement', shortLabel: 'Carte' },
]

export const PAYMENT_STATUSES = [
  { value: 'cod', label: 'À encaisser à la livraison', shortLabel: 'À encaisser' },
  { value: 'partial', label: 'Acompte versé', shortLabel: 'Acompte' },
  { value: 'paid', label: 'Payée & encaissée', shortLabel: 'Encaissé' },
]

export const OUAGA_DELIVERY_ZONES = [
  'Showroom Ouaga 2000',
  'Ouaga 2000',
  'Zone du Bois',
  'Patte d’Oie',
  'Gounghin',
  'Tampouy',
  'Karpala',
  'Centre-ville / Paspanga',
  'Abidjan Express',
  'DHL Express Paris',
]

export const COURIER_PRESETS = [
  'Moussa (Coursier)',
  'Boubacar (Coursier)',
  'Retrait Showroom',
  'DHL Express',
]

export function normalizePaymentMethod(method) {
  const clean = String(method || '').trim().toLowerCase()
  if (clean === 'wave') return 'wave'
  if (clean === 'orange_money' || clean === 'om' || clean === 'orange money') return 'orange_money'
  if (clean === 'carte' || clean === 'virement' || clean === 'tpe') return 'carte'
  return 'especes'
}

export function getPaymentMethodMeta(method) {
  const normalized = normalizePaymentMethod(method)
  return PAYMENT_METHODS.find((m) => m.value === normalized) || PAYMENT_METHODS[0]
}

export function getOrderPaymentStatus(order) {
  if (!order) return 'cod'
  if (order.status === 'livree') return 'paid'
  const raw = String(order.payment_status || '').trim().toLowerCase()
  if (raw === 'paid' || raw === 'partial' || raw === 'cod') return raw
  const delivery = String(order.delivery_method || '').toLowerCase()
  if (delivery.includes('dhl')) return 'paid'
  return 'cod'
}

export function getPaymentStatusMeta(paymentStatus) {
  return PAYMENT_STATUSES.find((s) => s.value === paymentStatus) || PAYMENT_STATUSES[0]
}

export function getOrderCollectedAmount(order) {
  if (!order || order.status === 'annulee') return 0
  const total = Math.max(0, Number(order.total) || 0)
  const payStatus = getOrderPaymentStatus(order)
  if (payStatus === 'paid') return total
  const explicitPaid = Number(order.amount_paid)
  if (!Number.isNaN(explicitPaid) && explicitPaid > 0) {
    return Math.min(total, Math.max(0, explicitPaid))
  }
  return 0
}

export function computeOrderRemainingToCollect(order) {
  if (!order || order.status === 'annulee' || order.status === 'livree') return 0
  const total = Math.max(0, Number(order.total) || 0)
  const paid = getOrderCollectedAmount(order)
  return Math.max(0, total - paid)
}

export function inferOrderDeliveryZone(order) {
  if (!order) return 'Ouaga 2000'
  if (order.delivery_zone) return String(order.delivery_zone).trim()
  const method = String(order.delivery_method || '').trim()
  const lower = method.toLowerCase()
  if (lower.includes('dhl') || lower.includes('paris')) return 'DHL Express Paris'
  if (lower.includes('abidjan') || lower.includes('cocody')) return 'Abidjan Express'
  if (lower.includes('showroom') || lower.includes('comptoir')) return 'Showroom Ouaga 2000'
  if (lower.includes('zone du bois')) return 'Zone du Bois'
  if (lower.includes('patte')) return 'Patte d’Oie'
  if (lower.includes('gounghin')) return 'Gounghin'
  if (lower.includes('tampouy')) return 'Tampouy'
  if (lower.includes('karpala')) return 'Karpala'
  if (lower.includes('ouaga 2000')) return 'Ouaga 2000'
  return method || 'Ouaga 2000'
}

export function inferOrderCourier(order) {
  if (!order) return 'Moussa (Coursier)'
  if (order.courier_name) return String(order.courier_name).trim()
  const method = String(order.delivery_method || '').toLowerCase()
  if (method.includes('dhl')) return 'DHL Express'
  if (method.includes('showroom') || method.includes('comptoir')) return 'Retrait Showroom'
  return 'Moussa (Coursier)'
}

export function isDhlOrExportOrder(order) {
  if (!order) return false
  const haystack = `${order.delivery_method || ''} ${order.delivery_zone || ''} ${order.courier_name || ''}`.toLowerCase()
  return haystack.includes('dhl') || haystack.includes('paris') || haystack.includes('abidjan') || haystack.includes('export')
}

export function computeCourierDispatchSummary(orders = [], todayIso = new Date().toISOString().slice(0, 10)) {
  const cleanToday = String(todayIso || '').slice(0, 10)
  let pendingDeliveriesCount = 0
  let inTransitCount = 0
  let codOrdersCount = 0
  let codToCollectCfa = 0
  let alreadyPaidInTransitCfa = 0
  let deliveredTodayCount = 0
  let collectedTodayCfa = 0
  let dhlCount = 0
  const collectedTodayByMethod = { especes: 0, wave: 0, orange_money: 0, carte: 0 }

  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || order.status === 'annulee') continue
    const remaining = computeOrderRemainingToCollect(order)
    const paid = getOrderCollectedAmount(order)
    const method = normalizePaymentMethod(order.payment_method)

    if (order.status !== 'livree') {
      pendingDeliveriesCount += 1
      if (order.status === 'expediee') inTransitCount += 1
      if (remaining > 0) {
        codOrdersCount += 1
        codToCollectCfa += remaining
      }
      if (paid > 0) {
        alreadyPaidInTransitCfa += paid
      }
      if (isDhlOrExportOrder(order)) {
        dhlCount += 1
      }
    } else {
      const collectedDay = String(order.collected_at || order.delivered_at || order.created_at || '').slice(0, 10)
      if (collectedDay === cleanToday) {
        deliveredTodayCount += 1
        collectedTodayCfa += paid
        collectedTodayByMethod[method] = (collectedTodayByMethod[method] || 0) + paid
      }
    }
  }

  return {
    pendingDeliveriesCount,
    inTransitCount,
    codOrdersCount,
    codToCollectCfa,
    alreadyPaidInTransitCfa,
    deliveredTodayCount,
    collectedTodayCfa,
    collectedTodayByMethod,
    dhlCount,
  }
}

export function filterCourierTourOrders(
  orders = [],
  { filter = 'pending', zone = 'all', search = '', todayIso = new Date().toISOString().slice(0, 10) } = {}
) {
  const q = search.trim().toLocaleLowerCase('fr')
  const cleanToday = String(todayIso || '').slice(0, 10)

  const filtered = (Array.isArray(orders) ? orders : []).filter((order) => {
    if (!order || order.status === 'annulee') return false

    if (filter === 'pending' && order.status === 'livree') return false
    if (filter === 'cod' && (order.status === 'livree' || computeOrderRemainingToCollect(order) <= 0)) return false
    if (filter === 'dhl' && (order.status === 'livree' || !isDhlOrExportOrder(order))) return false
    if (filter === 'delivered' && order.status !== 'livree') return false

    const resolvedZone = inferOrderDeliveryZone(order)
    if (zone !== 'all' && resolvedZone !== zone) return false

    if (q) {
      const resolvedCourier = inferOrderCourier(order)
      const itemsText = (order.items || []).map((i) => i.product_name).join(' ')
      const matched = [
        order.order_number,
        order.customer_name,
        order.customer_phone,
        order.delivery_method,
        resolvedZone,
        resolvedCourier,
        order.tracking_ref,
        itemsText,
      ].some((v) => v && String(v).toLocaleLowerCase('fr').includes(q))
      if (!matched) return false
    }
    return true
  })

  return filtered.sort((a, b) => {
    if (filter === 'delivered') {
      const da = String(a.collected_at || a.delivered_at || a.created_at || '')
      const db = String(b.collected_at || b.delivered_at || b.created_at || '')
      return db.localeCompare(da)
    }
    const priorityScore = (o) => {
      const isToday = String(o.expected_date || '').slice(0, 10) === cleanToday
      if (o.status === 'expediee') return 0
      if (isToday) return 1
      if (o.status === 'en_preparation') return 2
      return 3
    }
    const diff = priorityScore(a) - priorityScore(b)
    if (diff !== 0) return diff
    return String(a.expected_date || '').localeCompare(String(b.expected_date || ''))
  })
}

export function buildCourierWhatsAppDispatch(
  tourOrders = [],
  courierLabel = 'Tournée Ouagadougou',
  dateFormatted = new Date().toLocaleDateString('fr-FR')
) {
  const activeOrders = (Array.isArray(tourOrders) ? tourOrders : []).filter(
    (o) => o && o.status !== 'annulee' && o.status !== 'livree'
  )
  const totalCod = activeOrders.reduce((sum, o) => sum + computeOrderRemainingToCollect(o), 0)
  const lines = activeOrders.map((o, idx) => {
    const zone = inferOrderDeliveryZone(o)
    const remaining = computeOrderRemainingToCollect(o)
    const items = (o.items || []).map((i) => `${i.qty}× ${i.product_name}`).join(', ')
    const payLine =
      remaining > 0
        ? `💵 À ENCAISSER : ${formatCfa(remaining)}`
        : `✅ DÉJÀ PAYÉ (${getPaymentMethodMeta(o.payment_method).label})`
    return `${idx + 1}. ${o.order_number} · ${o.customer_name} (${o.customer_phone || 'Tél NC'})\n   📍 ${zone}${o.tracking_ref ? ` · Réf ${o.tracking_ref}` : ''}\n   🛍️ ${items}\n   ${payLine}`
  })

  return `FEUILLE DE TOURNÉE · MARYLINE OUAGADOUGOU\n📅 ${dateFormatted} · 🛵 ${courierLabel}\n📦 ${activeOrders.length} colis à livrer · 💵 Total COD à encaisser : ${formatCfa(totalCod)}\n\n${
    lines.length > 0 ? lines.join('\n\n') : 'Aucun colis en attente sur cette tournée.'
  }`
}

export function buildClientCourierNotification(order) {
  if (!order) return ''
  const firstName = String(order.customer_name || 'Cliente').trim().split(/\s+/)[0]
  const zone = inferOrderDeliveryZone(order)
  const courier = inferOrderCourier(order)
  const remaining = computeOrderRemainingToCollect(order)
  const trackingPart = order.tracking_ref ? ` (Suivi : ${order.tracking_ref})` : ''
  const payPart =
    remaining > 0
      ? `Le montant à régler à la livraison est de ${formatCfa(remaining)} (Espèces, Wave ou Orange Money).`
      : `Votre commande est déjà réglée.`

  return `Bonjour ${firstName} ✨ Votre commande MARYLINE ${order.order_number} est prête pour la livraison vers ${zone} via ${courier}${trackingPart}. ${payPart} Merci pour votre confiance !`
}

export function computeRecordDayAnalysis(orders = [], leads = [], targetDateIso = null) {
  const allOrders = Array.isArray(orders) ? orders.filter(o => o && o.status !== 'annulee') : []
  if (allOrders.length === 0) {
    return {
      recordDate: targetDateIso || new Date().toISOString().slice(0, 10),
      totalRevenue: 0,
      orderCount: 0,
      averageBasket: 0,
      topProducts: [],
      topSources: [],
      topZones: [],
      topPaymentMethods: [],
      replicationPlaybook: ['Aucune commande enregistrée pour l’instant.'],
      replicationWhatsAppTemplate: 'Bonjour ! Retrouvez nos nouveautés disponibles en livraison express à Ouagadougou.',
    }
  }

  const dateMap = new Map()
  for (const o of allOrders) {
    const rawDate = String(o.collected_at || o.delivered_at || o.created_at || o.date || '').slice(0, 10)
    const d = rawDate || new Date().toISOString().slice(0, 10)
    if (!dateMap.has(d)) {
      dateMap.set(d, { date: d, revenue: 0, orders: [] })
    }
    const entry = dateMap.get(d)
    const amount = Number(o.total) || computeOrderTotal(o.items) || 0
    entry.revenue += amount
    entry.orders.push(o)
  }

  let bestEntry = null
  if (targetDateIso && dateMap.has(targetDateIso)) {
    bestEntry = dateMap.get(targetDateIso)
  } else {
    let maxRev = -1
    for (const entry of dateMap.values()) {
      if (entry.revenue > maxRev) {
        maxRev = entry.revenue
        bestEntry = entry
      }
    }
  }

  if (!bestEntry) {
    bestEntry = { date: new Date().toISOString().slice(0, 10), revenue: 0, orders: [] }
  }

  const dayOrders = bestEntry.orders
  const totalRevenue = bestEntry.revenue
  const orderCount = dayOrders.length
  const averageBasket = orderCount > 0 ? Math.round(totalRevenue / orderCount) : 0

  const productCountMap = new Map()
  const sourceCountMap = new Map()
  const zoneCountMap = new Map()
  const paymentMethodMap = new Map()

  for (const o of dayOrders) {
    const src = o.channel || 'whatsapp'
    sourceCountMap.set(src, (sourceCountMap.get(src) || 0) + 1)

    const zone = inferOrderDeliveryZone(o)
    zoneCountMap.set(zone, (zoneCountMap.get(zone) || 0) + 1)

    const pm = normalizePaymentMethod(o.payment_method || 'especes')
    paymentMethodMap.set(pm, (paymentMethodMap.get(pm) || 0) + 1)

    for (const item of (o.items || [])) {
      const name = item.product_name || 'Article'
      productCountMap.set(name, (productCountMap.get(name) || 0) + (Number(item.qty) || 1))
    }
  }

  const topProducts = [...productCountMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, qty]) => ({ name, qty }))

  const topSources = [...sourceCountMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([source, count]) => ({ source, count }))

  const topZones = [...zoneCountMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([zone, count]) => ({ zone, count }))

  const topPaymentMethods = [...paymentMethodMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([method, count]) => ({ method, count, meta: getPaymentMethodMeta(method) }))

  const topProductNames = topProducts.map(p => p.name).join(', ') || 'nos pièces phares'
  const topZoneName = topZones[0]?.zone || 'Ouaga 2000'
  const primarySource = topSources[0]?.source || 'WhatsApp'

  const replicationPlaybook = [
    `1. Canal déclencheur n°1 : ${primarySource.toUpperCase()} (publier vos statuts et Reels aux heures de pointe constatées).`,
    `2. Pièces locomotive du succès : ${topProductNames} (prévoir du stock ou lancer une mise en avant prioritaire).`,
    `3. Zone géographique la plus active : ${topZoneName} (organiser les tournées de livraison en premier sur ce secteur).`,
    `4. Relance ciblée : relancer immédiatement les prospects en discussion avec le profil d'achat correspondant.`,
  ]

  const replicationWhatsAppTemplate = `Bonjour ! Suite à notre forte demande récente sur ${topProductNames}, nous relançons une sélection exclusive disponible dès aujourd’hui en livraison rapide vers ${topZoneName} et à l’atelier. Commandez directement en répondant à ce message !`

  return {
    recordDate: bestEntry.date,
    totalRevenue,
    orderCount,
    averageBasket,
    topProducts,
    topSources,
    topZones,
    topPaymentMethods,
    replicationPlaybook,
    replicationWhatsAppTemplate,
  }
}



