import test from 'node:test'
import assert from 'node:assert/strict'
import { getNextSidebarCollapsed, parseSidebarCollapsed } from './sidebar-context.js'
import {
  filterLeads,
  computeTabCounts,
  computeTableTotals,
  computeFunnelData,
  computeSourceBreakdown,
  groupTasksByUrgency,
  groupCrmTasksByUrgency,
  filterInboxItems,
  filterMessageThreads,
  filterEmails,
  filterMeetingsByView,
  filterNotes,
  filterProducts,
  filterOrders,
  computeOrderTotal,
  computeCatalogSummary,
  getNextOrderStatus,
  getOrderStepProgress,
  sortOrders,
  filterLeadsByPeriod,
  computeDashboardKpis,
  computeTeamPerformance,
  normalizeWhatsappPhone,
  buildWhatsappFollowUpMessage,
  buildWhatsappFollowUpUrl,
  TEAM_GENERAL_CHANNEL_ID,
  getDirectChannelId,
  isDirectChannelForMember,
  getDirectChannelPartnerId,
  buildTeamNotificationTargetIds,
  filterTeamMessagesByChannel,
  computeTeamUnreadState,
  computeRecordDayAnalysis,
} from './crm-metrics.js'

const NOW = Date.parse('2026-11-27T12:00:00Z')

const sampleLeads = [
  {
    id: 1,
    nom: 'Aminata Diallo',
    telephone: '+221 77 000 00 01',
    source: 'whatsapp',
    statut: 'discussion',
    montant_potentiel: 45000,
    probabilite: 40,
    dernier_contact: '2026-11-26T12:00:00Z',
    prochaine_relance: '2026-11-28T12:00:00Z',
    responsable: 'Fatou',
    produit: 'Robe en lin',
  },
  {
    id: 2,
    nom: 'Yasmin Ba',
    telephone: '+221 77 000 00 08',
    source: 'facebook_ads',
    statut: 'commande_en_attente',
    montant_potentiel: 54000,
    probabilite: 80,
    dernier_contact: '2026-11-10T12:00:00Z',
    prochaine_relance: '2026-11-20T12:00:00Z',
    responsable: 'Aïcha',
    produit: 'Sac et portefeuille',
  },
  {
    id: 3,
    nom: 'Binta Fall',
    telephone: '+221 77 000 00 06',
    source: 'boutique',
    statut: 'gagne',
    montant_potentiel: 35000,
    probabilite: 100,
    dernier_contact: '2026-11-22T12:00:00Z',
    responsable: 'Moussa',
    produit: 'Chemise',
  },
  {
    id: 4,
    nom: 'Eva Traoré',
    telephone: '+225 07 00 00 00 07',
    source: 'instagram_reels',
    statut: 'perdu',
    montant_potentiel: 22000,
    probabilite: 0,
    dernier_contact: '2026-11-11T12:00:00Z',
    responsable: 'Fatou',
    produit: 'Sandales',
  },
]

test('computeTabCounts calculates open, won, lost, and overdue follow-ups', () => {
  const counts = computeTabCounts(sampleLeads, NOW)
  assert.equal(counts.ouverts, 2)
  assert.equal(counts.gagne, 1)
  assert.equal(counts.perdu, 1)
  assert.equal(counts.relances, 1)
  assert.equal(counts.tous, 4)
})

test('filterLeads filters by tab, source, and search term', () => {
  assert.equal(filterLeads(sampleLeads, { tab: 'ouverts' }, NOW).length, 2)
  assert.equal(filterLeads(sampleLeads, { tab: 'relances' }, NOW)[0].id, 2)
  assert.equal(filterLeads(sampleLeads, { tab: 'tous', sourceFilter: 'whatsapp' }, NOW).length, 1)
  assert.equal(filterLeads(sampleLeads, { tab: 'tous', search: 'robe' }, NOW)[0].id, 1)
})

test('computeTableTotals calculates montant, weighted value, and average probability', () => {
  const open = filterLeads(sampleLeads, { tab: 'ouverts' }, NOW)
  const totals = computeTableTotals(open)
  assert.equal(totals.count, 2)
  assert.equal(totals.montantTotal, 99000)
  assert.equal(totals.pondereTotal, 45000 * 0.4 + 54000 * 0.8)
  assert.equal(totals.avgProbability, 60)
})

test('computeFunnelData and computeSourceBreakdown return ordered stage and channel stats', () => {
  const funnel = computeFunnelData(sampleLeads)
  assert.equal(funnel[0].value, 'nouveau')
  assert.equal(funnel[0].cumulativeCount, 3) // excludes 'perdu'
  assert.equal(funnel[funnel.length - 1].value, 'gagne')
  assert.equal(funnel[funnel.length - 1].count, 1)

  const sources = computeSourceBreakdown(sampleLeads)
  assert.equal(sources[0].value, 'facebook_ads')
  assert.equal(sources[0].amount, 54000)
})

test('groupTasksByUrgency splits overdue, today, and done tasks', () => {
  const grouped = groupTasksByUrgency(sampleLeads, NOW)
  assert.equal(grouped.overdue.length, 1)
  assert.equal(grouped.overdue[0].id, 2)
  assert.equal(grouped.today.length, 1)
  assert.equal(grouped.today[0].id, 1)
  assert.equal(grouped.done.length, 2)
})

test('groupTasksByUrgency keeps same-day earlier timestamps in today instead of overdue', () => {
  const sameDayLead = [
    {
      id: 99,
      nom: 'Mariam Sarr',
      statut: 'a_contacter',
      dernier_contact: '2026-11-27T10:00:00Z',
      prochaine_relance: '2026-11-27T11:50:00Z',
    },
  ]
  const grouped = groupTasksByUrgency(sameDayLead, NOW)
  assert.equal(grouped.overdue.length, 0)
  assert.equal(grouped.today.length, 1)
  assert.equal(grouped.today[0].id, 99)
})

test('groupCrmTasksByUrgency separates overdue, due-today, future, and completed tasks', () => {
  const now = new Date(2026, 11, 6, 12).getTime()
  const grouped = groupCrmTasksByUrgency([
    { id: 1, status: 'pending', due_at: new Date(2026, 11, 6, 11).toISOString() },
    { id: 2, status: 'pending', due_at: new Date(2026, 11, 6, 14).toISOString() },
    { id: 3, status: 'pending', due_at: new Date(2026, 11, 7, 9).toISOString() },
    { id: 4, status: 'done', due_at: new Date(2026, 11, 5, 9).toISOString() },
  ], now)

  assert.deepEqual(grouped.overdue.map((task) => task.id), [1])
  assert.deepEqual(grouped.today.map((task) => task.id), [2])
  assert.deepEqual(grouped.upcoming.map((task) => task.id), [3])
})

test('workspace filter helpers filter inbox, messages, emails, meetings, and notes', () => {
  const inbox = [
    { id: 1, type: 'message', unread: true, archived: false, title: 'WhatsApp', body: 'Robe', lead_name: 'Aminata' },
    { id: 2, type: 'alert', unread: false, archived: true, title: 'Relance', body: 'Clara', lead_name: 'Clara' },
  ]
  assert.equal(filterInboxItems(inbox, { tab: 'unread' }).length, 1)
  assert.equal(filterInboxItems(inbox, { tab: 'archived' }).length, 1)

  const threads = [
    { id: 1, channel: 'whatsapp', unread_count: 2, contact_name: 'Aminata', context: 'Robe', messages: [{ text: 'dispo' }] },
    { id: 2, channel: 'instagram_reels', unread_count: 0, contact_name: 'Inès', context: 'Sac', messages: [{ text: 'prix' }] },
  ]
  assert.equal(filterMessageThreads(threads, { tab: 'unread' }).length, 1)
  assert.equal(filterMessageThreads(threads, { channel: 'instagram_reels' }).length, 1)

  const emails = [
    { id: 1, folder: 'inbox', starred: true, subject: 'Taille', from_name: 'Mariam', preview: 'ok' },
    { id: 2, folder: 'sent', starred: false, subject: 'Devis', from_name: 'MARYLINE', preview: 'cfa' },
  ]
  assert.equal(filterEmails(emails, { folder: 'starred' }).length, 1)
  assert.equal(filterEmails(emails, { folder: 'sent' }).length, 1)

  const meetings = [
    { id: 1, date: '2026-11-27', title: 'Essayage' },
    { id: 2, date: '2026-12-20', title: 'VIP' },
  ]
  assert.equal(filterMeetingsByView(meetings, { view: 'today', todayIso: '2026-11-27' }).length, 1)
  assert.equal(filterMeetingsByView(meetings, { view: 'month', todayIso: '2026-11-27' }).length, 2)

  const notes = [
    { id: 1, title: 'VIP', category: 'Collection', author: 'MARYLINE', pinned: true, content: 'Lin' },
    { id: 2, title: 'RDV', category: 'Rendez-vous', author: 'Fatou', pinned: false, content: 'Essayage' },
  ]
  assert.equal(filterNotes(notes, { tab: 'pinned' }).length, 1)
  assert.equal(filterNotes(notes, { tab: 'meetings' }).length, 1)
})

