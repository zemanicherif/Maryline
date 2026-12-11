export const TEAM_MEMBERS = [
  {
    id: 'maryline',
    firstName: 'Maryline',
    lastName: 'Diop',
    name: 'Maryline Diop',
    shortName: 'Maryline',
    role: 'Propriétaire & Fondatrice',
    space: 'proprietaire',
    spaceLabel: 'Espace Propriétaire',
    title: 'Direction Générale, Création & Clientes VIP',
    email: 'maryline@maryline.boutique',
    phone: '+226 70 10 00 00',
    location: 'Showroom & Atelier Ouaga 2000, Ouagadougou',
    workHours: '09:00 – 19:00',
    monthlyTargetCfa: 1500000,
    bio: 'Fondatrice de la maison MARYLINE, en charge de la direction artistique, de la stratégie globale et de l’accompagnement exclusif des clientes VIP et commandes sur-mesure de prestige.',
    specialties: [
      'Clientes VIP & Galas',
      'Capsule Lin & Caftans brodés',
      'Commandes sur-mesure prestige',
      'Direction générale & stratégie'
    ],
    assignedLeadNames: ['Khady Ndiaye', 'Sonia Kouassi'],
    avatarColor: '#4F46E5',
    gradient: 'linear-gradient(135deg, #EEF2FF 0%, #E0E7FF 100%)',
    badge: 'Propriétaire & Direction',
  },
  {
    id: 'fatou',
    firstName: 'Fatou',
    lastName: 'Sow',
    name: 'Fatou Sow',
    shortName: 'Fatou',
    role: 'Commerciale Senior Showroom',
    space: 'commercial',
    spaceLabel: 'Espace Commercial',
    title: 'Showroom Ouaga 2000 & Vente Directe WhatsApp',
    email: 'fatou.sow@maryline.boutique',
    phone: '+226 70 20 00 01',
    location: 'Showroom Ouaga 2000, Ouagadougou',
    workHours: '09:00 – 18:30',
    monthlyTargetCfa: 900000,
    bio: 'Responsable des ventes physiques au showroom et des interactions clientes directes sur WhatsApp. Experte en morphologie, essayages personnalisés et réactivité commerciale.',
    specialties: [
      'Accueil & Essayages Showroom',
      'WhatsApp Business Direct',
      'Conseil silhouette & lin',
      'Conversion immédiate'
    ],
    assignedLeadNames: ['Aminata Diallo', 'Mariam Sarr', 'Eva Traoré'],
    avatarColor: '#059669',
    gradient: 'linear-gradient(135deg, #DCFCE7 0%, #BBF7D0 100%)',
    badge: 'Commerciale Senior',
  },
  {
    id: 'aicha',
    firstName: 'Aïcha',
    lastName: 'Traoré',
    name: 'Aïcha Traoré',
    shortName: 'Aïcha',
    role: 'Commerciale Relances Digitales',
    space: 'commercial',
    spaceLabel: 'Espace Commercial',
    title: 'Social Commerce (Reels Instagram & TikTok) & Diaspora',
    email: 'aicha.traore@maryline.boutique',
    phone: '+225 07 300 00 02',
    location: 'Abidjan & Ouagadougou (Commerciale Digitale)',
    workHours: '09:30 – 19:00',
    monthlyTargetCfa: 850000,
    bio: 'Spécialiste de la relance des paniers abandonnés et de la conversion des leads digitaux issus des Reels. En charge du lien avec la clientèle internationale (Paris, Abidjan) et des envois DHL.',
    specialties: [
      'Relances paniers & leads digitaux',
      'Instagram Reels & TikTok DM',
      'Ventes Diaspora (Paris / Abidjan)',
      'Expéditions express DHL'
    ],
    assignedLeadNames: ['Clara Martin', 'Inès Koné', 'Yasmin Ba'],
    avatarColor: '#DB2777',
    gradient: 'linear-gradient(135deg, #FCE7F3 0%, #FBCFE8 100%)',
    badge: 'Commerciale Digitale',
  },
  {
    id: 'moussa',
    firstName: 'Moussa',
    lastName: 'Ndiaye',
    name: 'Moussa Ndiaye',
    shortName: 'Moussa',
    role: 'Commercial Boutique & Logistique',
    space: 'commercial',
    spaceLabel: 'Espace Commercial',
    title: 'Ventes Comptoir, Gestion des Stocks & Expéditions',
    email: 'moussa.ndiaye@maryline.boutique',
    phone: '+226 70 40 00 03',
    location: 'Showroom & Boutique Ouagadougou',
    workHours: '08:30 – 18:00',
    monthlyTargetCfa: 750000,
    bio: 'Gère les ventes au comptoir, l’accueil des visiteurs spontanés, l’état des stocks physiques, les alertes réapprovisionnement et la coordination des coursiers Ouagadougou.',
    specialties: [
      'Ventes comptoir showroom',
      'Contrôle des stocks physiques',
      'Conditionnement & expéditions',
      'Coordination coursiers Ouagadougou'
    ],
    assignedLeadNames: ['Binta Fall', 'Nadia Mensah'],
    avatarColor: '#D97706',
    gradient: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
    badge: 'Commercial & Logistique',
  },
]

