import { computeTeamWorkload, TEAM_MEMBERS } from './team-directory.js'
import { isOwnerMember } from './auth-session.js'
import {
  classifyGhostCustomers,
  computeCustomerLoyalty,
  computeLoyaltySummary,
  matchCustomersForProduct,
} from './crm-metrics.js'
import { buildWeeklyAdaptationBrief } from './organic-studio.js'

const DISCIPLINE_KEYWORDS = [
  'discipline',
  'procrastin',
  'régularité',
  'regularite',
  'habitude',
  'habitudes',
  'paresse',
  'constance',
  'focus',
  'concentr',
  'distra',
  'reporte',
  'remet à demain',
]

const MOTIVATION_KEYWORDS = [
  'motiv',
  'décourag',
  'decourag',
  'envie',
  'abandon',
  'baisse de régime',
  'baisse de regime',
  'moral',
  'élan',
  'elan',
  'énergie',
  'energie',
  'confiance',
  'doute',
  'peur',
  'échec',
  'echec',
]

const PSYCHOLOGY_KEYWORDS = [
  'psycholog',
  'stress',
  'anxi',
  'angoiss',
  'fatigu',
  'épuis',
  'epuis',
  'burnout',
  'pression',
  'triste',
  'colère',
  'colere',
  'émotion',
  'emotion',
  'mental',
  'tête',
  'tete',
  'submerg',
  'solitude',
  'relation',
  'conflit',
]

const CRM_KEYWORDS = [
  'prospect',
  'client',
  'relance',
  'pipeline',
  'cfa',
  'commande',
  'stock',
  'briefing',
  'débriefing',
  'debriefing',
  'équipe',
  'equipe',
  'rendez-vous',
  'rdv',
  'showroom',
  'whatsapp',
  'vente',
  'ventes',
  'prix',
  'tarif',
  'combien',
  'catalogue',
  'taille',
  'couleur',
  'fantome',
  'fantôme',
  'dormant',
  'disparu',
  'vip',
  'fidelit',
  'fidélit',
  'style',
  'arrivage',
  'marche',
  'bloque',
  'pub',
  'organique',
  'cloner',
  'pause',
]

function matchesAny(text, keywords) {
  return keywords.some((kw) => text.includes(kw))
}

export function classifyMentorIntent(query = '') {
  const q = String(query || '').toLowerCase()
  if (matchesAny(q, PSYCHOLOGY_KEYWORDS)) return 'psychology'
  if (matchesAny(q, DISCIPLINE_KEYWORDS)) return 'discipline'
  if (matchesAny(q, MOTIVATION_KEYWORDS)) return 'motivation'
  if (matchesAny(q, CRM_KEYWORDS)) return 'crm'
  return 'open_mentor'
}