test('catalog product and boutique order helpers filter menswear categories and aggregate CFA totals', async () => {
  const { PRODUCT_CATEGORIES } = await import('./crm-metrics.js')
  assert.deepEqual(PRODUCT_CATEGORIES, [
    'Chemises',
    'T-shirts',
    'Polos',
    'Pantalons & Jeans',
    'Ensembles lin',
    'Chaussures',
    'Accessoires',
  ])

  const products = [
    { id: 1, name: 'Chemise en lin col Mao', sku: 'ML-CHM-01', category: 'Chemises', price: 38000, stock: 5, variants: 'M · écru' },
    { id: 2, name: 'Mocassins cuir cognac', sku: 'ML-CHA-06', category: 'Chaussures', price: 65000, stock: 2, variants: '42 · cognac' },
  ]
  assert.equal(filterProducts(products, { category: 'Chemises' }).length, 1)
  assert.equal(filterProducts(products, { stockFilter: 'low' }).length, 1)
  assert.equal(filterProducts(products, { search: 'ML-CHA-06' })[0].id, 2)

  const orders = [
    { id: 1, order_number: 'CMD-001', customer_name: 'Aminata', status: 'en_preparation', total: 38000, items: [{ product_name: 'Chemise en lin col Mao', qty: 1, unit_price: 38000 }] },
    { id: 2, order_number: 'CMD-002', customer_name: 'Khady', status: 'livree', total: 115000, items: [{ product_name: 'Ensemble lin', qty: 1, unit_price: 115000 }] },
  ]
  assert.equal(filterOrders(orders, { status: 'en_preparation' }).length, 1)
  assert.equal(filterOrders(orders, { search: 'Khady' })[0].id, 2)
  assert.equal(computeOrderTotal([{ qty: 2, unit_price: 38000 }, { qty: 1, unit_price: 22000 }]), 98000)

  const summary = computeCatalogSummary(products, orders)
  assert.equal(summary.totalProducts, 2)
  assert.equal(summary.totalUnits, 7)
  assert.equal(summary.lowStockCount, 1)
  assert.equal(summary.inventoryValue, 5 * 38000 + 2 * 65000)
  assert.equal(summary.activeOrders, 1)
  assert.equal(summary.deliveredRevenue, 115000)
})

test('dynamic order status progression and sorting helpers follow boutique workflow', () => {
  assert.equal(getNextOrderStatus('en_preparation'), 'retouche')
  assert.equal(getNextOrderStatus('retouche'), 'expediee')
  assert.equal(getNextOrderStatus('expediee'), 'livree')
  assert.equal(getNextOrderStatus('livree'), null)
  assert.equal(getNextOrderStatus('annulee'), null)

  assert.deepEqual(getOrderStepProgress('en_preparation'), { stepIndex: 1, totalSteps: 4, percent: 25, isCancelled: false })
  assert.deepEqual(getOrderStepProgress('expediee'), { stepIndex: 3, totalSteps: 4, percent: 75, isCancelled: false })
  assert.deepEqual(getOrderStepProgress('annulee'), { stepIndex: 0, totalSteps: 4, percent: 0, isCancelled: true })

  const sample = [
    { id: 1, order_number: 'CMD-2', customer_name: 'Zara', total: 25000, expected_date: '2026-11-30' },
    { id: 2, order_number: 'CMD-1', customer_name: 'Aminata', total: 90000, expected_date: '2026-11-28' },
  ]
  assert.equal(sortOrders(sample, 'total', 'desc')[0].id, 2)
  assert.equal(sortOrders(sample, 'customer_name', 'asc')[0].id, 2)
})

test('sidebar collapse helpers parse stored state and toggle between expanded and collapsed', () => {
  assert.equal(parseSidebarCollapsed('true'), true)
  assert.equal(parseSidebarCollapsed('false'), false)
  assert.equal(parseSidebarCollapsed(null), false)
  assert.equal(getNextSidebarCollapsed(false), true)
  assert.equal(getNextSidebarCollapsed(true), false)
})

test('team directory models Maryline owner space and 3 commercial agents', async () => {
  const {
    TEAM_MEMBERS,
    getTeamMemberById,
    getTeamMembersBySpace,
    computeTeamWorkload,
    generateDeterministicBriefing,
  } = await import('./team-directory.js')

  assert.equal(TEAM_MEMBERS.length, 4)
  assert.equal(getTeamMembersBySpace('proprietaire').length, 1)
  assert.equal(getTeamMembersBySpace('commercial').length, 3)

  const maryline = getTeamMemberById('maryline')
  assert.equal(maryline.name, 'Maryline Diop')
  assert.equal(maryline.space, 'proprietaire')

  const fatou = getTeamMemberById('Fatou')
  assert.equal(fatou.role, 'Commerciale Senior Showroom')

  const aicha = getTeamMemberById('aicha')
  assert.ok(aicha.phone.includes('+225'))

  const moussa = getTeamMemberById('moussa')
  assert.ok(moussa.specialties.some((s) => s.includes('stocks')))

  const workloads = computeTeamWorkload(TEAM_MEMBERS, sampleLeads)
  assert.equal(workloads.length, 4)
  const fatouWork = workloads.find((w) => w.id === 'fatou')
  assert.equal(fatouWork.leadsCount, 2) // Aminata Diallo, Eva Traoré

  const briefingMaryline = generateDeterministicBriefing({ memberId: 'maryline', leads: sampleLeads, stats: { pipeline: 99000 } })
  assert.ok(briefingMaryline.includes('Maryline Diop'))
  assert.ok(briefingMaryline.includes('Espace Propriétaire'))

  const briefingRelances = generateDeterministicBriefing({ query: 'relances urgentes', leads: sampleLeads, stats: { alerte: 1 } })
  assert.ok(briefingRelances.includes('Yasmin Ba'))
})