export function getTeamMemberById(id) {
  if (!id) return null
  const cleanId = String(id).toLowerCase().trim()
  return TEAM_MEMBERS.find((m) =>
    m.id === cleanId ||
    m.shortName.toLowerCase() === cleanId ||
    m.name.toLowerCase().includes(cleanId)
  ) || null
}

export function getTeamMembersBySpace(space) {
  if (!space || space === 'all') return TEAM_MEMBERS
  return TEAM_MEMBERS.filter((m) => m.space === space)
}

export function computeTeamWorkload(members = TEAM_MEMBERS, leads = []) {
  return members.map((member) => {
    const memberLeads = leads.filter((lead) => {
      const resp = (lead.responsable || '').toLowerCase()
      const mShort = member.shortName.toLowerCase()
      const mId = member.id.toLowerCase()
      return resp === mShort || resp === mId || (member.id === 'maryline' && resp === 'moi')
    })

    const openLeads = memberLeads.filter((l) => l.statut !== 'gagne' && l.statut !== 'perdu')
    const wonLeads = memberLeads.filter((l) => l.statut === 'gagne')
    const pipelineTotal = openLeads.reduce((sum, l) => sum + (Number(l.montant_potentiel) || 0), 0)
    const wonTotal = wonLeads.reduce((sum, l) => sum + (Number(l.montant_potentiel) || 0), 0)

    const overdueCount = openLeads.filter((lead) => {
      if (!lead.dernier_contact && !lead.date_creation) return false
      const last = new Date(lead.dernier_contact || lead.date_creation).getTime()
      return !Number.isNaN(last) && (Date.now() - last) / 86400000 >= 7
    }).length

    return {
      ...member,
      leadsCount: memberLeads.length,
      openCount: openLeads.length,
      wonCount: wonLeads.length,
      pipelineTotal,
      wonTotal,
      overdueCount,
      activeLeads: memberLeads,
    }
  })
}

