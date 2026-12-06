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