test('ai-context enforces strict agent privacy isolation and builds personal mentor prompt', async () => {
  const {
    buildCrmSnapshot,
    buildGeminiSystemInstruction,
    sanitizeChatHistory,
  } = await import('./ai-context.js')
  const { TEAM_MEMBERS } = await import('./team-directory.js')

  const agentSnapshot = buildCrmSnapshot({
    workers: TEAM_MEMBERS,
    leads: sampleLeads,
    stats: { pipeline: 99000, chiffre_affaires: 35000, alerte: 1, taux_conversion: 50 },
    crmTasks: [
      { title: 'Rappeler Aminata', status: 'pending', due_at: '2026-11-28T10:00:00Z', assigned_to: 'Fatou', lead_id: 1 },
      { title: 'Confirmer Yasmin', status: 'pending', due_at: '2026-11-28T11:00:00Z', assigned_to: 'Aïcha', lead_id: 2 },
    ],
    messageThreads: [
      {
        lead_id: 1,
        contact_name: 'Aminata Diallo',
        channel: 'whatsapp',
        context: 'Robe en lin',
        messages: [{ sender: 'client', text: 'Je préfère la couleur écrue.' }],
      },
      {
        lead_id: 2,
        contact_name: 'Yasmin Ba',
        channel: 'whatsapp',
        context: 'Sac',
        messages: [{ sender: 'client', text: 'Je veux confirmer ma commande.' }],
      },
    ],
    orders: [
      { order_number: 'CMD-2026-101', customer_name: 'Aminata Diallo', status: 'en_preparation', total: 45000, expected_date: '2026-11-29', delivery_method: 'Showroom' },
    ],
    meetings: [
      { title: 'Essayage lin', lead_name: 'Aminata Diallo', owner: 'Fatou', date: '2026-11-27', start_time: '16:00', end_time: '16:45', location: 'Showroom', status: 'confirmé' },
    ],
    products: [{
      name: 'Chemise lin',
      sku: 'ML-CHM-01',
      category: 'Chemises',
      stock: 2,
      price: 38000,
      variants: 'S, M · Écru',
      description: 'Chemise légère en lin.',
      active: true,
    }],
    activeSpaceId: 'fatou',
    nowMs: NOW,
  })

  assert.equal(agentSnapshot.activeMember.id, 'fatou')
  assert.equal(agentSnapshot.isOwner, false)
  assert.equal(agentSnapshot.teamSummary.length, 1)
  assert.equal(agentSnapshot.teamSummary[0].id, 'fatou')
  assert.equal(agentSnapshot.urgentFollowups.length, 0) // Yasmin Ba belongs to Aïcha, hidden from Fatou
  assert.equal(agentSnapshot.lowStockProducts.length, 1)
  assert.equal(agentSnapshot.scheduledTasks.length, 1)
  assert.equal(agentSnapshot.scheduledTasks[0].title, 'Rappeler Aminata')
  assert.equal(agentSnapshot.scopedConversations.length, 1)
  assert.equal(agentSnapshot.catalogProducts[0].price, 38000)

  const agentPrompt = buildGeminiSystemInstruction(agentSnapshot)
  assert.ok(agentPrompt.includes('Fatou Sow'))
  assert.ok(agentPrompt.includes('mentor personnel'))
  assert.ok(agentPrompt.includes('Aminata Diallo'))
  assert.ok(agentPrompt.includes('Rappeler Aminata'))
  assert.ok(agentPrompt.includes('Je préfère la couleur écrue.'))
  assert.ok(agentPrompt.includes('38 000') || agentPrompt.includes('38 000'))
  assert.equal(agentPrompt.includes('Yasmin Ba'), false)
  assert.equal(agentPrompt.includes('Je veux confirmer ma commande.'), false)
  assert.equal(agentPrompt.includes('Moussa Ndiaye'), false)
  assert.equal(agentPrompt.includes('Aïcha Traoré'), false)

  const ownerSnapshot = buildCrmSnapshot({
    workers: TEAM_MEMBERS,
    leads: sampleLeads,
    stats: { pipeline: 99000, chiffre_affaires: 35000, alerte: 1, taux_conversion: 50 },
    orders: [
      { order_number: 'CMD-2026-101', customer_name: 'Aminata Diallo', status: 'en_preparation', total: 45000, expected_date: '2026-11-29', delivery_method: 'Showroom' },
    ],
    activeSpaceId: 'maryline',
    nowMs: NOW,
  })
  assert.equal(ownerSnapshot.isOwner, true)
  assert.equal(ownerSnapshot.teamSummary.length, 4)
  const ownerPrompt = buildGeminiSystemInstruction(ownerSnapshot)
  assert.ok(ownerPrompt.includes('Yasmin Ba'))
  assert.ok(ownerPrompt.includes('CMD-2026-101'))

  const sanitized = sanitizeChatHistory([
    { role: 'user', text: '  Bonjour  ' },
    { role: 'assistant', text: '' },
    { role: 'assistant', text: 'Voici le briefing' },
  ])
  assert.deepEqual(sanitized, [
    { role: 'user', parts: [{ text: 'Bonjour' }] },
    { role: 'model', parts: [{ text: 'Voici le briefing' }] },
  ])
  assert.equal(sanitizeChatHistory(Array.from({ length: 40 }, (_, index) => ({
    role: 'user',
    text: `Message ${index}`,
  }))).length, 30)
})

test('filterLeadsByPeriod and computeDashboardKpis dynamically filter KPIs for month, quarter, and year', async () => {
  const { TEAM_MEMBERS } = await import('./team-directory.js')
  const periodLeads = [
    ...sampleLeads,
    {
      id: 5,
      nom: 'Awa Gueye',
      statut: 'gagne',
      montant_potentiel: 80000,
      date_creation: '2026-10-05T12:00:00Z',
      date_cloture: '2026-10-10T12:00:00Z',
      dernier_contact: '2026-10-10T12:00:00Z',
      responsable: 'Fatou',
    },
    {
      id: 6,
      nom: 'Sira Ndiaye',
      statut: 'commande_en_attente',
      montant_potentiel: 120000,
      date_creation: '2026-10-12T12:00:00Z',
      dernier_contact: '2026-11-26T12:00:00Z',
      responsable: 'MARYLINE',
    },
    {
      id: 7,
      nom: 'Salimata Cissé',
      statut: 'gagne',
      montant_potentiel: 140000,
      date_creation: '2026-06-15T12:00:00Z',
      date_cloture: '2026-06-20T12:00:00Z',
      dernier_contact: '2026-06-20T12:00:00Z',
      responsable: 'MARYLINE',
    },
  ]

  assert.equal(filterLeadsByPeriod(periodLeads, 'month', NOW).length, 4)
  assert.equal(filterLeadsByPeriod(periodLeads, 'quarter', NOW).length, 6)
  assert.equal(filterLeadsByPeriod(periodLeads, 'year', NOW).length, 7)

  const monthKpis = computeDashboardKpis(periodLeads, TEAM_MEMBERS, 'month', NOW)
  assert.equal(monthKpis.totalProjects, 4)
  assert.equal(monthKpis.wonRevenue, 35000)
  assert.equal(monthKpis.activeTasksCount, 3)
  assert.equal(monthKpis.activeWorkersCount, 3)

  const quarterKpis = computeDashboardKpis(periodLeads, TEAM_MEMBERS, 'quarter', NOW)
  assert.equal(quarterKpis.totalProjects, 6)
  assert.equal(quarterKpis.wonRevenue, 115000)
  assert.equal(quarterKpis.activeTasksCount, 5)
  assert.equal(quarterKpis.activeWorkersCount, 4)

  const yearKpis = computeDashboardKpis(periodLeads, TEAM_MEMBERS, 'year', NOW)
  assert.equal(yearKpis.totalProjects, 7)
  assert.equal(yearKpis.wonRevenue, 255000)
  assert.equal(yearKpis.wonCount, 3)
  assert.equal(yearKpis.conversionPct, 75)
})

test('computeTeamPerformance aggregates CA, conversion rate, pipeline, and pending follow-ups per member', async () => {
  const { TEAM_MEMBERS } = await import('./team-directory.js')
  const perfLeads = [
    ...sampleLeads,
    {
      id: 10,
      nom: 'Awa Gueye',
      statut: 'gagne',
      montant_potentiel: 80000,
      date_creation: '2026-10-05T12:00:00Z',
      date_cloture: '2026-10-10T12:00:00Z',
      dernier_contact: '2026-10-10T12:00:00Z',
      responsable: 'Fatou',
    },
  ]

  const monthPerf = computeTeamPerformance(perfLeads, TEAM_MEMBERS, 'month', NOW)
  const moussaMonth = monthPerf.find((m) => m.id === 'moussa')
  const aichaMonth = monthPerf.find((m) => m.id === 'aicha')
  const fatouMonth = monthPerf.find((m) => m.id === 'fatou')

  assert.equal(moussaMonth.wonRevenue, 35000)
  assert.equal(moussaMonth.conversionRate, 100)
  assert.equal(aichaMonth.pendingFollowups, 1) // Yasmin Ba overdue
  assert.equal(aichaMonth.pipelineValue, 54000)
  assert.equal(fatouMonth.wonRevenue, 0)

  const quarterPerf = computeTeamPerformance(perfLeads, TEAM_MEMBERS, 'quarter', NOW)
  const fatouQuarter = quarterPerf.find((m) => m.id === 'fatou')
  assert.equal(fatouQuarter.wonRevenue, 80000)
  assert.equal(fatouQuarter.conversionRate, 50) // 1 gagne, 1 perdu
})

test('WhatsApp follow-up helpers normalize phone numbers and pre-fill personalized CFA messages', () => {
  assert.equal(normalizeWhatsappPhone('+221 77 000 00 01'), '221770000001')
  assert.equal(normalizeWhatsappPhone('123'), '')

  const lead = {
    nom: 'Aminata Diallo',
    telephone: '+221 77 000 00 01',
    produit: 'Robe en lin',
    variante: 'M · bleu',
    montant_potentiel: 45000,
    statut: 'commande_a_confirmer',
  }
  const msg = buildWhatsappFollowUpMessage(lead)
  assert.ok(msg.includes('Aminata Diallo'))
  assert.ok(msg.includes('Robe en lin'))
  assert.ok(msg.includes('CFA'))

  const url = buildWhatsappFollowUpUrl(lead, msg)
  assert.ok(url.startsWith('https://wa.me/221770000001?text='))
  assert.ok(url.includes(encodeURIComponent('Aminata Diallo')))
})

