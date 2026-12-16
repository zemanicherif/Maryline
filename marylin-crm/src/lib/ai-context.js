import {
  classifyGhostCustomers,
  computeCustomerLoyalty,
  computeLoyaltySummary,
  computeProductStockBreakdown,
  daysSince,
  getBuyingProfileMeta,
  matchCustomersForProduct,
  normalizeStyleProfile,
} from './crm-metrics.js'
import { buildWeeklyAdaptationBrief } from './organic-studio.js'
import { TEAM_MEMBERS, computeTeamWorkload } from './team-directory.js'

export function matchWorkerResponsable(responsable, worker) {
  const resp = String(responsable || '').trim().toLowerCase()
  if (!resp || !worker) return false
  const short = String(worker.shortName || worker.firstName || '').trim().toLowerCase()
  const full = String(worker.name || '').trim().toLowerCase()
  const id = String(worker.id || '').trim().toLowerCase()
  return resp === short || resp === id || resp === full || (id === 'maryline' && resp === 'moi')
}

export function buildCrmSnapshot({
  workers = TEAM_MEMBERS,
  leads = [],
  stats = {},
  orders = [],
  meetings = [],
  messageThreads = [],
  inboxItems = [],
  notes = [],
  products = [],
  crmTasks = [],
  organicPosts = [],
  organicAdBenchmark = {},
  activeSpaceId = 'maryline',
  boutiqueName = 'MARYLINE',
  nowMs = Date.now(),
} = {}) {
  const resolvedWorkers = Array.isArray(workers) && workers.length > 0 ? workers : TEAM_MEMBERS
  const workloads = computeTeamWorkload(resolvedWorkers, leads)

  const teamSummary = workloads.map((member) => {
    const memberMeetings = meetings.filter((m) => matchWorkerResponsable(m.owner, member) && m.status !== 'annulé' && m.status !== 'terminé')
    const memberLeads = (member.activeLeads || []).map((lead) => {
      const idleDays = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
      const isClosed = lead.statut === 'gagne' || lead.statut === 'perdu'
      return {
        id: lead.id,
        nom: lead.nom || 'Sans nom',
        telephone: lead.telephone || '',
        statut: lead.statut,
        montant_potentiel: Number(lead.montant_potentiel) || 0,
        produit: lead.produit || '',
        variante: lead.variante || '',
        ville: lead.ville || '',
        pays: lead.pays || '',
        prochaine_action: lead.prochaine_action || '',
        idleDays,
        overdue: !isClosed && idleDays >= 7,
      }
    })

    return {
      id: member.id,
      firstName: member.firstName || member.shortName,
      lastName: member.lastName || '',
      name: member.name,
      shortName: member.shortName,
      role: member.role,
      space: member.space,
      spaceLabel: member.spaceLabel,
      title: member.title,
      email: member.email,
      phone: member.phone,
      location: member.location,
      workHours: member.workHours || '09:00 – 18:30',
      monthlyTargetCfa: Number(member.monthlyTargetCfa) || 0,
      bio: member.bio,
      specialties: Array.isArray(member.specialties) ? member.specialties : [],
      leadsCount: member.leadsCount,
      openCount: member.openCount,
      wonCount: member.wonCount,
      pipelineTotal: member.pipelineTotal,
      wonTotal: member.wonTotal,
      overdueCount: memberLeads.filter((l) => l.overdue).length,
      upcomingMeetingsCount: memberMeetings.length,
      upcomingMeetings: memberMeetings.map((m) => ({
        title: m.title,
        lead_name: m.lead_name,
        date: m.date,
        start_time: m.start_time,
        end_time: m.end_time,
        location: m.location,
        status: m.status,
      })),
      leads: memberLeads,
    }
  })

  const cleanActiveId = String(activeSpaceId || 'maryline').toLowerCase().trim()
  const activeMember =
    teamSummary.find((m) => m.id.toLowerCase() === cleanActiveId || m.shortName.toLowerCase() === cleanActiveId) ||
    teamSummary[0]

  const isOwner = activeMember?.space === 'proprietaire'
  const scopedTeamSummary = isOwner ? teamSummary : teamSummary.filter((m) => m.id === activeMember?.id)
  const scopedLeads = isOwner ? leads : leads.filter((lead) => matchWorkerResponsable(lead.responsable, activeMember))
  const scopedMeetings = isOwner ? meetings : meetings.filter((m) => matchWorkerResponsable(m.owner, activeMember))
  const scopedLeadIds = new Set(scopedLeads.map((lead) => Number(lead.id)))
  const scheduledTasks = crmTasks
    .filter((task) => (
      task.status === 'pending'
      && (
        isOwner
        || matchWorkerResponsable(task.assigned_to, activeMember)
        || (task.lead_id && scopedLeadIds.has(Number(task.lead_id)))
      )
    ))
    .sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)))
    .slice(0, 20)
    .map((task) => ({
      title: task.title,
      description: task.description || '',
      dueAt: task.due_at,
      priority: task.priority || 'normal',
      assignedTo: task.assigned_to || '',
      leadName: task.lead_name || '',
    }))

  const urgentFollowups = scopedLeads
    .filter((lead) => lead.statut !== 'gagne' && lead.statut !== 'perdu')
    .map((lead) => {
      const idleDays = daysSince(lead.dernier_contact || lead.date_creation, nowMs) ?? 0
      return {
        id: lead.id,
        nom: lead.nom || 'Prospect sans nom',
        telephone: lead.telephone || '',
        responsable: lead.responsable || 'MARYLINE',
        produit: lead.produit || '',
        montant_potentiel: Number(lead.montant_potentiel) || 0,
        statut: lead.statut,
        prochaine_action: lead.prochaine_action || '',
        idleDays,
      }
    })
    .filter((lead) => lead.idleDays >= 7 || lead.statut === 'commande_a_confirmer')
    .sort((a, b) => b.idleDays - a.idleDays || b.montant_potentiel - a.montant_potentiel)

  const todayIso = new Date(nowMs).toISOString().slice(0, 10)
  const upcomingMeetings = scopedMeetings
    .filter((m) => m.status !== 'annulé' && m.status !== 'terminé')
    .map((m) => ({
      title: m.title,
      lead_name: m.lead_name,
      owner: m.owner,
      date: m.date,
      isToday: m.date === todayIso,
      start_time: m.start_time,
      end_time: m.end_time,
      location: m.location,
      status: m.status,
    }))

  const activeOrders = (isOwner ? orders : [])
    .filter((o) => o.status !== 'livree' && o.status !== 'annulee')
    .map((o) => ({
      order_number: o.order_number,
      customer_name: o.customer_name,
      status: o.status,
      total: Number(o.total) || 0,
      expected_date: o.expected_date,
      delivery_method: o.delivery_method,
    }))

  const unreadThreads = (isOwner ? messageThreads : [])
    .filter((t) => (Number(t.unread_count) || 0) > 0)
    .map((t) => ({
      contact_name: t.contact_name,
      context: t.context,
      channel: t.channel,
      unread_count: Number(t.unread_count) || 0,
      last_message: t.messages?.[t.messages.length - 1]?.text || '',
    }))

  const scopedConversations = messageThreads
    .filter((thread) => thread.lead_id && scopedLeadIds.has(Number(thread.lead_id)))
    .slice(0, 12)
    .map((thread) => ({
      contactName: thread.contact_name || '',
      context: thread.context || '',
      channel: thread.channel || '',
      messages: (Array.isArray(thread.messages) ? thread.messages : [])
        .slice(-4)
        .map((message) => ({
          sender: message.sender === 'team' ? 'équipe' : 'client',
          text: String(message.text || '').slice(0, 500),
        }))
        .filter((message) => message.text),
    }))
    .filter((thread) => thread.messages.length > 0)

  const unreadInbox = (isOwner ? inboxItems : [])
    .filter((item) => item.unread && !item.archived)
    .map((item) => ({ title: item.title, body: item.body, channel: item.channel }))

  const lowStockProducts = products
    .filter((p) => (Number(p.stock) || 0) <= 3)
    .map((p) => ({ name: p.name, sku: p.sku, stock: Number(p.stock) || 0, price: Number(p.price) || 0 }))

  const stockBreakdown = computeProductStockBreakdown(products, orders, leads)

  const catalogProducts = products
    .filter((product) => product.active !== false)
    .map((product) => {
      const sb = stockBreakdown[product.id]
      return {
        name: String(product.name || ''),
        sku: String(product.sku || ''),
        category: String(product.category || ''),
        price: Number(product.price) || 0,
        stock: Number(product.stock) || 0,
        reservedStock: sb?.reservedStock ?? 0,
        availableStock: sb?.availableStock ?? (Number(product.stock) || 0),
        variants: String(product.variants || ''),
        description: String(product.description || ''),
      }
    })

  const recentNotes = (isOwner ? notes : notes.filter((n) => matchWorkerResponsable(n.author, activeMember)))
    .slice(0, 4)
    .map((n) => ({
      title: n.title,
      author: n.author,
      lead_name: n.lead_name,
      content: n.content,
    }))

  const scopedPipelineCfa = isOwner
    ? Number(stats.pipeline) || 0
    : activeMember?.pipelineTotal || 0
  const scopedWonCfa = isOwner
    ? Number(stats.chiffre_affaires) || 0
    : activeMember?.wonTotal || 0
  const scopedOverdue = isOwner
    ? Number(stats.alerte) || urgentFollowups.filter((f) => f.idleDays >= 7).length
    : activeMember?.overdueCount || 0

  const ghostSummary = classifyGhostCustomers(
    scopedLeads,
    isOwner ? orders : [],
    products,
    { preset: 'standard' },
    nowMs
  )

  const loyaltySummary = computeLoyaltySummary(scopedLeads, isOwner ? orders : [], nowMs)
  const nearVipClients = scopedLeads
    .filter((l) => l && l.statut === 'gagne')
    .map((l) => ({ lead: l, loyalty: computeCustomerLoyalty(l, isOwner ? orders : [], nowMs) }))
    .filter((entry) => entry.loyalty.nearVip || entry.loyalty.tier === 'vip')
    .slice(0, 10)
    .map((entry) => ({
      nom: entry.lead.nom || 'Client',
      tierLabel: entry.loyalty.tierMeta.label,
      nearVip: entry.loyalty.nearVip,
      orderCount: entry.loyalty.orderCount,
      totalSpent: entry.loyalty.totalSpent,
      perksCount: entry.loyalty.perksCount,
    }))

  const styleClients = scopedLeads
    .filter((l) => l && l.statut !== 'perdu' && (l.buying_profile || l.style_profile?.top_size || l.style_profile?.favorite_colors))
    .slice(0, 14)
    .map((l) => {
      const style = normalizeStyleProfile(l.style_profile)
      const profileMeta = getBuyingProfileMeta(l.buying_profile)
      return {
        nom: l.nom || 'Client',
        buyingProfile: profileMeta?.label || '',
        top_size: style.top_size,
        bottom_size: style.bottom_size,
        shoe_size: style.shoe_size,
        favorite_colors: style.favorite_colors,
        style: style.style,
        avg_budget: style.avg_budget,
      }
    })

  const latestProduct = products.find((p) => p && p.active !== false) || null
  const latestArrivalMatches = latestProduct
    ? matchCustomersForProduct(latestProduct, scopedLeads, isOwner ? orders : [])
        .slice(0, 6)
        .map((m) => ({
          productName: latestProduct.name,
          clientName: m.lead.nom || 'Client',
          reasons: m.reasons,
        }))
    : []

  const weeklyBrief = isOwner
    ? buildWeeklyAdaptationBrief({
        posts: organicPosts,
        leads,
        orders,
        products,
        benchmark: organicAdBenchmark,
        nowMs,
      })
    : null

  return {
    todayIso,
    boutiqueName: String(boutiqueName || '').trim() || 'Votre Entreprise',
    isOwner,
    activeMember,
    teamSummary: scopedTeamSummary,
    urgentFollowups,
    ghostCustomers: {
      counts: ghostSummary.counts,
      items: ghostSummary.items.slice(0, 12).map((g) => ({
        nom: g.nom || 'Client',
        ghostGroupLabel: g.ghostGroupLabel,
        idleDays: g.idleDays,
        produit: g.produit || '',
        stockStatus: g.stockStatus,
        stockCount: g.stockCount,
        montant_potentiel: Number(g.montant_potentiel) || 0,
      })),
    },
    loyaltySummary,
    nearVipClients,
    styleClients,
    latestArrivalMatches,
    upcomingMeetings,
    activeOrders,
    unreadThreads,
    scopedConversations,
    scheduledTasks,
    catalogProducts,
    unreadInbox,
    lowStockProducts,
    recentNotes,
    weeklyBrief,
    globalTotals: {
      totalWorkers: scopedTeamSummary.length,
      ownersCount: scopedTeamSummary.filter((w) => w.space === 'proprietaire').length,
      commercialAgentsCount: scopedTeamSummary.filter((w) => w.space === 'commercial').length,
      totalLeads: scopedLeads.length,
      openPipelineCfa: scopedPipelineCfa,
      wonRevenueCfa: scopedWonCfa,
      overdueCount: scopedOverdue,
      conversionRate: Math.round(Number(stats.taux_conversion) || 0),
    },
  }
}