export function generatePersonalMentorReply({
  member,
  query = '',
  leads = [],
  orders = [],
  crmTasks = [],
  products = [],
  stats = {},
  workers = TEAM_MEMBERS,
  organicPosts = [],
  organicAdBenchmark = {},
  boutiqueName = 'MARYLINE',
}) {
  const activeMember = member || workers[0] || TEAM_MEMBERS[0]
  const firstName = activeMember.firstName || activeMember.shortName || 'Ami(e)'
  const resolvedBrand = String(boutiqueName || '').trim() || 'Votre Entreprise'
  const isOwner = isOwnerMember(activeMember)
  const intent = classifyMentorIntent(query)
  const q = String(query || '').toLowerCase()
  const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const normalizedQuery = normalize(query)

  if (/^(salut|bonjour|bonsoir|coucou|hello|hey)\b/.test(normalizedQuery.trim())) {
    const asksHow = /\b(comment tu vas|comment allez-vous|ca va|comment vas-tu)\b/.test(normalizedQuery)
    return asksHow
      ? `Salut ${firstName} ! Ça va bien, merci 😊 Et toi, comment tu vas ?`
      : `Salut ${firstName} ! 😊 Comment tu vas ?`
  }

  if (/\b(comment je m'appelle|comment je m appelle|quel est mon prenom|mon nom)\b/.test(normalizedQuery)) {
    return `Tu t'appelles **${activeMember.name}** (ou ${firstName}), et tu es connecté(e) sur ton espace professionnel ${resolvedBrand} 😊`
  }

  if (/\b(meteo|quel temps|temperature|temperatures)\b/.test(normalizedQuery)) {
    return `Je ne peux pas consulter la météo en direct pour le moment. Si tu me donnes la ville, je peux au moins t’aider à savoir quoi vérifier ou à prévoir ta journée sans inventer la météo.`
  }

  const scopedLeads = isOwner
    ? leads
    : leads.filter((l) => {
        const resp = normalize(l.responsable)
        return [activeMember.firstName, activeMember.shortName, activeMember.name, activeMember.id]
          .map(normalize)
          .filter(Boolean)
          .includes(resp)
      })

  if (/\b(ce qui marche|ce qui bloque|cartonne|mettre en pause|cloner|organique|pub meta|bilan hebdo|adapter)\b/.test(normalizedQuery)) {
    const brief = buildWeeklyAdaptationBrief({
      posts: organicPosts,
      leads,
      orders,
      products,
      benchmark: organicAdBenchmark,
    })
    const lines = [
      `**Bilan « Ce qui marche vs Ce qui bloque » (${brief.periodLabel})**`,
      '',
      '**Ce qui cartonne (à cloner / refaire) :**',
      ...(brief.winners.length > 0
        ? brief.winners.map((w) => `• **${w.kindLabel} — ${w.title}** (${w.metricSummary}) : ${w.reason}`)
        : ['• Enregistrez vos premières vidéos dans **Contenus Organiques** pour dégager vos formats gagnants.']),
      '',
      '**Ce qui bloque (à mettre en pause) :**',
      ...(brief.blockers.length > 0
        ? brief.blockers.map((b) => `• **${b.kindLabel} — ${b.title}** (${b.metricSummary}) : ${b.reason}`)
        : ['• Aucun format ou canal bloquant détecté sur la période.']),
      '',
      'Ouvre **Contenus Organiques → Ce qui marche vs bloque** pour cloner le format gagnant ou mettre en pause en 1 clic.',
    ]
    return lines.join('\n')
  }

  if (/\b(fantome|fantomes|dormant|dormants|disparu|disparus)\b/.test(normalizedQuery)) {
    const ghost = classifyGhostCustomers(scopedLeads, isOwner ? orders : [], products, { preset: 'standard' })
    if (ghost.counts.total === 0) {
      return `Bonne nouvelle ${firstName} : aucun client fantôme à relancer aujourd’hui selon le seuil standard (7j prospects / 30j clients).`
    }
    const disparus = ghost.items.filter((g) => g.ghostGroup === 'disparus').slice(0, 5)
    const dormants = ghost.items.filter((g) => g.ghostGroup === 'dormants').slice(0, 5)
    const lines = [
      `**Clients fantômes à relancer aujourd’hui (${ghost.counts.total})**`,
      `• **Groupe 1 — Prospects disparus** : ${ghost.counts.disparus} · **Groupe 2 — Clients dormants** : ${ghost.counts.dormants}`,
    ]
    if (disparus.length > 0) {
      lines.push('', '**Groupe 1 · Prospects disparus (jamais acheté)** :')
      for (const item of disparus) {
        lines.push(`• **${item.nom || 'Client'}** — silence ${item.idleDays}j · ${item.produit || 'Article à préciser'}${item.stockCount != null ? ` (${item.stockCount > 0 ? `en stock : ${item.stockCount}` : 'rupture'})` : ''}`)
      }
    }
    if (dormants.length > 0) {
      lines.push('', '**Groupe 2 · Clients dormants (déjà achetés)** :')
      for (const item of dormants) {
        lines.push(`• **${item.nom || 'Client'}** — inactif ${item.idleDays}j · dernier achat : ${item.produit || 'Boutique'}`)
      }
    }
    lines.push('', 'Ouvre **Clients → Clients fantômes** pour envoyer la relance WhatsApp ciblée en 1 clic.')
    return lines.join('\n')
  }

  if (/\b(vip|fidelite|palier|proche|cadeau|promo)\b/.test(normalizedQuery)) {
    const loyaltySummary = computeLoyaltySummary(scopedLeads, isOwner ? orders : [])
    const targets = scopedLeads
      .filter((l) => l.statut === 'gagne')
      .map((l) => ({ lead: l, loyalty: computeCustomerLoyalty(l, isOwner ? orders : []) }))
      .filter((entry) => entry.loyalty.nearVip || entry.loyalty.tier === 'vip')
      .slice(0, 6)
    const lines = [
      `**Programme Fidélité ${resolvedBrand}** · ${loyaltySummary.vipCount} VIP · ${loyaltySummary.regulierCount} Régulier(s) · ${loyaltySummary.nearVipCount} proche(s) du palier VIP`,
    ]
    if (targets.length > 0) {
      lines.push('')
      for (const t of targets) {
        lines.push(`• **${t.lead.nom || 'Client'}** — **${t.loyalty.tierMeta.label}**${t.loyalty.nearVip ? ' (Proche palier VIP)' : ''} · ${t.loyalty.orderCount} commande(s) · ${t.loyalty.totalSpent.toLocaleString('fr-FR')} CFA`)
      }
    }
    return lines.join('\n')
  }

  if (/\b(arrivage|nouveaute|personal shopper|qui contacter|style|correspond)\b/.test(normalizedQuery)) {
    const activeProducts = products.filter((p) => p.active !== false)
    const targetProduct = activeProducts.find((p) => {
      const tokens = normalize(p.name).split(/\s+/).filter((w) => w.length > 2)
      return tokens.some((w) => normalizedQuery.includes(w))
    }) || activeProducts[0]
    if (targetProduct) {
      const matches = matchCustomersForProduct(targetProduct, scopedLeads, isOwner ? orders : []).slice(0, 5)
      if (matches.length > 0) {
        return [
          `**Ciblage Personal Shopper · ${targetProduct.name}** (${Number(targetProduct.price || 0).toLocaleString('fr-FR')} CFA) :`,
          '',
          ...matches.map((m) => `• **${m.lead.nom || 'Client'}** — ${m.reasons.join(' · ')}`),
        ].join('\n')
      }
    }
  }

  if (/\b(prix|tarif|combien|catalogue|taille|couleur|stock|produit|article)\b/.test(normalizedQuery)) {
    const activeProducts = products.filter((product) => product.active !== false)
    const matchedProducts = activeProducts.filter((product) => {
      const searchable = normalize(`${product.name} ${product.sku} ${product.category}`)
      return searchable.split(/\s+/).filter((word) => word.length > 2).some((word) => normalizedQuery.includes(word))
    })
    if (matchedProducts.length) {
      return matchedProducts.slice(0, 5).map((product) => (
        `**${product.name}** : ${Number(product.price || 0).toLocaleString('fr-FR')} CFA.`
        + `${product.stock !== undefined ? ` Stock : ${Number(product.stock) || 0}.` : ''}`
        + `${product.variants ? ` Tailles et couleurs : ${product.variants}.` : ''}`
      )).join('\n')
    }
    if (activeProducts.length) {
      return `Bien sûr, ${firstName} 😊 Tu cherches le prix ou la disponibilité de quel article ? Je peux vérifier le catalogue de ${resolvedBrand}.`
    }
  }

  if (intent === 'crm') {
    const memberNames = new Set([
      activeMember.firstName,
      activeMember.shortName,
      activeMember.name,
      activeMember.id,
    ].map(normalize).filter(Boolean))
    const memberLeadIds = new Set(
      leads
        .filter((lead) => isOwner || memberNames.has(normalize(lead.responsable)))
        .map((lead) => Number(lead.id))
    )
    const memberTasks = crmTasks.filter((task) => (
      task.status === 'pending'
      && (
        isOwner
        || memberNames.has(normalize(task.assigned_to))
        || (task.lead_id && memberLeadIds.has(Number(task.lead_id)))
      )
    ))
    if (memberTasks.length && /\b(tache|taches|relance|relances|rappelle|rappeler|a faire|a venir|programme)\b/.test(normalizedQuery)) {
      const sortedTasks = memberTasks
        .slice()
        .sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)))
        .slice(0, 8)
      return [
        `Voici les prochaines tâches programmées${isOwner ? ' dans l’équipe' : ` pour toi, ${firstName}`} :`,
        ...sortedTasks.map((task) => (
          `- **${task.title}** · ${new Date(task.due_at).toLocaleString('fr-FR')} · ${task.assigned_to || 'Non attribuée'}`
          + `${task.lead_name ? ` · ${task.lead_name}` : ''}`
        )),
      ].join('\n')
    }
  }

  if (intent === 'discipline') {
    return [
      `**Ton mentor personnel · Retrouver de la discipline, ${firstName}**`,
      '',
      'La discipline ne dépend pas d’une grande motivation soudaine : elle naît de petites décisions rendues faciles à démarrer.',
      '',
      '• **La règle des 5 minutes** : Choisis UNE seule tâche que tu repousses et engage-toi à y travailler seulement 5 minutes chrono. Le plus difficile est de franchir le seuil de démarrage.',
      '• **Réduire la friction** : Coupe les notifications téléphone pendant 25 minutes (mode avion ou silencieux posé loin de toi) et garde devant toi uniquement ce qui sert à cette action.',
      '• **Un bloc fixe chaque matin** : Décide à l’avance à quelle heure précise tu fais ta tâche la plus importante (avant les messages urgents ou les distractions).',
      '',
      `💡 *Action immédiate pour toi, ${firstName}* : Quelle est la **seule petite action de 5 minutes** que tu peux faire maintenant pour te prouver que tu tiens ta parole envers toi-même ?`,
    ].join('\n')
  }

  if (intent === 'motivation') {
    return [
      `**Ton mentor personnel · Retrouver ton élan, ${firstName}**`,
      '',
      'Avoir un passage à vide ne veut pas dire que tu es incapable : cela signifie souvent que tu as trop porté sans voir de victoire rapide, ou que ton objectif actuel paraît trop flou.',
      '',
      '• **Reconnecte-toi au « pourquoi » réel** : Rappelle-toi ce que ton travail t’apporte concrètement (ta liberté, ta fierté, les personnes que tu aides ou ton projet de vie).',
      '• **Crée une micro-victoire aujourd’hui** : Ne vise pas toute la semaine. Termine un seul objectif mesurable dans les 30 prochaines minutes et célèbre-le mentalement.',
      '• **Change d’état physique avant de réfléchir** : Bois un grand verre d’eau, marche 3 minutes, respire profondément 4 fois — le mouvement relance la clarté mentale.',
      '',
      `Dis-moi ce qui te pèse le plus en ce moment (${firstName}), et on va le découper ensemble en étapes simples.`,
    ].join('\n')
  }

  if (intent === 'psychology') {
    return [
      `**Ton mentor personnel · Clarté mentale & apaisement, ${firstName}**`,
      '',
      'Quand la pression mentale monte, le cerveau cherche à tout résoudre d’un coup, ce qui crée de la fatigue et du blocage. On va alléger ça étape par étape.',
      '',
      '• **Pose tout à plat hors de ta tête** : Écris sans filtrer les 3 pensées ou soucis qui tournent en boucle. Voir un problème sur papier réduit immédiatement son poids émotionnel.',
      '• **Sépare ce que tu contrôles de ce que tu subis** : Pour chaque point, demande-toi : *« Est-ce que je peux agir dessus aujourd’hui ? »* Laisse de côté le reste pour ce soir.',
      '• **Respiration 4-4-6** : Inspire 4 secondes, garde 4 secondes, expire lentement sur 6 secondes (3 cycles). Cela calme directement le système nerveux.',
      '',
      `Tu n’as pas à tout porter seul(e) ni à être parfait(e) aujourd’hui, ${firstName}. Si tu veux, raconte-moi exactement ce que tu ressens en ce moment.`,
    ].join('\n')
  }

  if (intent === 'crm') {
    const workloads = computeTeamWorkload(workers, leads)
    const ownWorkload = workloads.find((w) => w.id === activeMember.id) || workloads[0]
    const ownActiveLeads = (ownWorkload?.activeLeads || []).filter(
      (l) => l.statut !== 'gagne' && l.statut !== 'perdu'
    )
    const ownOverdue = ownActiveLeads.filter((lead) => {
      const last = new Date(lead.dernier_contact || lead.date_creation).getTime()
      return !Number.isNaN(last) && (Date.now() - last) / 86400000 >= 7
    })

    if (isOwner && (q.includes('équipe') || q.includes('equipe') || q.includes('débrief') || q.includes('debrief'))) {
      let text = `**Briefing Direction · Équipe & Pipeline ${resolvedBrand}**\n\n`
      text += `• **Pipeline global ouvert** : ${(Number(stats.pipeline) || 0).toLocaleString('fr-FR')} CFA\n`
      text += `• **Relances urgentes boutique** : ${stats.alerte ?? 0} dossier(s)\n\n`
      text += `**Charge commerciale par membre** :\n`
      workloads.forEach((w) => {
        text += `• **${w.name}** (${w.role}) : ${w.openCount} dossier(s) ouvert(s) · ${(w.pipelineTotal || 0).toLocaleString('fr-FR')} CFA${w.overdueCount > 0 ? ` · ${w.overdueCount} relance(s)` : ''}\n`
      })
      return text
    }

    let text = `**Briefing personnel · ${activeMember.name} (${resolvedBrand})**\n\n`
    text += `• **Ton portefeuille actif** : ${ownActiveLeads.length} dossier(s) en cours (${(ownWorkload?.pipelineTotal || 0).toLocaleString('fr-FR')} CFA)\n`
    if (ownOverdue.length > 0) {
      text += `\n🚨 **Tes relances prioritaires aujourd’hui** :\n`
      ownOverdue.forEach((lead) => {
        text += `• **${lead.nom}** — ${(Number(lead.montant_potentiel) || 0).toLocaleString('fr-FR')} CFA (${lead.produit || 'Article'}) : ${lead.prochaine_action || 'Reprendre contact rapidement'}\n`
      })
    } else if (ownActiveLeads.length > 0) {
      text += `\n✅ **Suivi à jour** : Aucune relance en retard critique. Ton prochain dossier clé est **${ownActiveLeads[0].nom}** (${(Number(ownActiveLeads[0].montant_potentiel) || 0).toLocaleString('fr-FR')} CFA).\n`
    } else {
      text += `\n✅ **Espace dégagé** : Tu n’as aucun dossier urgent en retard aujourd’hui. Profite de ce calme pour contacter de nouveaux prospects ou te concentrer sur ton objectif personnel.\n`
    }
    return text
  }

  const activeOrdersCount = orders.filter((o) => o?.status !== 'livree' && o?.status !== 'annulee').length
  const totalWonRevenue = Number(stats?.chiffre_affaires) || leads.filter(l => l?.statut === 'gagne').reduce((sum, l) => sum + (Number(l?.montant_potentiel) || 0), 0)
  const openLeadsCount = leads.filter(l => l?.statut !== 'gagne' && l?.statut !== 'perdu').length

  return [
    `J'ai bien noté ta question, ${firstName}.`,
    '',
    `📊 **Résumé contextuel de ${resolvedBrand}** :`,
    `• **Chiffre d'affaires encaissé** : ${totalWonRevenue.toLocaleString('fr-FR')} CFA`,
    `• **Prospects / dossiers ouverts** : ${openLeadsCount}`,
    `• **Commandes en cours de traitement** : ${activeOrdersCount}`,
    '',
    `Que souhaitez-vous analyser ou faire avancer en priorité aujourd'hui ?`
  ].join('\n')
}