test('team chat helpers enforce symmetric DM channels, participant isolation, and unread notification targeting', async () => {
  const { TEAM_MEMBERS } = await import('./team-directory.js')

  const dmMaryFatou = getDirectChannelId('maryline', 'fatou')
  const dmFatouMary = getDirectChannelId('Fatou', 'MARYLINE')
  assert.equal(dmMaryFatou, 'dm:fatou::maryline')
  assert.equal(dmFatouMary, dmMaryFatou)
  assert.equal(isDirectChannelForMember(dmMaryFatou, 'fatou'), true)
  assert.equal(isDirectChannelForMember(dmMaryFatou, 'aicha'), false)
  assert.equal(getDirectChannelPartnerId(dmMaryFatou, 'maryline'), 'fatou')

  const generalTargets = buildTeamNotificationTargetIds({
    channelId: TEAM_GENERAL_CHANNEL_ID,
    senderId: 'maryline',
    members: TEAM_MEMBERS,
  })
  assert.deepEqual(generalTargets, ['fatou', 'aicha', 'moussa'])

  const directTargets = buildTeamNotificationTargetIds({
    channelId: dmMaryFatou,
    senderId: 'maryline',
    recipientId: 'fatou',
    members: TEAM_MEMBERS,
  })
  assert.deepEqual(directTargets, ['fatou'])

  const messages = [
    { id: 1, channelId: TEAM_GENERAL_CHANNEL_ID, senderId: 'fatou', text: 'Bonjour tous', createdAt: '2026-11-28T08:00:00Z' },
    { id: 2, channelId: dmMaryFatou, senderId: 'maryline', text: 'Message privé Fatou', createdAt: '2026-11-28T08:05:00Z' },
  ]
  assert.equal(filterTeamMessagesByChannel(messages, TEAM_GENERAL_CHANNEL_ID, 'aicha').length, 1)
  assert.equal(filterTeamMessagesByChannel(messages, dmMaryFatou, 'fatou').length, 1)
  assert.equal(filterTeamMessagesByChannel(messages, dmMaryFatou, 'aicha').length, 0)

  const notifications = [
    { id: 1, channelId: TEAM_GENERAL_CHANNEL_ID, recipientId: 'fatou', read: false, createdAt: '2026-11-28T08:00:00Z' },
    { id: 2, channelId: dmMaryFatou, recipientId: 'fatou', read: false, createdAt: '2026-11-28T08:05:00Z' },
    { id: 3, channelId: dmMaryFatou, recipientId: 'fatou', read: true, createdAt: '2026-11-28T07:00:00Z' },
  ]
  const fatouUnread = computeTeamUnreadState(notifications, 'fatou')
  assert.equal(fatouUnread.totalUnread, 2)
  assert.equal(fatouUnread.byChannel[TEAM_GENERAL_CHANNEL_ID], 1)
  assert.equal(fatouUnread.byChannel[dmMaryFatou], 1)
})

test('audio utils format seconds correctly', async () => {
  const { encodePcmWav, formatAudioSeconds } = await import('./audio-utils.js')

  assert.equal(formatAudioSeconds(0), '0:00')
  assert.equal(formatAudioSeconds(9), '0:09')
  assert.equal(formatAudioSeconds(65), '1:05')
  assert.equal(formatAudioSeconds(125), '2:05')

  const wav = encodePcmWav([new Float32Array([0, 0.5]), new Float32Array([-0.5, 1])], 16000)
  const bytes = await wav.arrayBuffer()
  const view = new DataView(bytes)
  assert.equal(wav.type, 'audio/wav')
  assert.equal(bytes.byteLength, 52)
  assert.equal(view.getUint32(24, true), 16000)
  assert.equal(view.getUint32(40, true), 8)
  assert.equal(view.getInt16(46, true), 16384)
})

test('product photo and color helpers normalize slides, sync variants, and advance carousel cleanly', async () => {
  const {
    guessColorHex,
    normalizeProductPhotos,
    syncColorsToVariants,
    getNextCarouselIndex,
  } = await import('./product-photos.js')

  assert.equal(guessColorHex('Bleu glacier'), '#93C5FD')
  assert.equal(guessColorHex('Vert sauge intense'), '#84A98C')
  assert.equal(guessColorHex('Inconnu', '#ABCDEF'), '#ABCDEF')

  const fromVariants = normalizeProductPhotos([], 'S, M, L · Bleu glacier, Écru')
  assert.equal(fromVariants.length, 2)
  assert.equal(fromVariants[0].colorName, 'Bleu glacier')
  assert.equal(fromVariants[0].colorHex, '#93C5FD')
  assert.equal(fromVariants[1].colorName, 'Écru')

  const customPhotos = [
    { id: 'p1', url: '/assets/products/a.jpg', colorName: 'Noir profond', colorHex: '#18181B' },
    { id: 'p2', url: '/assets/products/b.jpg', colorName: 'Émeraude', colorHex: '#059669' },
    { id: 'p3', url: '/assets/products/c.jpg', colorName: 'noir profond', colorHex: '#18181B' },
  ]
  const normalized = normalizeProductPhotos(customPhotos, 'S, M')
  assert.equal(normalized.length, 3)

  const synced = syncColorsToVariants('XS, S, M · Rouge', customPhotos)
  assert.equal(synced, 'XS, S, M · Noir profond, Émeraude')

  assert.equal(getNextCarouselIndex(0, 3, 'next'), 1)
  assert.equal(getNextCarouselIndex(2, 3, 'next'), 0)
  assert.equal(getNextCarouselIndex(0, 3, 'prev'), 2)
  assert.equal(getNextCarouselIndex(0, 1, 'next'), 0)
  assert.equal(getNextCarouselIndex(0, 0, 'next'), 0)
})

test('auth-session and server-auth validate PINs, strip secrets, and verify signed session tokens', async () => {
  const {
    isValidPin,
    normalizePin,
    isOwnerMember,
    sanitizeWorkerPublic,
    getMentorThreadStorageKey,
  } = await import('./auth-session.js')
  const {
    signSessionToken,
    verifySessionToken,
    parseCookieHeader,
  } = await import('./server-auth.js')

  assert.equal(normalizePin(' 33 33 '), '3333')
  assert.equal(isValidPin('3333'), true)
  assert.equal(isValidPin('123456'), true)
  assert.equal(isValidPin('123'), false)
  assert.equal(isValidPin('abcd'), false)

  assert.equal(isOwnerMember({ id: 'maryline', space: 'proprietaire' }), true)
  assert.equal(isOwnerMember({ id: 'moussa', space: 'commercial' }), false)

  const sanitized = sanitizeWorkerPublic({ id: 'moussa', name: 'Moussa Ndiaye', pin: '3333', specialties: ['Stocks'] })
  assert.equal('pin' in sanitized, false)
  assert.equal(sanitized.hasPin, true)
  assert.equal(getMentorThreadStorageKey('Moussa'), 'maryline_mentor_thread_v2_moussa')

  const token = signSessionToken('moussa', NOW)
  assert.equal(verifySessionToken(token, NOW + 60_000), 'moussa')
  assert.equal(verifySessionToken(`${token}tampered`, NOW + 60_000), null)
  assert.equal(verifySessionToken(token, NOW + 8 * 86400 * 1000), null)

  const parsedCookies = parseCookieHeader('foo=bar; maryline_member_session=' + encodeURIComponent(token))
  assert.equal(parsedCookies.maryline_member_session, token)
})

test('mentor-engine answers discipline, motivation, psychology, and open questions directly for the active user', async () => {
  const { classifyMentorIntent, generatePersonalMentorReply } = await import('./mentor-engine.js')
  const moussa = { id: 'moussa', firstName: 'Moussa', shortName: 'Moussa', name: 'Moussa Ndiaye', space: 'commercial' }

  assert.equal(classifyMentorIntent('Je procrastine et je manque de discipline'), 'discipline')
  assert.equal(classifyMentorIntent('Je suis stressé et fatigué psychologiquement'), 'psychology')
  assert.equal(classifyMentorIntent('Comment retrouver ma motivation ?'), 'motivation')
  assert.equal(classifyMentorIntent('Comment prendre une bonne décision de vie ?'), 'open_mentor')

  const disciplineReply = generatePersonalMentorReply({
    member: moussa,
    query: 'Je procrastine et je manque de discipline ces jours-ci',
    leads: sampleLeads,
  })
  assert.ok(disciplineReply.includes('Moussa'))
  assert.ok(disciplineReply.includes('règle des 5 minutes'))
  assert.equal(disciplineReply.includes('Yasmin Ba'), false)

  const psychReply = generatePersonalMentorReply({
    member: moussa,
    query: 'Je me sens submergé et stressé mentalement',
    leads: sampleLeads,
  })
  assert.ok(psychReply.includes('Respiration 4-4-6'))

  const customBrandReply = generatePersonalMentorReply({
    member: { id: 'mariam', firstName: 'Mariam', shortName: 'Mariam', name: 'Mariam Diallo', space: 'proprietaire' },
    query: 'Donne-moi un briefing rapide du jour',
    leads: [],
    boutiqueName: 'Maison Awa',
  })
  assert.ok(customBrandReply.includes('Maison Awa'))
  assert.equal(customBrandReply.includes('MARYLINE'), false)

  const greeting = generatePersonalMentorReply({
    member: moussa,
    query: 'salut',
  })
  assert.match(greeting, /^Salut Moussa !/)
  assert.equal(greeting.includes('petite action'), false)

  const productReply = generatePersonalMentorReply({
    member: moussa,
    query: 'Combien coûte la chemise en lin ?',
    products: [{ name: 'Chemise en lin', price: 38000, stock: 4, variants: 'S, M, L · Écru', active: true }],
  })
  assert.ok(productReply.includes('38 000') || productReply.includes('38 000'))
  assert.ok(productReply.includes('Écru'))
})