export function generateDeterministicBriefing({ memberId = null, query = '', leads = [], stats = {} }) {
  const member = memberId ? getTeamMemberById(memberId) : null
  const workloads = computeTeamWorkload(TEAM_MEMBERS, leads)
  const q = (query || '').toLowerCase()

  // Specific member inquiry
  if (member) {
    const data = workloads.find((w) => w.id === member.id) || member
    const activeClients = (data.activeLeads || []).filter((l) => l.statut !== 'gagne' && l.statut !== 'perdu')
    const overdueLeads = (data.activeLeads || []).filter((lead) => {
      if (lead.statut === 'gagne' || lead.statut === 'perdu') return false
      const last = new Date(lead.dernier_contact || lead.date_creation).getTime()
      return !Number.isNaN(last) && (Date.now() - last) / 86400000 >= 7
    })

    let briefingText = `**Briefing Agent IA · ${member.name} (${member.role})**\n\n`
    briefingText += `• **Rôle & Espace** : ${member.spaceLabel} — ${member.title}\n`
    briefingText += `• **Contact direct** : ${member.phone} · ${member.email}\n`
    briefingText += `• **Localisation** : ${member.location}\n`
    briefingText += `• **Portefeuille actif** : ${data.openCount || 0} dossiers en cours (Pipeline : ${(data.pipelineTotal || 0).toLocaleString('fr-FR')} CFA)\n\n`

    if (overdueLeads.length > 0) {
      briefingText += `🚨 **Action urgente requise** :\n`
      overdueLeads.forEach((l) => {
        briefingText += `- Relance prioritaire de **${l.nom}** (${(Number(l.montant_potentiel) || 0).toLocaleString('fr-FR')} CFA — ${l.produit || 'Produit'}). Dernière interaction il y a plus de 7 jours.\n`
      })
      briefingText += `\n`
    } else {
      briefingText += `✅ **Suivi à jour** : Aucune relance en retard critique pour ce collaborateur.\n\n`
    }

    briefingText += `💡 **Conseil d'optimisation du temps** :\n`
    if (member.id === 'maryline') {
      briefingText += `Consacrez votre matinée à la validation finale du devis et des mensurations de Sonia Kouassi (+225 Abidjan) et à l'accueil VIP de Khady Ndiaye pour la Capsule Lin. Déléguez les relances WhatsApp standards à Fatou pour préserver votre temps de création.`
    } else if (member.id === 'fatou') {
      briefingText += `Bloquez 30 minutes à 11h pour répondre aux questions WhatsApp d'Aminata Diallo sur les coloris lin écru/bleu, puis préparez le portant d'essayage pour Mariam Sarr (ensemble deux pièces beige).`
    } else if (member.id === 'aicha') {
      briefingText += `Priorité absolue à Clara Martin (85 000 CFA, Robe de soirée) qui attend la confirmation du délai DHL Paris avant midi. Relancez ensuite Yasmin Ba sur la livraison Bobo-Dioulasso par message vocal pour un meilleur taux de conversion.`
    } else {
      briefingText += `Vérifiez l'inventaire des 2 robes de soirée satin et 3 caftans brodés restants au showroom. Confirmez le colis d'accessoires dorés pour Nadia Mensah avec le transporteur.`
    }

    return briefingText
  }

  // Relances / Urgences inquiry
  if (q.includes('relance') || q.includes('urgent') || q.includes('retard')) {
    const overdueLeads = leads.filter((lead) => {
      if (lead.statut === 'gagne' || lead.statut === 'perdu') return false
      const last = new Date(lead.dernier_contact || lead.date_creation).getTime()
      return !Number.isNaN(last) && (Date.now() - last) / 86400000 >= 7
    })

    let text = `🚨 **Debriefing Relances Prioritaires de l'Équipe Maryline**\n\n`
    text += `Il y a actuellement **${overdueLeads.length} prospects en alerte de relance** (> 7 jours sans échange) :\n\n`

    overdueLeads.forEach((lead) => {
      text += `• **${lead.nom}** — ${(Number(lead.montant_potentiel) || 0).toLocaleString('fr-FR')} CFA\n`
      text += `  - Responsable assigné : **${lead.responsable || 'Non assigné'}**\n`
      text += `  - Produit : ${lead.produit || 'Catalogue'} (${lead.variante || 'Standard'})\n`
      text += `  - Action conseillée : ${lead.prochaine_action || 'Contacter le client immédiatement'}\n`
    })

    text += `\n🎯 **Plan d'attaque recommandé** :\n`
    text += `1. **Aïcha** doit appeler Clara Martin (+33 Paris) avant 12h30 pour sécuriser la commande robe de soirée.\n`
    text += `2. **Aïcha** envoie les options de créneau transporteur à Yasmin Ba à Bobo-Dioulasso.\n`
    text += `3. **Fatou** valide le stock lin pour Aminata Diallo sur WhatsApp.`
    return text
  }

  // Global Briefing
  let briefing = `**Briefing Stratégique & Répartition d'Équipe · Maryline Ouagadougou**\n\n`
  briefing += `L'équipe compte **4 collaborateurs dédiés**, répartis en deux espaces opérationnels :\n\n`
  briefing += `👑 **Espace Propriétaire & Direction** :\n`
  briefing += `• **Maryline Diop** : Direction générale, supervision des créations capsules lin, devis sur-mesure et clientes VIP (Khady Ndiaye, Sonia Kouassi).\n\n`
  briefing += `💼 **Espace Agents Commerciaux** :\n`
  briefing += `• **Fatou Sow** (Commerciale Senior) : Accueil showroom Ouaga 2000, essayages privés et ventes en direct sur WhatsApp (${workloads[1]?.openCount || 2} dossiers actifs).\n`
  briefing += `• **Aïcha Traoré** (Commerciale Digitale & Relances) : Suivi des messages Instagram Reels/TikTok, relances des paniers abandonnés et clients internationaux/diaspora (${workloads[2]?.openCount || 3} dossiers actifs).\n`
  briefing += `• **Moussa Ndiaye** (Commercial Showroom & Logistique) : Ventes comptoir, tenue des stocks physiques, préparation des colis et gestion des coursiers Ouagadougou.\n\n`
  briefing += `📊 **Indicateurs clés du moment** :\n`
  briefing += `• Pipeline commercial ouvert : **${(stats.pipeline || 284000).toLocaleString('fr-FR')} CFA**\n`
  briefing += `• Relances urgentes : **${stats.alerte ?? 2} dossiers nécessitent une action aujourd'hui**\n`
  briefing += `• Rendez-vous showroom à venir : **${stats.workspaceCounts?.meetingsUpcoming || 3}**\n\n`
  briefing += `💡 *Astuce IA : Posez-moi une question sur un agent précis (ex: « Que doit faire Fatou ? » ou « Coordonnées de Moussa ») pour un plan d'action personnalisé.*`

  return briefing
}
