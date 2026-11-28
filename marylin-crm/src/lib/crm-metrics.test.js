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

test('catalog product and boutique order helpers filter and aggregate CFA totals', () => {
  const products = [
    { id: 1, name: 'Robe en lin', sku: 'LIN-01', category: 'Robes', price: 45000, stock: 5, variants: 'M · bleu' },
    { id: 2, name: 'Caftan brodé', sku: 'CAF-02', category: 'Caftans', price: 72000, stock: 2, variants: 'L · vert sauge' },
  ]
  assert.equal(filterProducts(products, { category: 'Robes' }).length, 1)
  assert.equal(filterProducts(products, { stockFilter: 'low' }).length, 1)
  assert.equal(filterProducts(products, { search: 'CAF-02' })[0].id, 2)

  const orders = [
    { id: 1, order_number: 'CMD-001', customer_name: 'Aminata', status: 'en_preparation', total: 45000, items: [{ product_name: 'Robe en lin', qty: 1, unit_price: 45000 }] },
    { id: 2, order_number: 'CMD-002', customer_name: 'Khady', status: 'livree', total: 115000, items: [{ product_name: 'Tailleur', qty: 1, unit_price: 115000 }] },
  ]
  assert.equal(filterOrders(orders, { status: 'en_preparation' }).length, 1)
  assert.equal(filterOrders(orders, { search: 'Khady' })[0].id, 2)
  assert.equal(computeOrderTotal([{ qty: 2, unit_price: 45000 }, { qty: 1, unit_price: 28000 }]), 118000)

  const summary = computeCatalogSummary(products, orders)
  assert.equal(summary.totalProducts, 2)
  assert.equal(summary.totalUnits, 7)
  assert.equal(summary.lowStockCount, 1)
  assert.equal(summary.inventoryValue, 5 * 45000 + 2 * 72000)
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

test('ai-context builds live worker snapshot, Gemini system prompt, and sanitizes history', async () => {
  const {
    buildCrmSnapshot,
    buildGeminiSystemInstruction,
    sanitizeChatHistory,
  } = await import('./ai-context.js')
  const { TEAM_MEMBERS } = await import('./team-directory.js')

  const snapshot = buildCrmSnapshot({
    workers: TEAM_MEMBERS,
    leads: sampleLeads,
    stats: { pipeline: 99000, chiffre_affaires: 35000, alerte: 1, taux_conversion: 50 },
    orders: [
      { order_number: 'CMD-2026-101', customer_name: 'Aminata Diallo', status: 'en_preparation', total: 45000, expected_date: '2026-11-29', delivery_method: 'Showroom' },
    ],
    meetings: [
      { title: 'Essayage lin', lead_name: 'Aminata Diallo', owner: 'Fatou', date: '2026-11-27', start_time: '16:00', end_time: '16:45', location: 'Showroom', status: 'confirmé' },
    ],
    products: [{ name: 'Caftan brodé', sku: 'ML-CAF-02', stock: 2, price: 72000 }],
    activeSpaceId: 'fatou',
    nowMs: NOW,
  })

  assert.equal(snapshot.activeMember.id, 'fatou')
  assert.equal(snapshot.globalTotals.totalWorkers, 4)
  assert.equal(snapshot.urgentFollowups.length, 1)
  assert.equal(snapshot.urgentFollowups[0].nom, 'Yasmin Ba')
  assert.equal(snapshot.lowStockProducts.length, 1)

  const prompt = buildGeminiSystemInstruction(snapshot)
  assert.ok(prompt.includes('Fatou Sow'))
  assert.ok(prompt.includes('Maryline Diop'))
  assert.ok(prompt.includes('Aïcha Traoré'))
  assert.ok(prompt.includes('Moussa Ndiaye'))
  assert.ok(prompt.includes('Yasmin Ba'))
  assert.ok(prompt.includes('CMD-2026-101'))

  const sanitized = sanitizeChatHistory([
    { role: 'user', text: '  Bonjour  ' },
    { role: 'assistant', text: '' },
    { role: 'assistant', text: 'Voici le briefing' },
  ])
  assert.deepEqual(sanitized, [
    { role: 'user', parts: [{ text: 'Bonjour' }] },
    { role: 'model', parts: [{ text: 'Voici le briefing' }] },
  ])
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

test('audio utils generate audible PCM WAV data URI and format seconds correctly', async () => {
  const { formatAudioSeconds, generateVoiceWavDataUri } = await import('./audio-utils.js')

  assert.equal(formatAudioSeconds(0), '0:00')
  assert.equal(formatAudioSeconds(9), '0:09')
  assert.equal(formatAudioSeconds(65), '1:05')
  assert.equal(formatAudioSeconds(125), '2:05')

  const wav = generateVoiceWavDataUri(2, 200)
  assert.ok(wav.startsWith('data:audio/wav;base64,'))
  assert.ok(wav.length > 1000)
})