test('4-digit PIN validation, first-name normalization, and per-agent feature permissions work reliably', async () => {
  const {
    normalizeFirstNameKey,
    isValidPin,
    normalizeMemberPermissions,
    memberHasPermission,
    getNavKeyForPath,
    getFirstAllowedRoute,
  } = await import('./auth-session.js')
  const { buildCrmSnapshot, buildGeminiSystemInstruction } = await import('./ai-context.js')

  assert.equal(normalizeFirstNameKey('  Aïcha  '), 'aicha')
  assert.equal(normalizeFirstNameKey('Moussa'), 'moussa')

  assert.equal(isValidPin('4821', { exactFour: true }), true)
  assert.equal(isValidPin('12345', { exactFour: true }), false)
  assert.equal(isValidPin('123', { exactFour: true }), false)

  const owner = { id: 'mariam', space: 'proprietaire', permissions: [] }
  assert.equal(memberHasPermission(owner, 'settings'), true)
  assert.equal(memberHasPermission(owner, 'dashboard'), true)

  const agent = {
    id: 'koffi',
    space: 'commercial',
    permissions: normalizeMemberPermissions(['leads', 'products', 'settings'], 'commercial'),
  }
  assert.deepEqual(agent.permissions, ['leads', 'products'])
  assert.equal(memberHasPermission(agent, 'leads'), true)
  assert.equal(memberHasPermission(agent, 'products'), true)
  assert.equal(memberHasPermission(agent, 'dashboard'), false)
  assert.equal(memberHasPermission(agent, 'settings'), false)
  assert.equal(memberHasPermission(agent, 'support'), true)

  assert.equal(getNavKeyForPath('/dashboard'), 'dashboard')
  assert.equal(getNavKeyForPath('/leads?tab=ouverts'), 'leads')
  assert.equal(getFirstAllowedRoute(agent), '/leads')

  const snap = buildCrmSnapshot({
    workers: [{ id: 'mariam', firstName: 'Mariam', shortName: 'Mariam', name: 'Mariam Diallo', role: 'Propriétaire', space: 'proprietaire', spaceLabel: 'Espace Propriétaire' }],
    leads: [],
    stats: {},
    activeSpaceId: 'mariam',
    boutiqueName: 'Maison Awa',
  })
  assert.equal(snap.boutiqueName, 'Maison Awa')
  const sysPrompt = buildGeminiSystemInstruction(snap)
  assert.ok(sysPrompt.includes('Maison Awa'))
  assert.equal(sysPrompt.includes('MARYLINE'), false)
})

test('computeMonthlyCrmMetrics, computeLeadSourceDistribution, and computeSalesVolumeSummary compute real CRM Recharts series', async () => {
  const {
    computeMonthlyCrmMetrics,
    computeLeadSourceDistribution,
    computeSalesVolumeSummary,
  } = await import('./crm-metrics.js')

  const monthlyLeads = [
    {
      id: 1,
      source: 'whatsapp',
      statut: 'gagne',
      montant_potentiel: 75000,
      date_creation: '2026-11-02T10:00:00Z',
      date_cloture: '2026-11-10T10:00:00Z',
    },
    {
      id: 2,
      source: 'whatsapp',
      statut: 'perdu',
      montant_potentiel: 30000,
      date_creation: '2026-11-05T10:00:00Z',
      date_cloture: '2026-11-12T10:00:00Z',
    },
    {
      id: 3,
      source: 'boutique',
      statut: 'discussion',
      montant_potentiel: 60000,
      date_creation: '2026-11-18T10:00:00Z',
    },
    {
      id: 4,
      source: 'instagram_reels',
      statut: 'gagne',
      montant_potentiel: 95000,
      date_creation: '2026-10-03T10:00:00Z',
      date_cloture: '2026-10-09T10:00:00Z',
    },
  ]

  const monthlyOrders = [
    // Duplicate order linked to won lead #1 should NOT be double-counted
    { id: 101, lead_id: 1, status: 'livree', total: 75000, created_at: '2026-11-10T12:00:00Z' },
    // Open lead #3 order counts cleanly toward sales volume
    { id: 102, lead_id: 3, status: 'en_preparation', total: 60000, created_at: '2026-11-19T12:00:00Z' },
    // Cancelled order must be ignored
    { id: 103, lead_id: null, status: 'annulee', total: 50000, created_at: '2026-11-20T12:00:00Z' },
  ]

  const series = computeMonthlyCrmMetrics(monthlyLeads, monthlyOrders, { monthsCount: 6, nowMs: NOW })
  assert.equal(series.length, 6)
  assert.equal(series[4].monthKey, '2026-10')
  assert.equal(series[4].wonCount, 1)
  assert.equal(series[4].conversionRate, 100)
  assert.equal(series[4].salesVolume, 95000)

  assert.equal(series[5].monthKey, '2026-11')
  assert.equal(series[5].createdCount, 3)
  assert.equal(series[5].wonCount, 1)
  assert.equal(series[5].lostCount, 1)
  assert.equal(series[5].conversionRate, 50)
  assert.equal(series[5].salesVolume, 135000) // 75000 won lead + 60000 active order
  assert.equal(series[5].pipelineVolume, 60000)

  const dist = computeLeadSourceDistribution(monthlyLeads, 'all', NOW)
  assert.equal(dist.totalLeads, 4)
  assert.equal(dist.totalAmount, 260000)
  assert.equal(dist.items[0].value, 'whatsapp')
  assert.equal(dist.items[0].count, 2)
  assert.equal(dist.items[0].sharePct, 50)

  const summary = computeSalesVolumeSummary(series, monthlyLeads, monthlyOrders)
  assert.equal(summary.windowSalesVolume, 230000)
  assert.equal(summary.windowWonCount, 2)
  assert.equal(summary.windowClosedCount, 3)
  assert.equal(summary.avgConversionRate, 67)
  assert.equal(summary.bestMonth.monthKey, '2026-11')
  assert.equal(summary.allTimeSalesVolume, 230000)
})

test('hasExceededDragThreshold, groupOrdersByStatus, and applyOptimisticOrderStatus drive tactile Kanban lanes', async () => {
  const {
    ORDER_KANBAN_LANES,
    hasExceededDragThreshold,
    groupOrdersByStatus,
    applyOptimisticOrderStatus,
  } = await import('./crm-metrics.js')

  assert.deepEqual(
    ORDER_KANBAN_LANES.map((l) => l.value),
    ['en_preparation', 'retouche', 'expediee', 'livree']
  )

  assert.equal(hasExceededDragThreshold(3, 4), false) // hypot = 5 < 6
  assert.equal(hasExceededDragThreshold(4, 5), true) // hypot > 6
  assert.equal(hasExceededDragThreshold(6, 0), true)

  const sampleOrders = [
    { id: 1, order_number: 'CMD-1', status: 'en_preparation', total: 45000 },
    { id: 2, order_number: 'CMD-2', status: 'retouche', total: 72000 },
    { id: 3, order_number: 'CMD-3', status: 'annulee', total: 20000 },
  ]
  const lanes = groupOrdersByStatus(sampleOrders)
  assert.equal(lanes[0].orders.length, 1)
  assert.equal(lanes[0].totalCfa, 45000)
  assert.equal(lanes[1].orders.length, 1)
  assert.equal(lanes[2].orders.length, 0)

  const updated = applyOptimisticOrderStatus(sampleOrders, 1, 'expediee')
  assert.equal(updated.find((o) => o.id === 1).status, 'expediee')
  assert.equal(updated.find((o) => o.id === 2).status, 'retouche')
})

