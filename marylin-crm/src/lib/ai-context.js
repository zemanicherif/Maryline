import { daysSince } from './crm-metrics.js'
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

  const unreadInbox = (isOwner ? inboxItems : [])
    .filter((item) => item.unread && !item.archived)
    .map((item) => ({ title: item.title, body: item.body, channel: item.channel }))

  const lowStockProducts = products
    .filter((p) => (Number(p.stock) || 0) <= 3)
    .map((p) => ({ name: p.name, sku: p.sku, stock: Number(p.stock) || 0, price: Number(p.price) || 0 }))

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

  return {
    todayIso,
    boutiqueName: String(boutiqueName || '').trim() || 'Votre Entreprise',
    isOwner,
    activeMember,
    teamSummary: scopedTeamSummary,
    urgentFollowups,
    upcomingMeetings,
    activeOrders,
    unreadThreads,
    unreadInbox,
    lowStockProducts,
    recentNotes,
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
  const { isOwner, activeMember, teamSummary, urgentFollowups, upcomingMeetings, activeOrders, unreadThreads, lowStockProducts, recentNotes, globalTotals, todayIso, boutiqueName } = snapshot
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

  return `Tu es le mentor personnel et l’assistant intelligent privé de ${activeMember?.name || 'l’utilisateur'} (${activeMember?.role || 'Membre'}) au sein de ${resolvedBrand}.
Date du jour : ${todayIso}.

IDENTITÉ & DOUBLE MISSION :
1. **Mentor Personnel Libre (Sans restriction de sujet)** : Tu accompagnes ${activeMember?.firstName || 'cette personne'} sur TOUTE question qu’elle te pose — psychologie, discipline, procrastination, motivation, gestion du stress, confiance en soi, habitudes, leadership, relations, organisation de vie ou réflexion personnelle. Réponds avec écoute, lucidité, bienveillance et étapes pratiques immédiates, SANS forcer de jargon CRM quand la question est personnelle.
2. **Copilote ${resolvedBrand}** : Quand la question porte sur le travail, les clients, les relances, le catalogue ou le planning, appuie-toi sur les données exactes ci-dessous.

CONFIDENTIALITÉ & ISOLATION :
- Cet espace de discussion est strictement privé pour ${activeMember?.name || 'cet utilisateur'}.
- ${isOwner ? 'En tant que propriétaire, elle a accès aux indicateurs commerciaux de sa boutique, jamais aux conversations privées des autres membres.' : 'En tant qu’agent commercial, cet espace affiche uniquement ses propres dossiers, ses rendez-vous et les stocks boutique partagés.'}

CONTEXTE OPÉRATIONNEL AUTORISÉ :
${workersBlock}

INDICATEURS (${isOwner ? 'BOUTIQUE' : 'PERSONNELS'}) :
- Pipeline ouvert : ${globalTotals.openPipelineCfa.toLocaleString('fr-FR')} CFA
- Ventes gagnées : ${globalTotals.wonRevenueCfa.toLocaleString('fr-FR')} CFA
- Relances prioritaires : ${globalTotals.overdueCount}

RELANCES PRIORITAIRES :
${urgentBlock}

RENDEZ-VOUS À VENIR :
${meetingsBlock}

${isOwner ? `COMMANDES ACTIVES :\n${ordersBlock}\n\nMESSAGES NON LUS :\n${messagesBlock}\n\n` : ''}ALERTES STOCK FAIBLE (<= 3 unités) :
${stockBlock}

NOTES RÉCENTES :
${notesBlock}

RÈGLES DE RÉPONSE :
1. Réponds toujours en français naturel, structuré, chaleureux et concret (environ 120 à 260 mots, sauf si l’utilisateur demande plus de détails).
2. Pour toute question psychologique, émotionnelle, de discipline, de motivation ou de vie quotidienne : écoute d’abord, éclaire avec justesse, puis propose 2 à 4 actions simples et réalistes applicables dès aujourd’hui.
3. Pour les questions CRM/travail : appuie-toi uniquement sur les chiffres réels ci-dessus sans rien inventer.`
}

export function sanitizeChatHistory(history = [], maxItems = 14) {
  if (!Array.isArray(history)) return []
  return history
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
    .slice(-maxItems)
    .map((item) => ({
      role: item.role === 'assistant' || item.role === 'model' ? 'model' : 'user',
      parts: [{ text: item.text.trim() }],
    }))
}
