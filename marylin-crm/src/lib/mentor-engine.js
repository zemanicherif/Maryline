import { computeTeamWorkload, TEAM_MEMBERS } from './team-directory.js'
import { isOwnerMember } from './auth-session.js'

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
  stats = {},
  workers = TEAM_MEMBERS,
  boutiqueName = 'MARYLINE',
}) {
  const activeMember = member || workers[0] || TEAM_MEMBERS[0]
  const firstName = activeMember.firstName || activeMember.shortName || 'Ami(e)'
  const resolvedBrand = String(boutiqueName || '').trim() || 'Votre Entreprise'
  const isOwner = isOwnerMember(activeMember)
  const intent = classifyMentorIntent(query)
  const q = String(query || '').toLowerCase()

  if (q.includes('météo') || q.includes('meteo') || q.includes('quel temps')) {
    return `Je n'ai pas de capteur météo en direct, mais j'espère qu'il fait beau chez vous ! Souhaitez-vous que l'on fasse le point sur votre activité ou vos relances dans le CRM ?`
  }
  if (q.startsWith('bonjour') || q.startsWith('salut') || q.startsWith('coucou') || q.startsWith('hello')) {
    return `Bonjour ${firstName} ! Je suis votre assistant intelligent. Comment puis-je vous aider aujourd'hui ?`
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

  return [
    `**Ton mentor personnel · À ton écoute, ${firstName}**`,
    '',
    `J’ai bien noté ta question : *« ${String(query || '').trim()} »*.`,
    '',
    'Voici une façon claire d’avancer dès maintenant :',
    '• **Clarifier l’essentiel** : Identifie ce qui compte vraiment pour toi dans cette situation (ton résultat concret et ton bien-être).',
    '• **Passer à une petite action vérifiable** : Choisis un pas simple réalisable aujourd’hui en moins de 15 minutes pour garder le momentum.',
    '• **Garder le recul** : Avancer régulièrement vaut toujours mieux que viser la perfection immédiate.',
    '',
    `Tu peux me parler librement de n’importe quel sujet (psychologie, discipline, organisation, prise de décision ou travail) — donne-moi un peu plus de contexte sur ce que tu veux débloquer !`,
  ].join('\n')
}