test('classifyGhostCustomers splits ghost clients into 2 groups with stock matching and tailored relance messages', async () => {
  const {
    classifyGhostCustomers,
    matchProductForLead,
    buildGhostFollowUpMessage,
  } = await import('./crm-metrics.js')

  const ghostProducts = [
    { id: 1, name: 'Chemise en lin col Mao', category: 'Chemises', stock: 9, active: true },
    { id: 2, name: 'Mocassins cuir grainé cognac', category: 'Chaussures', stock: 2, active: true },
    { id: 3, name: 'Ensemble deux pièces lin homme', category: 'Ensembles lin', stock: 0, active: true },
  ]

  const ghostLeads = [
    // Groupe 1: Prospect disparu (>= 7j sans réponse)
    {
      id: 11,
      nom: 'Clara Martin',
      telephone: '+33600000005',
      statut: 'commande_en_attente',
      produit: 'Mocassins cuir',
      variante: '42 · cognac',
      montant_potentiel: 65000,
      dernier_contact: '2026-11-18T10:00:00Z', // 10 days before NOW (2026-11-28)
      date_creation: '2026-11-15T10:00:00Z',
    },
    // Prospect actif (2 jours -> pas fantôme en standard)
    {
      id: 12,
      nom: 'Aminata Diallo',
      telephone: '+221770000001',
      statut: 'discussion',
      produit: 'Chemise en lin',
      montant_potentiel: 38000,
      dernier_contact: '2026-11-26T10:00:00Z',
      date_creation: '2026-11-25T10:00:00Z',
    },
    // Perdu -> exclu des fantômes
    {
      id: 13,
      nom: 'Eva Traoré',
      statut: 'perdu',
      produit: 'Sandales',
      montant_potentiel: 22000,
      dernier_contact: '2026-11-01T10:00:00Z',
    },
    // Groupe 2: Ancien client dormant (>= 30j sans achat ni contact)
    {
      id: 14,
      nom: 'Awa Gueye',
      telephone: '+221770000012',
      statut: 'gagne',
      produit: 'Chemise en lin',
      variante: 'M · écru',
      montant_potentiel: 78000,
      dernier_contact: '2026-10-05T10:00:00Z', // 54 days before NOW
      date_cloture: '2026-10-05T10:00:00Z',
    },
    // Client gagné récent (15 jours -> pas dormant en standard 30j, mais dormant en Court 14j)
    {
      id: 15,
      nom: 'Khady Ndiaye',
      telephone: '+221770000009',
      statut: 'gagne',
      produit: 'Ensemble deux pièces lin',
      montant_potentiel: 74000,
      dernier_contact: '2026-11-12T10:00:00Z', // 15 days before NOW
      date_cloture: '2026-11-12T10:00:00Z',
    },
  ]

  const matchMocassins = matchProductForLead(ghostLeads[0], ghostProducts)
  assert.equal(matchMocassins.matchedProduct.id, 2)
  assert.equal(matchMocassins.stockStatus, 'low_stock')
  assert.equal(matchMocassins.stockCount, 2)

  const standard = classifyGhostCustomers(ghostLeads, [], ghostProducts, { preset: 'standard' }, NOW)
  assert.equal(standard.counts.total, 2)
  assert.equal(standard.counts.disparus, 1)
  assert.equal(standard.counts.dormants, 1)
  assert.equal(standard.counts.recoverableCfa, 143000)
  assert.equal(standard.counts.inStockCount, 2)
  assert.equal(standard.items[0].nom, 'Awa Gueye')
  assert.equal(standard.items[0].ghostGroup, 'dormants')
  assert.equal(standard.items[1].nom, 'Clara Martin')
  assert.equal(standard.items[1].ghostGroup, 'disparus')

  // Group filtering + search + stock filter
  const onlyDisparus = classifyGhostCustomers(ghostLeads, [], ghostProducts, { preset: 'standard', group: 'disparus' }, NOW)
  assert.equal(onlyDisparus.items.length, 1)
  assert.equal(onlyDisparus.items[0].nom, 'Clara Martin')

  const rapide = classifyGhostCustomers(ghostLeads, [], ghostProducts, { preset: 'rapide' }, NOW)
  assert.equal(rapide.counts.dormants, 2) // Awa Gueye (54j) + Khady Ndiaye (14j)

  const onlyInStock = classifyGhostCustomers(ghostLeads, [], ghostProducts, { preset: 'rapide', onlyInStock: true }, NOW)
  assert.equal(onlyInStock.items.some((i) => i.nom === 'Khady Ndiaye'), false) // stock 0 excluded

  // Tailored WhatsApp messages per group and angle
  const msgDisparuStock = buildGhostFollowUpMessage(standard.items[1], 'stock')
  assert.ok(msgDisparuStock.includes('Clara Martin'))
  assert.ok(msgDisparuStock.includes('disponible en stock'))

  const msgDormantPromo = buildGhostFollowUpMessage(standard.items[0], 'promo')
  assert.ok(msgDormantPromo.includes('Awa Gueye'))
  assert.ok(msgDormantPromo.includes('avantage fidélité'))
})

test('Module 2: matchCustomersForProduct ranks clients by size, favorite color, style, budget, and buying profile', async () => {
  const {
    matchCustomersForProduct,
    buildPersonalShopperMessage,
  } = await import('./crm-metrics.js')

  const product = {
    id: 99,
    name: 'Chemise lin structurée Bureau',
    category: 'Chemises',
    price: 42000,
    stock: 4,
    variants: 'M, L · Écru, Bleu glacier',
    description: 'Coupe bureau formelle en lin respirant.',
    photos: [{ id: 'p1', colorName: 'Écru', colorHex: '#EFECE6' }],
  }

  const leads = [
    {
      id: 1,
      nom: 'Khady Ndiaye',
      statut: 'gagne',
      buying_profile: 'style',
      style_profile: {
        top_size: 'M',
        favorite_colors: 'Écru, Vert sauge',
        style: 'bureau',
        avg_budget: 60000,
      },
    },
    {
      id: 2,
      nom: 'Mamadou Fall',
      statut: 'discussion',
      buying_profile: 'presse',
      style_profile: {
        top_size: 'XL',
        favorite_colors: 'Noir profond',
        style: 'decontracte',
        avg_budget: 25000,
      },
    },
    {
      id: 3,
      nom: 'Awa Gueye',
      statut: 'perdu',
      buying_profile: 'style',
      style_profile: { top_size: 'M', favorite_colors: 'Écru', style: 'bureau' },
    },
  ]

  const matches = matchCustomersForProduct(product, leads, [])
  assert.equal(matches.length, 1)
  assert.equal(matches[0].lead.nom, 'Khady Ndiaye')
  assert.ok(matches[0].reasons.includes('Taille M dispo'))
  assert.ok(matches[0].reasons.includes('Coloris Écru'))
  assert.ok(matches[0].reasons.includes('Style Bureau / Formel'))

  const msg = buildPersonalShopperMessage(leads[0], product, matches[0].reasons)
  assert.ok(msg.includes('Khady Ndiaye'))
  assert.ok(msg.includes('en taille M'))
  assert.ok(msg.includes('avant-première'))
})

test('Module 3: computeCustomerLoyalty classifies Nouveau -> Régulier -> VIP, detects near-VIP, and summarizes perks', async () => {
  const {
    computeCustomerLoyalty,
    computeLoyaltySummary,
  } = await import('./crm-metrics.js')

  const leads = [
    {
      id: 1,
      nom: 'Khady Ndiaye',
      statut: 'gagne',
      montant_potentiel: 115000,
      perks: [{ id: 1, type: 'cadeau', label: 'Pochette soie', value_cfa: 5000 }],
    },
    {
      id: 2,
      nom: 'Oumou Diop',
      statut: 'gagne',
      montant_potentiel: 95000,
      perks: [],
    },
    {
      id: 3,
      nom: 'Binta Fall',
      statut: 'gagne',
      montant_potentiel: 35000,
      perks: [],
    },
  ]

  const orders = [
    { id: 1, lead_id: 1, customer_name: 'Khady Ndiaye', status: 'livree', total: 115000 },
    { id: 2, lead_id: 1, customer_name: 'Khady Ndiaye', status: 'livree', total: 75000 },
    { id: 3, lead_id: 1, customer_name: 'Khady Ndiaye', status: 'en_preparation', total: 60000 },
    { id: 4, lead_id: 2, customer_name: 'Oumou Diop', status: 'livree', total: 95000 },
    { id: 5, lead_id: 2, customer_name: 'Oumou Diop', status: 'livree', total: 48000 },
    { id: 6, lead_id: 3, customer_name: 'Binta Fall', status: 'livree', total: 35000 },
    { id: 7, lead_id: 3, customer_name: 'Binta Fall', status: 'annulee', total: 90000 },
  ]

  const vipLoyalty = computeCustomerLoyalty(leads[0], orders, NOW)
  assert.equal(vipLoyalty.tier, 'vip')
  assert.equal(vipLoyalty.orderCount, 3)
  assert.equal(vipLoyalty.totalSpent, 250000)
  assert.equal(vipLoyalty.nearVip, false)
  assert.equal(vipLoyalty.perksCount, 1)

  const nearVipLoyalty = computeCustomerLoyalty(leads[1], orders, NOW)
  assert.equal(nearVipLoyalty.tier, 'regulier')
  assert.equal(nearVipLoyalty.orderCount, 2)
  assert.equal(nearVipLoyalty.nearVip, true)

  const newLoyalty = computeCustomerLoyalty(leads[2], orders, NOW)
  assert.equal(newLoyalty.tier, 'nouveau')
  assert.equal(newLoyalty.orderCount, 1)

  const summary = computeLoyaltySummary(leads, orders, NOW)
  assert.equal(summary.vipCount, 1)
  assert.equal(summary.regulierCount, 1)
  assert.equal(summary.nouveauCount, 1)
  assert.equal(summary.nearVipCount, 1)
  assert.equal(summary.totalPerksCount, 1)
})