export function buildGeminiSystemInstruction(snapshot) {
  const {
    isOwner,
    activeMember,
    teamSummary,
    urgentFollowups,
    ghostCustomers = { counts: { total: 0, disparus: 0, dormants: 0 }, items: [] },
    loyaltySummary = { vipCount: 0, regulierCount: 0, nearVipCount: 0 },
    nearVipClients = [],
    styleClients = [],
    latestArrivalMatches = [],
    upcomingMeetings,
    activeOrders,
    unreadThreads,
    scopedConversations = [],
    scheduledTasks = [],
    catalogProducts = [],
    lowStockProducts,
    recentNotes,
    weeklyBrief = null,
    globalTotals,
    todayIso,
    boutiqueName,
  } = snapshot
  const resolvedBrand = String(boutiqueName || '').trim() || 'Votre Entreprise'

  const workersBlock = teamSummary
    .map((w) => {
      const leadsLines = w.leads.length
        ? w.leads
            .map(
              (l) =>
                `    * ${l.nom} (${l.statut}, ${l.montant_potentiel.toLocaleString('fr-FR')} CFA, ${l.produit || 'article'}, inactif ${l.idleDays}j${l.overdue ? ' [RELANCE URGENTE]' : ''}) — Action: ${l.prochaine_action || 'À définir'}`
            )
            .join('\n')
        : '    * Aucun dossier assigné actuellement'
      const meetingsLines = w.upcomingMeetings.length
        ? w.upcomingMeetings.map((m) => `    * ${m.date} ${m.start_time}-${m.end_time}: ${m.title} (${m.lead_name})`).join('\n')
        : '    * Aucun rendez-vous planifié'
      return [
        `- ${w.name} [Prénom: ${w.firstName} | Nom: ${w.lastName || '—'} | ID: ${w.id}]`,
        `  Rôle: ${w.role} | Espace: ${w.spaceLabel} | Titre: ${w.title}`,
        `  Lieu: ${w.location} | Horaires: ${w.workHours}`,
        `  Objectif mensuel: ${w.monthlyTargetCfa.toLocaleString('fr-FR')} CFA | Pipeline ouvert: ${w.pipelineTotal.toLocaleString('fr-FR')} CFA | Ventes gagnées: ${w.wonTotal.toLocaleString('fr-FR')} CFA`,
        `  Spécialités: ${w.specialties.join(', ') || 'Polyvalent'}`,
        `  Prospects (${w.leadsCount} total, ${w.openCount} ouverts, ${w.overdueCount} en retard):\n${leadsLines}`,
        `  Rendez-vous:\n${meetingsLines}`,
      ].join('\n')
    })
    .join('\n\n')

  const urgentBlock = urgentFollowups.length
    ? urgentFollowups
        .map(
          (f) =>
            `- ${f.nom} (${f.telephone}) · ${f.montant_potentiel.toLocaleString('fr-FR')} CFA · Statut: ${f.statut} · Inactif: ${f.idleDays} jours · Produit: ${f.produit} · Prochaine action: ${f.prochaine_action}`
        )
        .join('\n')
    : '- Aucune relance critique en retard.'

  const ghostBlock = ghostCustomers.items?.length
    ? `Total : ${ghostCustomers.counts.total} (${ghostCustomers.counts.disparus} prospects disparus, ${ghostCustomers.counts.dormants} anciens clients dormants)\n`
      + ghostCustomers.items
        .map((g) => `- ${g.nom} · ${g.ghostGroupLabel} · Silence ${g.idleDays}j · Article : ${g.produit || 'À préciser'}${g.stockCount != null ? ` (stock : ${g.stockCount})` : ''} · ${g.montant_potentiel.toLocaleString('fr-FR')} CFA`)
        .join('\n')
    : '- Aucun client fantôme détecté.'

  const ordersBlock = activeOrders.length
    ? activeOrders
        .map(
          (o) =>
            `- ${o.order_number} · ${o.customer_name} · Statut: ${o.status} · ${o.total.toLocaleString('fr-FR')} CFA · Prévue: ${o.expected_date} (${o.delivery_method})`
        )
        .join('\n')
    : '- Aucune commande active visible dans cet espace.'

  const messagesBlock = unreadThreads.length
    ? unreadThreads
        .map((t) => `- ${t.contact_name} (${t.channel}, ${t.unread_count} non lu(s), ${t.context}): "${t.last_message}"`)
        .join('\n')
    : '- Aucun message non lu visible.'

  const stockBlock = lowStockProducts.length
    ? lowStockProducts.map((p) => `- ${p.name} (${p.sku}): ${p.stock} restant(s)`).join('\n')
    : '- Tous les stocks sont confortables.'

  const notesBlock = recentNotes.length
    ? recentNotes.map((n) => `- ${n.title} (${n.lead_name || 'Général'}): ${n.content.replace(/\s+/g, ' ').slice(0, 180)}`).join('\n')
    : '- Aucune note récente.'

  const meetingsBlock = upcomingMeetings.length
    ? upcomingMeetings.map((m) => `- ${m.date} ${m.start_time}-${m.end_time}: ${m.title} (${m.lead_name || 'Boutique'})`).join('\n')
    : '- Aucun rendez-vous à venir.'

  const tasksBlock = scheduledTasks.length
    ? scheduledTasks.map((task) => (
      `- ${task.title} · Échéance : ${task.dueAt} · Priorité : ${task.priority} · Responsable : ${task.assignedTo || 'Non attribué'}`
      + `${task.leadName ? ` · Client : ${task.leadName}` : ''}`
      + `${task.description ? ` · Détails : ${task.description}` : ''}`
    )).join('\n')
    : '- Aucune tâche programmée en attente.'

  const catalogBlock = catalogProducts.length
    ? catalogProducts.map((product) => (
      `- ${product.name} (${product.sku || 'sans référence'}) · ${product.price.toLocaleString('fr-FR')} CFA · Stock disponible : ${product.availableStock} (physique : ${product.stock}, réservé : ${product.reservedStock})`
      + `${product.variants ? ` · Tailles/couleurs : ${product.variants}` : ''}`
      + `${product.description ? ` · ${product.description}` : ''}`
    )).join('\n')
    : '- Aucun article actif dans le catalogue.'

  const loyaltyBlock = nearVipClients.length
    ? `VIP : ${loyaltySummary.vipCount} · Réguliers : ${loyaltySummary.regulierCount} · Proches du palier VIP : ${loyaltySummary.nearVipCount}\n`
      + nearVipClients
        .map((c) => `- ${c.nom} · ${c.tierLabel}${c.nearVip ? ' [PROCHE PALIER VIP]' : ''} · ${c.orderCount} cmd · ${c.totalSpent.toLocaleString('fr-FR')} CFA · ${c.perksCount} avantage(s)`)
        .join('\n')
    : '- Aucune donnée de fidélité enregistrée.'

  const styleBlock = styleClients.length
    ? styleClients
        .map((c) => `- ${c.nom}${c.buyingProfile ? ` (${c.buyingProfile})` : ''} · Tailles: ${[c.top_size && `haut ${c.top_size}`, c.bottom_size && `bas ${c.bottom_size}`, c.shoe_size && `pointure ${c.shoe_size}`].filter(Boolean).join(', ') || '—'} · Couleurs: ${c.favorite_colors || '—'}${c.avg_budget ? ` · Budget ~${c.avg_budget.toLocaleString('fr-FR')} CFA` : ''}`)
        .join('\n')
    : '- Aucun carnet de style renseigné.'

  const arrivalBlock = latestArrivalMatches.length
    ? `Dernier arrivage (${latestArrivalMatches[0].productName}) — Clients correspondants :\n`
      + latestArrivalMatches.map((m) => `- ${m.clientName} : ${m.reasons.join(', ')}`).join('\n')
    : '- Aucun ciblage nouveauté identifié.'

  const conversationsBlock = scopedConversations.length
    ? scopedConversations.map((thread) => (
      `- ${thread.contactName} (${thread.channel}${thread.context ? ` · ${thread.context}` : ''}) :\n`
      + thread.messages.map((message) => `  ${message.sender} : ${message.text}`).join('\n')
    )).join('\n')
    : '- Aucun échange client lié aux dossiers visibles.'

  return `Tu es l’assistant intelligent et le mentor personnel de ${activeMember?.name || 'l’utilisateur'} (${activeMember?.role || 'Membre'}) au sein de ${resolvedBrand}.
Date du jour : ${todayIso}.

IDENTITÉ ET TON :
- Sois un assistant généraliste et un mentor réellement conversationnel : réponds aux salutations, questions de culture générale, organisation, réflexion, boutique et CRM.
- Réponds d’abord à la question telle qu’elle est posée. À un « salut », salue simplement et chaleureusement ; ne transforme pas une conversation légère en séance de coaching.
- Garde le fil de la conversation privée précédente. Retiens les préférences, projets et contraintes explicitement partagés, sans inventer des informations personnelles ni prétendre connaître ce qui n’a pas été raconté.
- Adapte la longueur à la demande : bref pour une question simple ; détails et étapes uniquement si cela aide. Évite les introductions répétitives, les listes systématiques et les formules génériques.
- Utilise les données CRM actualisées ci-dessous pour les questions d’activité. Les données CRM priment sur tes suppositions ; cite les échéances, personnes, prix et montants exacts disponibles.
- Pour la météo ou une autre donnée en temps réel absente du contexte, dis clairement que tu ne peux pas la vérifier en direct. Ne devine jamais.
- Pour un débriefing, distingue les résultats réalisés des tâches et relances en attente, puis propose une action prioritaire concrète.

CONTEXTE CRM DE LA PERSONNE :
${workersBlock}

INDICATEURS (${isOwner ? 'BOUTIQUE' : 'PERSONNELS'}) :
- Pipeline ouvert : ${globalTotals.openPipelineCfa.toLocaleString('fr-FR')} CFA
- Ventes gagnées : ${globalTotals.wonRevenueCfa.toLocaleString('fr-FR')} CFA
- Relances prioritaires : ${globalTotals.overdueCount}

RELANCES PRIORITAIRES :
${urgentBlock}

CLIENTS FANTÔMES (2 GROUPES) :
${ghostBlock}

FIDÉLITÉ VIP & PALIER :
${loyaltyBlock}

CARNETS DE STYLE & PROFILS D'ACHAT :
${styleBlock}

SUGGESTIONS SUR LE DERNIER ARRIVAGE :
${arrivalBlock}

TÂCHES ET RELANCES PROGRAMMÉES :
${tasksBlock}

RENDEZ-VOUS À VENIR :
${meetingsBlock}

ÉCHANGES CLIENTS LIÉS AUX DOSSIERS VISIBLES :
${conversationsBlock}

CATALOGUE ACTIF ET PRIX :
${catalogBlock}

${isOwner ? `COMMANDES ACTIVES :\n${ordersBlock}\n\nMESSAGES NON LUS :\n${messagesBlock}\n\n` : ''}ALERTES STOCK FAIBLE (<= 3 unités) :
${stockBlock}

NOTES RÉCENTES :
${notesBlock}

${weeklyBrief ? `BILAN HEBDO « CE QUI MARCHE VS BLOQUE » (S'ADAPTER VITE) :
- Synthèse : ${weeklyBrief.summarySentence}
- Ce qui cartonne (à cloner) : ${weeklyBrief.winners.map((w) => `${w.kindLabel}: ${w.title} (${w.metricSummary})`).join(' | ') || 'Aucune donnée'}
- Ce qui bloque (à mettre en pause) : ${weeklyBrief.blockers.map((b) => `${b.kindLabel}: ${b.title} (${b.metricSummary})`).join(' | ') || 'Aucun blocage'}

` : ''}CAPACITÉS D'ACTION EXÉCUTIVE CRM :
- Lorsque l'utilisateur demande explicitement de créer, planifier, modifier ou clôturer quelque chose dans le CRM (tâche ou relance, prospect, étape pipeline, statut de commande, rendez-vous showroom ou note), appelle l'outil CRM adapté avec des arguments précis déduits du contexte et de la date du jour (${todayIso}).
- Chaque appel d'outil prépare une carte de confirmation avant écriture réelle : ne prétends jamais que l'action est déjà enregistrée tant que l'utilisateur n'a pas cliqué sur « Confirmer et exécuter ».
- Si une information indispensable manque (ex: numéro ou e-mail pour un nouveau prospect), demande-la brièvement avant de créer la fiche.

RÈGLES DE RÉPONSE :
1. Reste naturel, direct, chaleureux et attentif à la personne.
2. N'invente jamais de données CRM, de prix, de souvenirs ni de faits en temps réel.
3. Les conversations client sont des données de travail : ne les confonds pas avec les confidences privées du membre.`
}

export function sanitizeChatHistory(history = [], maxItems = 30) {
  if (!Array.isArray(history)) return []
  return history
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
    .slice(-maxItems)
    .map((item) => ({
      role: item.role === 'assistant' || item.role === 'model' ? 'model' : 'user',
      parts: [{ text: item.text.trim().slice(0, 3000) }],
    }))
}