test('Module 4: margins, VIP discount guardrail, stock physical vs reserved breakdown, and RBAC visibility', async () => {
  const {
    computeProductMargin,
    evaluateOrderDiscountGuardrail,
    computeProductStockBreakdown,
  } = await import('./crm-metrics.js')
  const { canViewMargins } = await import('./auth-session.js')

  assert.equal(canViewMargins({ id: 'maryline', space: 'proprietaire' }), true)
  assert.equal(canViewMargins({ id: 'fatou', space: 'commercial', permissions: ['products', 'orders'] }), false)
  assert.equal(canViewMargins({ id: 'moussa', space: 'commercial', permissions: ['products', 'margins'] }), true)

  const prod = { id: 1, name: 'Chemise en lin', price: 10000, cost_price: 5000, stock: 8 }
  const margin = computeProductMargin(prod)
  assert.equal(margin.hasCost, true)
  assert.equal(margin.marginCfa, 5000)
  assert.equal(margin.marginPct, 50)

  // Missing cost_price (stripped for non-authorized sellers)
  const strippedMargin = computeProductMargin({ id: 1, name: 'Chemise en lin', price: 10000, stock: 8 })
  assert.equal(strippedMargin.hasCost, false)

  // Valid VIP discount keeping good margin
  const okGuardrail = evaluateOrderDiscountGuardrail(
    [{ product_id: 1, qty: 1, unit_price: 8000 }],
    [prod],
    { canSeeExactMargins: true }
  )
  assert.equal(okGuardrail.level, 'ok')
  assert.equal(okGuardrail.belowCost, false)
  assert.equal(okGuardrail.remainingMarginCfa, 3000)

  // Discount below profitability threshold
  const lossGuardrailOwner = evaluateOrderDiscountGuardrail(
    [{ product_id: 1, qty: 1, unit_price: 4500 }],
    [prod],
    { canSeeExactMargins: true }
  )
  assert.equal(lossGuardrailOwner.level, 'loss')
  assert.equal(lossGuardrailOwner.belowCost, true)
  assert.equal(lossGuardrailOwner.remainingMarginCfa, -500)

  // Seller gets guardrail alert without wholesale cost leakage
  const lossGuardrailSeller = evaluateOrderDiscountGuardrail(
    [{ product_id: 1, qty: 1, unit_price: 4500 }],
    [prod],
    { canSeeExactMargins: false }
  )
  assert.equal(lossGuardrailSeller.belowCost, true)
  assert.equal('remainingMarginCfa' in lossGuardrailSeller, false)
  assert.equal(lossGuardrailSeller.message.includes('500'), false)

  // Stock breakdown: physical vs reserved by unshipped orders + non-ordered pending leads
  const breakdown = computeProductStockBreakdown(
    [prod],
    [
      { id: 10, lead_id: 1, status: 'en_preparation', items: [{ product_id: 1, qty: 2 }] },
      { id: 11, lead_id: 2, status: 'livree', items: [{ product_id: 1, qty: 1 }] },
    ],
    [
      { id: 1, statut: 'commande_a_confirmer', produit: 'Chemise en lin' }, // already has order #10 -> NOT double counted
      { id: 3, statut: 'commande_en_attente', produit: 'Chemise en lin' }, // pending lead without order -> counts 1 reserved
    ]
  )
  assert.equal(breakdown[1].physicalStock, 8)
  assert.equal(breakdown[1].reservedByOrders, 2)
  assert.equal(breakdown[1].reservedByLeads, 1)
  assert.equal(breakdown[1].reservedStock, 3)
  assert.equal(breakdown[1].availableStock, 5)
})

test('computeProductSizeStockDetails parses variants and distributes stock across sizes cleanly', async () => {
  const { computeProductSizeStockDetails } = await import('./crm-metrics.js')
  const details = computeProductSizeStockDetails({
    variants: 'S, M, L, XL · Écru',
    stock: 7,
  })
  assert.equal(details.length, 4)
  assert.equal(details[0].size, 'S')
  assert.equal(details[0].stock, 2)
  assert.equal(details[1].size, 'M')
  assert.equal(details[1].stock, 2)
  assert.equal(details[2].size, 'L')
  assert.equal(details[2].stock, 2)
  assert.equal(details[3].size, 'XL')
  assert.equal(details[3].stock, 1)
})

test('computeCashClosingReconciliation calculates denominations, cash net, discrepancy and WhatsApp text accurately', async () => {
  const {
    computeDenominationsTotal,
    computeCashClosingReconciliation,
    buildCashClosingWhatsAppReport,
  } = await import('./crm-metrics.js')

  // 1. Counting banknotes & coins
  const counts = {
    b_10000: 5, // 50 000
    b_5000: 4,  // 20 000
    b_2000: 3,  // 6 000
    c_500: 2,   // 1 000
  }
  const denomTotals = computeDenominationsTotal(counts)
  assert.equal(denomTotals.total, 77000)
  assert.equal(denomTotals.totalBillets, 76000)
  assert.equal(denomTotals.totalPieces, 1000)

  // 2. Reconciliation with float, mobile money, and expenses
  const rec = computeCashClosingReconciliation({
    denominations: counts,
    startingFloat: 20000,
    waveTotal: 45000,
    orangeMoneyTotal: 30000,
    cardTotal: 0,
    cashExpenses: 3000, // spent 3 000 on delivery taxi
    crmExpectedTotal: 135000,
  })

  // Net cash sales = 77 000 - 20 000 + 3 000 = 60 000 CFA
  assert.equal(rec.netCashSales, 60000)
  // Total collected = 60 000 + 45 000 (wave) + 30 000 (OM) = 135 000 CFA
  assert.equal(rec.totalCollected, 135000)
  assert.equal(rec.expectedTotal, 135000)
  assert.equal(rec.discrepancy, 0)
  assert.equal(rec.status, 'perfect')

  // 3. Test Discrepancy Deficit
  const recDeficit = computeCashClosingReconciliation({
    denominations: counts,
    startingFloat: 20000,
    waveTotal: 40000,
    crmExpectedTotal: 140000,
  })
  assert.equal(recDeficit.status, 'deficit')
  assert.equal(recDeficit.discrepancy, -43000)

  // 4. WhatsApp report text formatting
  const report = buildCashClosingWhatsAppReport({
    reconciliation: rec,
    agentName: 'Moussa Ndiaye',
    boutiqueName: 'MARYLINE',
  })
  assert.ok(report.includes('CLÔTURE DE CAISSE DU SOIR · MARYLINE'))
  assert.ok(report.includes('Moussa Ndiaye'))
  assert.ok(report.includes('CAISSE PARFAITE (Écart 0 CFA)'))
  assert.ok(report.includes('Wave'))
})

test('Module 5: explicit per-size stocks and Restock Waitlist back-in-stock detection & Ouagadougou alerts', async () => {
  const {
    parseProductVariantSizes,
    normalizeProductSizeStocks,
    computeProductSizeStockDetails,
    buildRestockAlertMessage,
    evaluateRestockWaitlist,
  } = await import('./crm-metrics.js')

  // Range parsing (e.g. 40–45)
  assert.deepEqual(parseProductVariantSizes('40–45 · Cognac'), ['40', '41', '42', '43', '44', '45'])

  // Explicit size_stocks honors zeroed sizes instead of dividing evenly
  const explicit = normalizeProductSizeStocks({ M: 2, L: 1, XL: 0 }, 'M, L, XL · Beige sable', 3)
  assert.deepEqual(explicit, { M: 2, L: 1, XL: 0 })

  const productWaitlist = [
    {
      id: 6,
      name: 'Mocassins cuir grainé cognac',
      price: 65000,
      stock: 2,
      variants: '40–45 · Cognac',
      size_stocks: { '40': 1, '41': 1, '42': 0, '43': 0, '44': 0, '45': 0 },
      active: true,
    },
    {
      id: 5,
      name: 'Ensemble deux pièces lin homme',
      price: 74000,
      stock: 4,
      variants: 'M, L, XL · Beige sable',
      size_stocks: { M: 2, L: 1, XL: 1 },
      active: true,
    },
  ]

  const details6 = computeProductSizeStockDetails(productWaitlist[0])
  assert.equal(details6.find((d) => d.size === '42')?.stock, 0)
  assert.equal(details6.find((d) => d.size === '40')?.stock, 1)

  const waitlist = [
    {
      id: 1,
      product_id: 6,
      product_name: 'Mocassins cuir grainé cognac',
      customer_name: 'Eva Traoré',
      customer_phone: '+226 70 11 22 33',
      desired_size: '42',
      status: 'waiting',
      created_at: '2026-12-09T10:00:00.000Z',
    },
    {
      id: 2,
      product_id: 5,
      product_name: 'Ensemble deux pièces lin homme',
      customer_name: 'Yasmin Ba',
      customer_phone: '+226 70 00 00 08',
      desired_size: 'XL',
      desired_color: 'Beige sable',
      status: 'waiting',
      created_at: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 3,
      product_id: 5,
      product_name: 'Ensemble deux pièces lin homme',
      customer_name: 'Aminata Diallo',
      customer_phone: '+226 70 00 00 01',
      desired_size: 'M',
      status: 'notified',
      created_at: '2026-12-08T10:00:00.000Z',
    },
  ]

  const evaluated = evaluateRestockWaitlist(waitlist, productWaitlist, [], [])
  assert.equal(evaluated.summary.total, 3)
  assert.equal(evaluated.summary.totalWaiting, 2)
  assert.equal(evaluated.summary.readyToNotifyCount, 1) // Only Yasmin Ba (XL restocked = 1)
  assert.equal(evaluated.summary.notifiedCount, 1)
  assert.equal(evaluated.readyItems[0].customer_name, 'Yasmin Ba')
  assert.equal(evaluated.byProductId[6].waitingCount, 1)
  assert.equal(evaluated.byProductId[6].readyCount, 0)
  assert.equal(evaluated.byProductId[5].readyCount, 1)

  const msg = buildRestockAlertMessage(waitlist[1], productWaitlist[1])
  assert.ok(msg.includes('Yasmin Ba'))
  assert.ok(msg.includes('Ouagadougou'))
  assert.ok(msg.includes('XL'))
})

test('Feature #4: Tournée Coursiers COD computation, filtering, WhatsApp dispatch, and Caisse closing bridge', async () => {
  const {
    computeCourierDispatchSummary,
    computeExpectedPaymentBreakdown,
    computeOrderRemainingToCollect,
    filterCourierTourOrders,
    filterOrdersForClosingDate,
    buildCourierWhatsAppDispatch,
    buildClientCourierNotification,
    inferOrderDeliveryZone,
    inferOrderCourier,
  } = await import('./crm-metrics.js')

  const todayIso = '2026-12-11'
  const tourOrders = [
    {
      id: 1,
      order_number: 'CMD-2026-101',
      customer_name: 'Aminata Diallo',
      customer_phone: '+226 70 00 00 01',
      delivery_method: 'Coursier Ouaga 2000',
      delivery_zone: 'Ouaga 2000',
      courier_name: 'Moussa (Coursier)',
      payment_status: 'cod',
      payment_method: 'especes',
      amount_paid: 0,
      status: 'expediee',
      expected_date: '2026-12-11',
      created_at: '2026-12-10T10:00:00Z',
      items: [{ product_name: 'Chemise en lin', qty: 1 }],
      total: 45000,
    },
    {
      id: 2,
      order_number: 'CMD-2026-102',
      customer_name: 'Sonia Kouassi',
      customer_phone: '+225 05 00 00 00 10',
      delivery_method: 'Coursier Abidjan Cocody',
      delivery_zone: 'Abidjan Express',
      courier_name: 'DHL Express',
      tracking_ref: 'DHL-88412',
      payment_status: 'partial',
      payment_method: 'wave',
      amount_paid: 30000,
      status: 'en_preparation',
      expected_date: '2026-12-12',
      created_at: '2026-12-11T08:00:00Z',
      items: [{ product_name: 'Caftan brodé', qty: 1 }],
      total: 72000,
    },
    {
      id: 3,
      order_number: 'CMD-2026-103',
      customer_name: 'Clara Martin',
      delivery_method: 'DHL Express Paris',
      status: 'expediee',
      created_at: '2026-12-09T10:00:00Z',
      items: [{ product_name: 'Robe satin', qty: 1 }],
      total: 85000,
    },
    {
      id: 4,
      order_number: 'CMD-2026-104',
      customer_name: 'Mariam Sarr',
      delivery_zone: 'Zone du Bois',
      courier_name: 'Boubacar (Coursier)',
      payment_status: 'paid',
      payment_method: 'orange_money',
      amount_paid: 62000,
      status: 'livree',
      collected_at: '2026-12-11T15:30:00Z',
      created_at: '2026-12-09T10:00:00Z',
      items: [{ product_name: 'Ensemble lin', qty: 1 }],
      total: 62000,
    },
    {
      id: 5,
      order_number: 'CMD-2026-105',
      customer_name: 'Client Annulé',
      status: 'annulee',
      payment_status: 'cod',
      total: 50000,
    },
  ]

  assert.equal(computeOrderRemainingToCollect(tourOrders[0]), 45000)
  assert.equal(computeOrderRemainingToCollect(tourOrders[1]), 42000) // 72k - 30k partial
  assert.equal(computeOrderRemainingToCollect(tourOrders[2]), 0) // DHL defaults to paid
  assert.equal(computeOrderRemainingToCollect(tourOrders[3]), 0) // livree -> 0 remaining

  assert.equal(inferOrderDeliveryZone(tourOrders[2]), 'DHL Express Paris')
  assert.equal(inferOrderCourier(tourOrders[2]), 'DHL Express')

  const summary = computeCourierDispatchSummary(tourOrders, todayIso)
  assert.equal(summary.pendingDeliveriesCount, 3)
  assert.equal(summary.inTransitCount, 2)
  assert.equal(summary.codOrdersCount, 2)
  assert.equal(summary.codToCollectCfa, 87000) // 45k + 42k
  assert.equal(summary.deliveredTodayCount, 1)
  assert.equal(summary.collectedTodayCfa, 62000)
  assert.equal(summary.collectedTodayByMethod.orange_money, 62000)
  assert.equal(summary.dhlCount, 2) // Abidjan + DHL Paris

  const codOnly = filterCourierTourOrders(tourOrders, { filter: 'cod', todayIso })
  assert.equal(codOnly.length, 2)
  assert.equal(codOnly[0].order_number, 'CMD-2026-101')

  const dhlOnly = filterCourierTourOrders(tourOrders, { filter: 'dhl', todayIso })
  assert.equal(dhlOnly.length, 2)

  // Cash register reconciliation picks up order #4 collected TODAY even though created Dec 9
  const closingOrders = filterOrdersForClosingDate(tourOrders, todayIso)
  assert.equal(closingOrders.length, 1)
  assert.equal(closingOrders[0].order_number, 'CMD-2026-104')
  const breakdown = computeExpectedPaymentBreakdown(closingOrders)
  assert.equal(breakdown.orange_money, 62000)
  assert.equal(breakdown.total, 62000)

  const dispatchText = buildCourierWhatsAppDispatch(tourOrders, 'Moussa (Coursier)', '11/12/2026')
  assert.ok(dispatchText.includes('CMD-2026-101'))
  assert.ok(dispatchText.includes('Ouaga 2000'))
  assert.ok(dispatchText.includes('87'))

  const clientMsg = buildClientCourierNotification(tourOrders[0])
  assert.ok(clientMsg.includes('Aminata'))
  assert.ok(clientMsg.includes('Ouaga 2000'))
  assert.ok(clientMsg.includes('45'))
})

test('computeRecordDayAnalysis summarizes record day metrics and replication playbook', () => {
  const testOrders = [
    {
      order_number: 'CMD-REC-01',
      total: 74000,
      channel: 'whatsapp',
      created_at: '2026-12-10T10:00:00.000Z',
      delivery_zone: 'Ouaga 2000',
      payment_method: 'wave',
      items: [{ product_name: 'Ensemble lin', qty: 1 }],
      status: 'livree',
    },
    {
      order_number: 'CMD-REC-02',
      total: 38000,
      channel: 'whatsapp',
      created_at: '2026-12-10T14:00:00.000Z',
      delivery_zone: 'Ouaga 2000',
      payment_method: 'especes',
      items: [{ product_name: 'Chemise lin', qty: 1 }],
      status: 'livree',
    },
  ]
  const analysis = computeRecordDayAnalysis(testOrders, [], '2026-12-10')
  assert.equal(analysis.recordDate, '2026-12-10')
  assert.equal(analysis.totalRevenue, 112000)
  assert.equal(analysis.orderCount, 2)
  assert.equal(analysis.averageBasket, 56000)
  assert.ok(analysis.replicationPlaybook.length > 0)
  assert.ok(analysis.replicationWhatsAppTemplate.includes('Ensemble lin'))
})




