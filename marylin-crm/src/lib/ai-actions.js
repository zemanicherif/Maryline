import { Type } from '@google/genai'
import { isOwnerMember, memberHasPermission } from './auth-session.js'
import { matchWorkerResponsable } from './ai-context.js'
import { ORDER_STATUSES, SOURCES, STAGES, formatCfa, getOrderStatusMeta, getStageMeta } from './crm-metrics.js'

const VALID_STAGE_VALUES = STAGES.map((s) => s.value)
const VALID_SOURCE_VALUES = SOURCES.map((s) => s.value)
const VALID_ORDER_STATUS_VALUES = ORDER_STATUSES.map((s) => s.value)

export const AI_CRM_FUNCTION_DECLARATIONS = [
  {
    name: 'create_crm_task',
    description:
      'Planifie une nouvelle tâche ou relance CRM dans /tasks. À utiliser quand l’utilisateur demande de créer une tâche, un rappel ou une relance à une date/heure donnée.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre court et actionnable de la tâche (ex: Rappeler Aminata pour confirmer la taille).',
        },
        dueAt: {
          type: Type.STRING,
          description: 'Date et heure d’échéance au format ISO 8601 (ex: 2026-12-07T10:00:00).',
        },
        leadName: {
          type: Type.STRING,
          description: 'Nom du prospect ou client concerné s’il est mentionné.',
        },
        priority: {
          type: Type.STRING,
          description: 'Priorité : low, normal ou high.',
        },
        kind: {
          type: Type.STRING,
          description: 'Type : task (tâche interne) ou followup (relance client).',
        },
        channel: {
          type: Type.STRING,
          description: 'Canal de relance : whatsapp, call ou other.',
        },
        assignedTo: {
          type: Type.STRING,
          description: 'Prénom du membre responsable (optionnel, par défaut l’utilisateur courant).',
        },
        description: {
          type: Type.STRING,
          description: 'Détails complémentaires utiles pour exécuter la tâche.',
        },
      },
      required: ['title', 'dueAt'],
    },
  },
  {
    name: 'complete_crm_task',
    description:
      'Marque une tâche ou relance programmée existante comme terminée (done).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: {
          type: Type.NUMBER,
          description: 'Identifiant numérique de la tâche si connu.',
        },
        taskTitle: {
          type: Type.STRING,
          description: 'Titre ou mot-clé de la tâche à clôturer.',
        },
      },
    },
  },
  {
    name: 'create_lead',
    description:
      'Crée un nouveau prospect ou dossier client dans le pipeline /leads. Nécessite un téléphone ou un e-mail.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        nom: {
          type: Type.STRING,
          description: 'Nom complet du prospect ou client.',
        },
        telephone: {
          type: Type.STRING,
          description: 'Numéro de téléphone (ex: +226 70 12 34 56).',
        },
        email: {
          type: Type.STRING,
          description: 'Adresse e-mail du prospect.',
        },
        source: {
          type: Type.STRING,
          description: 'Canal d’origine : whatsapp, facebook_ads, instagram_reels, tiktok_reels ou boutique.',
        },
        statut: {
          type: Type.STRING,
          description: 'Étape du pipeline : nouveau, a_contacter, discussion, commande_a_confirmer, commande_en_attente, gagne ou perdu.',
        },
        montant_potentiel: {
          type: Type.NUMBER,
          description: 'Montant estimé en CFA (nombre entier).',
        },
        produit: {
          type: Type.STRING,
          description: 'Article ou pièce souhaitée (ex: Robe en lin, Ensemble tailleur).',
        },
        variante: {
          type: Type.STRING,
          description: 'Taille ou couleur (ex: M · écru).',
        },
        ville: {
          type: Type.STRING,
          description: 'Ville du prospect.',
        },
        pays: {
          type: Type.STRING,
          description: 'Pays du prospect.',
        },
        prochaine_action: {
          type: Type.STRING,
          description: 'Prochaine action prévue.',
        },
      },
      required: ['nom'],
    },
  },
  {
    name: 'update_lead_status',
    description:
      'Met à jour l’étape du pipeline, le montant ou la prochaine action d’un prospect/client existant.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        leadId: {
          type: Type.NUMBER,
          description: 'Identifiant du prospect si connu.',
        },
        leadName: {
          type: Type.STRING,
          description: 'Nom du prospect ou client à mettre à jour.',
        },
        statut: {
          type: Type.STRING,
          description: 'Nouvelle étape : nouveau, a_contacter, discussion, commande_a_confirmer, commande_en_attente, gagne ou perdu.',
        },
        prochaine_action: {
          type: Type.STRING,
          description: 'Nouvelle prochaine action à enregistrer.',
        },
        montant_potentiel: {
          type: Type.NUMBER,
          description: 'Nouveau montant potentiel en CFA.',
        },
        touchContact: {
          type: Type.BOOLEAN,
          description: 'Indique si un contact vient d’avoir lieu aujourd’hui.',
        },
      },
      required: ['leadName'],
    },
  },
  {
    name: 'update_order_status',
    description:
      'Fait avancer ou change le statut d’une commande boutique dans le suivi atelier (/orders et Kanban).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: {
          type: Type.NUMBER,
          description: 'Identifiant numérique de la commande si connu.',
        },
        orderNumber: {
          type: Type.STRING,
          description: 'Numéro de commande (ex: CMD-2026-101).',
        },
        customerName: {
          type: Type.STRING,
          description: 'Nom de la cliente associée à la commande si le numéro n’est pas précisé.',
        },
        status: {
          type: Type.STRING,
          description: 'Nouveau statut : en_preparation, retouche, expediee, livree ou annulee.',
        },
        notes: {
          type: Type.STRING,
          description: 'Note d’atelier ou commentaire de livraison optionnel.',
        },
      },
      required: ['status'],
    },
  },
  {
    name: 'create_meeting',
    description:
      'Planifie un rendez-vous client ou essayage showroom dans /meetings.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre du rendez-vous (ex: Essayage robe en lin).',
        },
        leadName: {
          type: Type.STRING,
          description: 'Nom du client ou prospect.',
        },
        date: {
          type: Type.STRING,
          description: 'Date du rendez-vous au format YYYY-MM-DD.',
        },
        start_time: {
          type: Type.STRING,
          description: 'Heure de début au format HH:MM (ex: 15:00).',
        },
        end_time: {
          type: Type.STRING,
          description: 'Heure de fin au format HH:MM (ex: 15:45).',
        },
        location: {
          type: Type.STRING,
          description: 'Lieu du rendez-vous (par défaut Showroom Ouaga 2000, Ouagadougou).',
        },
        type: {
          type: Type.STRING,
          description: 'Type de rendez-vous (ex: Essayage showroom, Appel vidéo, Livraison VIP).',
        },
        notes: {
          type: Type.STRING,
          description: 'Précisions utiles pour le rendez-vous.',
        },
      },
      required: ['title', 'date'],
    },
  },
  {
    name: 'create_note',
    description:
      'Enregistre une note mémo ou fiche client dans /notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Titre de la note.',
        },
        content: {
          type: Type.STRING,
          description: 'Contenu complet de la note.',
        },
        leadName: {
          type: Type.STRING,
          description: 'Nom du client ou prospect associé si pertinent.',
        },
        category: {
          type: Type.STRING,
          description: 'Catégorie : Vente, Collection, Rendez-vous, Atelier ou Interne.',
        },
        pinned: {
          type: Type.BOOLEAN,
          description: 'Épingler la note en haut.',
        },
      },
      required: ['title', 'content'],
    },
  },
]

export function normalizeText(value = '') {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function getScopedLeads(member, leads = []) {
  if (!member) return []
  if (isOwnerMember(member)) return leads
  return leads.filter((lead) => matchWorkerResponsable(lead.responsable, member))
}

function getScopedTasks(member, crmTasks = [], scopedLeads = []) {
  if (!member) return []
  if (isOwnerMember(member)) return crmTasks
  const scopedIds = new Set(scopedLeads.map((l) => Number(l.id)))
  return crmTasks.filter(
    (task) =>
      matchWorkerResponsable(task.assigned_to, member) ||
      (task.lead_id && scopedIds.has(Number(task.lead_id)))
  )
}

function getScopedOrders(member, orders = [], scopedLeads = []) {
  if (!member) return []
  if (isOwnerMember(member)) return orders
  const scopedIds = new Set(scopedLeads.map((l) => Number(l.id)))
  const scopedNames = new Set(scopedLeads.map((l) => normalizeText(l.nom)).filter(Boolean))
  return orders.filter(
    (order) =>
      (order.lead_id && scopedIds.has(Number(order.lead_id))) ||
      (!order.lead_id && scopedNames.has(normalizeText(order.customer_name)))
  )
}

function findLeadMatch(scopedLeads = [], { leadId, leadName } = {}) {
  if (leadId !== undefined && leadId !== null && leadId !== '') {
    const byId = scopedLeads.find((l) => Number(l.id) === Number(leadId))
    if (byId) return byId
  }
  const needle = normalizeText(leadName)
  if (!needle) return null
  const exact = scopedLeads.find((l) => normalizeText(l.nom) === needle)
  if (exact) return exact
  return (
    scopedLeads.find((l) => {
      const hay = normalizeText(l.nom)
      return hay.includes(needle) || needle.includes(hay)
    }) || null
  )
}

function findTaskMatch(scopedTasks = [], { taskId, taskTitle } = {}) {
  const pending = scopedTasks.filter((t) => t.status === 'pending')
  if (taskId !== undefined && taskId !== null && taskId !== '') {
    const byId = pending.find((t) => Number(t.id) === Number(taskId))
    if (byId) return byId
  }
  const needle = normalizeText(taskTitle)
  if (!needle) return null
  const exact = pending.find((t) => normalizeText(t.title) === needle)
  if (exact) return exact
  return (
    pending.find((t) => {
      const hay = normalizeText(`${t.title} ${t.lead_name || ''}`)
      return hay.includes(needle)
    }) || null
  )
}

function findOrderMatch(scopedOrders = [], { orderId, orderNumber, customerName } = {}) {
  if (orderId !== undefined && orderId !== null && orderId !== '') {
    const byId = scopedOrders.find((o) => Number(o.id) === Number(orderId))
    if (byId) return byId
  }
  const numNeedle = normalizeText(orderNumber)
  if (numNeedle) {
    const byNum = scopedOrders.find(
      (o) => normalizeText(o.order_number) === numNeedle || normalizeText(o.order_number).includes(numNeedle)
    )
    if (byNum) return byNum
  }
  const custNeedle = normalizeText(customerName)
  if (custNeedle) {
    const matches = scopedOrders.filter((o) => normalizeText(o.customer_name).includes(custNeedle))
    if (matches.length > 0) {
      return matches.find((o) => o.status !== 'livree' && o.status !== 'annulee') || matches[0]
    }
  }
  return null
}

function findWorkerMatch(workers = [], assignedTo = '', fallbackMember = null) {
  const needle = normalizeText(assignedTo)
  if (needle) {
    const found = workers.find((w) =>
      [w.id, w.shortName, w.firstName, w.name].some((v) => normalizeText(v) === needle || normalizeText(v).includes(needle))
    )
    if (found) return found
  }
  return fallbackMember || null
}

export function normalizeDueDateIso(rawDueAt, nowMs = Date.now()) {
  if (rawDueAt) {
    const parsed = new Date(rawDueAt)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString()
    }
  }
  const fallback = new Date(nowMs + 86400000)
  fallback.setHours(10, 0, 0, 0)
  return fallback.toISOString()
}

function formatDateTimeFr(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso || '—')
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDateOnlyFr(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(`${dateStr}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function normalizeSourceValue(raw = '') {
  const norm = normalizeText(raw)
  if (VALID_SOURCE_VALUES.includes(norm)) return norm
  if (norm.includes('insta')) return 'instagram_reels'
  if (norm.includes('tik')) return 'tiktok_reels'
  if (norm.includes('face') || norm.includes('meta') || norm.includes('pub')) return 'facebook_ads'
  if (norm.includes('bout') || norm.includes('showroom')) return 'boutique'
  return 'whatsapp'
}

export function normalizeStageValue(raw = '') {
  const norm = normalizeText(raw)
  if (VALID_STAGE_VALUES.includes(norm)) return norm
  if (norm.includes('gagn') || norm.includes('clos') || norm.includes('vendu')) return 'gagne'
  if (norm.includes('perd') || norm.includes('annul')) return 'perdu'
  if (norm.includes('attent')) return 'commande_en_attente'
  if (norm.includes('confirm')) return 'commande_a_confirmer'
  if (norm.includes('discuss') || norm.includes('echang')) return 'discussion'
  if (norm.includes('contact')) return 'a_contacter'
  if (norm.includes('nouv')) return 'nouveau'
  return ''
}

export function normalizeOrderStatusValue(raw = '') {
  const norm = normalizeText(raw)
  if (VALID_ORDER_STATUS_VALUES.includes(norm)) return norm
  if (norm.includes('retouch') || norm.includes('atelier')) return 'retouche'
  if (norm.includes('exped') || norm.includes('envoi') || norm.includes('cours')) return 'expediee'
  if (norm.includes('livr') || norm.includes('termin')) return 'livree'
  if (norm.includes('annul')) return 'annulee'
  if (norm.includes('prep')) return 'en_preparation'
  return ''
}

export function resolveAndStageAction({
  functionCall,
  member,
  leads = [],
  crmTasks = [],
  orders = [],
  workers = [],
  nowMs = Date.now(),
  index = 0,
} = {}) {
  const name = String(functionCall?.name || '').trim()
  const rawArgs = functionCall?.args && typeof functionCall.args === 'object' ? functionCall.args : {}
  const id = `act-${nowMs}-${index}-${Math.random().toString(36).slice(2, 6)}`
  const isOwner = isOwnerMember(member)
  const scopedLeads = getScopedLeads(member, leads)
  const scopedTasks = getScopedTasks(member, crmTasks, scopedLeads)
  const scopedOrders = getScopedOrders(member, orders, scopedLeads)

  const makeInvalid = ({ categoryLabel, title, summary, validationError, targetRoute = '/' }) => ({
    id,
    toolName: name,
    categoryLabel,
    title,
    summary,
    details: [],
    args: rawArgs,
    targetRoute,
    targetLabel: '',
    status: 'pending',
    valid: false,
    validationError,
    resultSummary: '',
    executedAt: null,
  })

  if (name === 'create_crm_task') {
    if (!memberHasPermission(member, 'tasks')) {
      return makeInvalid({
        categoryLabel: 'Tâche & relance',
        title: rawArgs.title || 'Nouvelle tâche',
        summary: 'Création de tâche non autorisée pour ce profil.',
        validationError: 'Votre rôle n’inclut pas l’accès au module Relances & tâches.',
        targetRoute: '/tasks',
      })
    }

    const title = String(rawArgs.title || '').trim().slice(0, 200)
    if (!title) {
      return makeInvalid({
        categoryLabel: 'Tâche & relance',
        title: 'Nouvelle tâche',
        summary: 'Titre de tâche manquant.',
        validationError: 'Précisez un titre clair pour créer la tâche.',
        targetRoute: '/tasks',
      })
    }

    const dueAt = normalizeDueDateIso(rawArgs.dueAt, nowMs)
    const matchedLead = rawArgs.leadName ? findLeadMatch(scopedLeads, { leadName: rawArgs.leadName }) : null
    if (rawArgs.leadName && !matchedLead && !isOwner) {
      const existsOutsideScope = leads.some((l) => normalizeText(l.nom).includes(normalizeText(rawArgs.leadName)))
      if (existsOutsideScope) {
        return makeInvalid({
          categoryLabel: 'Tâche & relance',
          title,
          summary: `Dossier « ${rawArgs.leadName} » hors de votre espace.`,
          validationError: 'Vous ne pouvez lier une tâche qu’à vos propres dossiers clients.',
          targetRoute: '/tasks',
        })
      }
    }

    const assignedWorker = isOwner
      ? findWorkerMatch(workers, rawArgs.assignedTo, member)
      : member
    const assignedTo = assignedWorker?.firstName || assignedWorker?.shortName || member?.firstName || member?.shortName || ''
    const priority = ['low', 'normal', 'high'].includes(rawArgs.priority) ? rawArgs.priority : 'normal'
    const kind = ['task', 'followup'].includes(rawArgs.kind)
      ? rawArgs.kind
      : matchedLead || rawArgs.channel === 'whatsapp' || rawArgs.channel === 'call'
        ? 'followup'
        : 'task'
    const channel = ['whatsapp', 'call', 'other'].includes(rawArgs.channel) ? rawArgs.channel : 'other'
    const description = String(rawArgs.description || '').trim()

    const details = [
      { label: 'Échéance', value: formatDateTimeFr(dueAt) },
      { label: 'Responsable', value: assignedTo || 'Équipe' },
    ]
    if (matchedLead) details.push({ label: 'Client lié', value: matchedLead.nom })
    if (priority === 'high') details.push({ label: 'Priorité', value: 'Haute' })
    if (channel !== 'other') details.push({ label: 'Canal', value: channel === 'whatsapp' ? 'WhatsApp' : 'Appel' })

    return {
      id,
      toolName: name,
      categoryLabel: kind === 'followup' ? 'Relance client' : 'Tâche atelier & CRM',
      title,
      summary: `${matchedLead ? `${matchedLead.nom} · ` : ''}${formatDateTimeFr(dueAt)}`,
      details,
      args: {
        title,
        dueAt,
        assignedTo,
        priority,
        kind,
        channel,
        leadId: matchedLead ? matchedLead.id : null,
        leadName: matchedLead ? matchedLead.nom : '',
        description,
      },
      targetRoute: '/tasks',
      targetLabel: 'Voir dans Relances & tâches',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  if (name === 'complete_crm_task') {
    if (!memberHasPermission(member, 'tasks')) {
      return makeInvalid({
        categoryLabel: 'Tâche & relance',
        title: rawArgs.taskTitle || 'Clôturer une tâche',
        summary: 'Action non autorisée pour ce profil.',
        validationError: 'Votre rôle n’inclut pas l’accès au module Relances & tâches.',
        targetRoute: '/tasks',
      })
    }

    const matchedTask = findTaskMatch(scopedTasks, { taskId: rawArgs.taskId, taskTitle: rawArgs.taskTitle })
    if (!matchedTask) {
      return makeInvalid({
        categoryLabel: 'Tâche & relance',
        title: rawArgs.taskTitle || 'Clôturer une tâche',
        summary: 'Tâche introuvable dans votre liste active.',
        validationError: `Aucune tâche en attente ne correspond à « ${rawArgs.taskTitle || rawArgs.taskId || ''} ».`,
        targetRoute: '/tasks',
      })
    }

    return {
      id,
      toolName: name,
      categoryLabel: 'Clôture de tâche',
      title: matchedTask.title,
      summary: `Marquer comme terminée · ${matchedTask.assigned_to || 'Équipe'}`,
      details: [
        { label: 'Échéance prévue', value: formatDateTimeFr(matchedTask.due_at) },
        ...(matchedTask.lead_name ? [{ label: 'Client', value: matchedTask.lead_name }] : []),
      ],
      args: {
        taskId: matchedTask.id,
        title: matchedTask.title,
      },
      targetRoute: '/tasks',
      targetLabel: 'Voir dans Relances & tâches',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  if (name === 'create_lead') {
    if (!memberHasPermission(member, 'leads')) {
      return makeInvalid({
        categoryLabel: 'Nouveau prospect',
        title: rawArgs.nom || 'Nouveau prospect',
        summary: 'Création de prospect non autorisée.',
        validationError: 'Votre rôle n’inclut pas la gestion des prospects.',
        targetRoute: '/leads',
      })
    }

    const nom = String(rawArgs.nom || '').trim()
    const telephone = String(rawArgs.telephone || '').trim()
    const email = String(rawArgs.email || '').trim()
    if (!nom) {
      return makeInvalid({
        categoryLabel: 'Nouveau prospect',
        title: 'Prospect sans nom',
        summary: 'Nom du prospect requis.',
        validationError: 'Précisez le nom du prospect.',
        targetRoute: '/leads',
      })
    }
    if (!telephone && !email) {
      return makeInvalid({
        categoryLabel: 'Nouveau prospect',
        title: nom,
        summary: 'Téléphone ou e-mail manquant.',
        validationError: 'Un numéro de téléphone ou un e-mail est requis pour enregistrer ce prospect.',
        targetRoute: '/leads',
      })
    }

    const source = normalizeSourceValue(rawArgs.source)
    const statut = normalizeStageValue(rawArgs.statut) || 'nouveau'
    const montantPotentiel = Math.max(0, Number(rawArgs.montant_potentiel) || 0)
    const responsable = member?.space === 'proprietaire' && rawArgs.responsable
      ? String(rawArgs.responsable).trim()
      : member?.firstName || member?.shortName || 'MARYLINE'

    const details = [
      { label: 'Contact', value: telephone || email },
      { label: 'Étape', value: getStageMeta(statut).label },
    ]
    if (montantPotentiel > 0) details.push({ label: 'Montant', value: formatCfa(montantPotentiel) })
    if (rawArgs.produit) details.push({ label: 'Article', value: String(rawArgs.produit).trim() })

    return {
      id,
      toolName: name,
      categoryLabel: 'Nouveau prospect',
      title: nom,
      summary: `${rawArgs.produit ? `${rawArgs.produit} · ` : ''}${montantPotentiel > 0 ? formatCfa(montantPotentiel) : telephone || email}`,
      details,
      args: {
        nom,
        telephone,
        email,
        source,
        statut,
        montant_potentiel: montantPotentiel,
        produit: String(rawArgs.produit || '').trim(),
        variante: String(rawArgs.variante || '').trim(),
        ville: String(rawArgs.ville || '').trim(),
        pays: String(rawArgs.pays || '').trim(),
        prochaine_action: String(rawArgs.prochaine_action || '').trim(),
        responsable,
      },
      targetRoute: '/leads',
      targetLabel: 'Voir dans Prospects',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  if (name === 'update_lead_status') {
    if (!memberHasPermission(member, 'leads')) {
      return makeInvalid({
        categoryLabel: 'Mise à jour prospect',
        title: rawArgs.leadName || 'Dossier prospect',
        summary: 'Modification non autorisée.',
        validationError: 'Votre rôle n’inclut pas la gestion des prospects.',
        targetRoute: '/leads',
      })
    }

    const matchedLead = findLeadMatch(scopedLeads, { leadId: rawArgs.leadId, leadName: rawArgs.leadName })
    if (!matchedLead) {
      return makeInvalid({
        categoryLabel: 'Mise à jour prospect',
        title: rawArgs.leadName || 'Prospect introuvable',
        summary: 'Dossier non trouvé dans votre périmètre.',
        validationError: `Aucun dossier accessible ne correspond à « ${rawArgs.leadName || rawArgs.leadId || ''} ».`,
        targetRoute: '/leads',
      })
    }

    const nextStage = rawArgs.statut ? normalizeStageValue(rawArgs.statut) : ''
    const updates = {}
    const details = []
    if (nextStage && VALID_STAGE_VALUES.includes(nextStage)) {
      updates.statut = nextStage
      details.push({
        label: 'Étape',
        value: `${getStageMeta(matchedLead.statut).label} → ${getStageMeta(nextStage).label}`,
      })
    }
    if (rawArgs.prochaine_action) {
      updates.prochaine_action = String(rawArgs.prochaine_action).trim()
      details.push({ label: 'Prochaine action', value: updates.prochaine_action })
    }
    if (rawArgs.montant_potentiel !== undefined && Number(rawArgs.montant_potentiel) >= 0) {
      updates.montant_potentiel = Number(rawArgs.montant_potentiel)
      details.push({ label: 'Montant', value: formatCfa(updates.montant_potentiel) })
    }
    if (rawArgs.touchContact || Object.keys(updates).length === 0) {
      updates.touchContact = true
      details.push({ label: 'Contact', value: 'Relance enregistrée aujourd’hui' })
    }

    return {
      id,
      toolName: name,
      categoryLabel: 'Mise à jour prospect',
      title: matchedLead.nom || `Dossier #${matchedLead.id}`,
      summary: details.map((d) => `${d.label}: ${d.value}`).join(' · '),
      details,
      args: {
        leadId: matchedLead.id,
        leadName: matchedLead.nom,
        updates,
      },
      targetRoute: '/leads',
      targetLabel: 'Voir dans Prospects',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  if (name === 'update_order_status') {
    if (!memberHasPermission(member, 'orders')) {
      return makeInvalid({
        categoryLabel: 'Suivi commande',
        title: rawArgs.orderNumber || rawArgs.customerName || 'Commande',
        summary: 'Modification commande non autorisée.',
        validationError: 'Votre rôle n’inclut pas la gestion des commandes.',
        targetRoute: '/orders',
      })
    }

    const matchedOrder = findOrderMatch(scopedOrders, {
      orderId: rawArgs.orderId,
      orderNumber: rawArgs.orderNumber,
      customerName: rawArgs.customerName,
    })
    const nextStatus = normalizeOrderStatusValue(rawArgs.status)
    if (!matchedOrder) {
      return makeInvalid({
        categoryLabel: 'Suivi commande',
        title: rawArgs.orderNumber || rawArgs.customerName || 'Commande introuvable',
        summary: 'Commande introuvable dans votre espace.',
        validationError: `Aucune commande accessible ne correspond à « ${rawArgs.orderNumber || rawArgs.customerName || rawArgs.orderId || ''} ».`,
        targetRoute: '/orders',
      })
    }
    if (!nextStatus) {
      return makeInvalid({
        categoryLabel: 'Suivi commande',
        title: matchedOrder.order_number,
        summary: 'Statut cible invalide.',
        validationError: 'Précisez un statut valide : en_preparation, retouche, expediee, livree ou annulee.',
        targetRoute: '/orders',
      })
    }

    const currentMeta = getOrderStatusMeta(matchedOrder.status)
    const nextMeta = getOrderStatusMeta(nextStatus)
    const details = [
      { label: 'Cliente', value: matchedOrder.customer_name },
      { label: 'Statut', value: `${currentMeta.label} → ${nextMeta.label}` },
      { label: 'Montant', value: formatCfa(matchedOrder.total) },
    ]
    if (rawArgs.notes) details.push({ label: 'Note', value: String(rawArgs.notes).trim() })

    return {
      id,
      toolName: name,
      categoryLabel: 'Mise à jour commande',
      title: `${matchedOrder.order_number} · ${matchedOrder.customer_name}`,
      summary: `${currentMeta.label} → ${nextMeta.label}`,
      details,
      args: {
        orderId: matchedOrder.id,
        orderNumber: matchedOrder.order_number,
        status: nextStatus,
        notes: rawArgs.notes ? String(rawArgs.notes).trim() : undefined,
      },
      targetRoute: '/orders',
      targetLabel: 'Voir dans Suivi commandes',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  if (name === 'create_meeting') {
    if (!memberHasPermission(member, 'meetings')) {
      return makeInvalid({
        categoryLabel: 'Rendez-vous',
        title: rawArgs.title || 'Nouveau rendez-vous',
        summary: 'Planification de rendez-vous non autorisée.',
        validationError: 'Votre rôle n’inclut pas l’accès aux réunions.',
        targetRoute: '/meetings',
      })
    }

    const title = String(rawArgs.title || '').trim()
    const date = String(rawArgs.date || '').trim()
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return makeInvalid({
        categoryLabel: 'Rendez-vous',
        title: title || 'Nouveau rendez-vous',
        summary: 'Titre ou date YYYY-MM-DD invalide.',
        validationError: 'Précisez un titre et une date valide pour le rendez-vous.',
        targetRoute: '/meetings',
      })
    }

    const matchedLead = rawArgs.leadName ? findLeadMatch(scopedLeads, { leadName: rawArgs.leadName }) : null
    const startTime = /^\d{2}:\d{2}$/.test(String(rawArgs.start_time || '')) ? rawArgs.start_time : '15:00'
    const endTime = /^\d{2}:\d{2}$/.test(String(rawArgs.end_time || '')) ? rawArgs.end_time : '15:45'
    const location = String(rawArgs.location || '').trim() || 'Showroom Ouaga 2000, Ouagadougou'
    const type = String(rawArgs.type || '').trim() || 'Essayage showroom'
    const owner = member?.firstName || member?.shortName || 'MARYLINE'

    return {
      id,
      toolName: name,
      categoryLabel: 'Rendez-vous showroom',
      title,
      summary: `${formatDateOnlyFr(date)} · ${startTime}–${endTime}${matchedLead ? ` · ${matchedLead.nom}` : ''}`,
      details: [
        { label: 'Date', value: `${formatDateOnlyFr(date)} (${startTime} – ${endTime})` },
        { label: 'Lieu', value: location },
        ...(matchedLead ? [{ label: 'Cliente', value: matchedLead.nom }] : []),
      ],
      args: {
        title,
        lead_id: matchedLead ? matchedLead.id : null,
        lead_name: matchedLead ? matchedLead.nom : String(rawArgs.leadName || '').trim(),
        date,
        start_time: startTime,
        end_time: endTime,
        location,
        type,
        owner,
        notes: String(rawArgs.notes || '').trim(),
      },
      targetRoute: '/meetings',
      targetLabel: 'Voir dans Réunions',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  if (name === 'create_note') {
    const title = String(rawArgs.title || '').trim()
    const content = String(rawArgs.content || '').trim()
    if (!title || !content) {
      return makeInvalid({
        categoryLabel: 'Note CRM',
        title: title || 'Nouvelle note',
        summary: 'Titre ou contenu manquant.',
        validationError: 'Précisez le titre et le contenu de la note.',
        targetRoute: '/notes',
      })
    }

    const matchedLead = rawArgs.leadName ? findLeadMatch(scopedLeads, { leadName: rawArgs.leadName }) : null
    const author = member?.firstName || member?.shortName || 'MARYLINE'
    const category = String(rawArgs.category || '').trim() || 'Vente'

    return {
      id,
      toolName: name,
      categoryLabel: 'Note CRM',
      title,
      summary: `${category}${matchedLead ? ` · ${matchedLead.nom}` : ''}`,
      details: [
        { label: 'Catégorie', value: category },
        ...(matchedLead ? [{ label: 'Client lié', value: matchedLead.nom }] : []),
        { label: 'Aperçu', value: content.slice(0, 90) + (content.length > 90 ? '…' : '') },
      ],
      args: {
        title,
        content,
        category,
        lead_id: matchedLead ? matchedLead.id : null,
        lead_name: matchedLead ? matchedLead.nom : String(rawArgs.leadName || '').trim(),
        author,
        pinned: Boolean(rawArgs.pinned),
      },
      targetRoute: '/notes',
      targetLabel: 'Voir dans Notes',
      status: 'pending',
      valid: true,
      validationError: '',
      resultSummary: '',
      executedAt: null,
    }
  }

  return makeInvalid({
    categoryLabel: 'Action CRM',
    title: name || 'Action inconnue',
    summary: 'Outil non pris en charge.',
    validationError: `L’outil « ${name} » n’est pas reconnu.`,
  })
}

function extractFrenchDateTime(text, nowMs = Date.now()) {
  const norm = normalizeText(text)
  const base = new Date(nowMs)
  let dayOffset = 1
  if (/\baujourd[' ]?hui\b/.test(norm)) dayOffset = 0
  else if (/\bapres[- ]demain\b/.test(norm)) dayOffset = 2
  else if (/\bdemain\b/.test(norm)) dayOffset = 1

  const isoMatch = norm.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  const target = new Date(base.getTime() + dayOffset * 86400000)
  if (isoMatch) {
    const parsedIso = new Date(`${isoMatch[1]}T10:00:00`)
    if (!Number.isNaN(parsedIso.getTime())) {
      target.setTime(parsedIso.getTime())
    }
  }

  const timeMatch = norm.match(/\b(?:a\s*)?(\d{1,2})\s*[h:]\s*(\d{2})?\b/)
  const hour = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 10
  const minute = timeMatch && timeMatch[2] ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0
  target.setHours(hour, minute, 0, 0)

  const pad = (n) => String(n).padStart(2, '0')
  return {
    dueAt: target.toISOString(),
    date: `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`,
    time: `${pad(hour)}:${pad(minute)}`,
  }
}

export function parseExplicitActionCommand({
  query = '',
  member = null,
  leads = [],
  orders = [],
  nowMs = Date.now(),
} = {}) {
  const raw = String(query || '').trim()
  const norm = normalizeText(raw)
  if (!raw) return []

  const scopedLeads = getScopedLeads(member, leads)
  const matchedLead = scopedLeads.find((l) => {
    const n = normalizeText(l.nom)
    return n && norm.includes(n)
  }) || scopedLeads.find((l) => {
    const first = normalizeText(l.nom).split(' ')[0]
    return first && first.length >= 4 && new RegExp(`\\b${first}\\b`).test(norm)
  })

  // 1. Update order status: "Passe la commande CMD-2026-101 en retouche atelier"
  const orderCodeMatch = raw.match(/\b(CMD-\d{4}-\d+)\b/i)
  if (/\bcommande\b/.test(norm) && /\b(passe|mets|met|change|statut|passez|marque)\b/.test(norm)) {
    const nextStatus = normalizeOrderStatusValue(norm)
    if (nextStatus) {
      return [
        {
          id: `local-order-${nowMs}`,
          name: 'update_order_status',
          args: {
            orderNumber: orderCodeMatch ? orderCodeMatch[1].toUpperCase() : '',
            customerName: !orderCodeMatch && matchedLead ? matchedLead.nom : '',
            status: nextStatus,
          },
        },
      ]
    }
  }

  // 2. Create CRM task: "Crée une tâche ..." / "Planifie une relance ..." / "Rappelle-moi de ..."
  if (/\b(cree|creer|ajoute|ajouter|planifie|planifier|programme|programmer|rappelle|rappeler)\b/.test(norm) && /\b(tache|relance|rappel|rappelle)\b/.test(norm)) {
    const dt = extractFrenchDateTime(raw, nowMs)
    const stripped = raw
      .replace(/^(?:cr[eé]e[rz]?|ajoute[rz]?|planifie[rz]?|programme[rz]?)\s+(?:une?\s+)?(?:t[âa]che|relance|rappel)\s*(?:de|pour|:|-)?\s*/i, '')
      .replace(/^rappelle[- ]moi\s*(?:de|d['’])?\s*/i, '')
      .replace(/\b(?:apr[eè]s[- ]demain|demain|aujourd['’]?hui)\s*(?:[àa]\s*\d{1,2}\s*[h:]\s*\d{0,2})?/gi, '')
      .replace(/\b(?:le\s+)?20\d{2}-\d{2}-\d{2}\s*(?:[àa]\s*\d{1,2}\s*[h:]\s*\d{0,2})?/gi, '')
      .replace(/\s+[àa]\s+\d{1,2}\s*[h:]\s*\d{0,2}\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/[\s,:-]+$/, '')
      .trim()
    const title = stripped || (matchedLead ? `Relancer ${matchedLead.nom}` : 'Suivi client CRM')
    return [
      {
        id: `local-task-${nowMs}`,
        name: 'create_crm_task',
        args: {
          title: title.charAt(0).toUpperCase() + title.slice(1),
          dueAt: dt.dueAt,
          leadName: matchedLead?.nom || '',
          kind: /\brelance\b/.test(norm) ? 'followup' : 'task',
          channel: /\bwhatsapp\b/.test(norm) ? 'whatsapp' : /\bappel\b/.test(norm) ? 'call' : 'other',
          priority: /\burgent|prioritaire|haute\b/.test(norm) ? 'high' : 'normal',
        },
      },
    ]
  }

  // 3. Create meeting: "Planifie un rendez-vous ..." / "Crée un essayage ..."
  if (/\b(cree|creer|ajoute|ajouter|planifie|planifier|programme|programmer)\b/.test(norm) && /\b(rendez[- ]vous|rdv|essayage|reunion)\b/.test(norm)) {
    const dt = extractFrenchDateTime(raw, nowMs)
    const cleanTitle = raw
      .replace(/^(?:cr[eé]e[rz]?|ajoute[rz]?|planifie[rz]?|programme[rz]?)\s+(?:un?\s+)?(?:rendez[- ]vous|rdv|essayage|r[eé]union)\s*(?:avec|pour|:|-)?\s*/i, '')
      .trim()
    const endHour = Math.min(23, Number(dt.time.slice(0, 2)) + 1)
    const endTime = `${String(endHour).padStart(2, '0')}:${dt.time.slice(3, 5)}`
    return [
      {
        id: `local-meeting-${nowMs}`,
        name: 'create_meeting',
        args: {
          title: cleanTitle || (matchedLead ? `Essayage · ${matchedLead.nom}` : 'Rendez-vous showroom'),
          leadName: matchedLead?.nom || '',
          date: dt.date,
          start_time: dt.time,
          end_time: endTime,
        },
      },
    ]
  }

  // 4. Create lead: "Ajoute un prospect Nom +221..."
  if (/\b(cree|creer|ajoute|ajouter|enregistre|enregistrer)\b/.test(norm) && /\b(prospect|client|cliente|lead)\b/.test(norm)) {
    const phoneMatch = raw.match(/(\+?\d[\d\s.-]{6,}\d)/)
    const emailMatch = raw.match(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/)
    const amountMatch = raw.match(/(\d[\d\s.,]*)\s*(?:cfa|f\s*cfa|fcfa)\b/i)
    const amount = amountMatch ? Number(amountMatch[1].replace(/[^\d]/g, '')) || 0 : 0
    const nameMatch = raw.match(/(?:prospect|client|cliente|lead)\s+([A-ZÀ-ÖØ-Ý][A-Za-zÀ-ÖØ-öø-ÿ'-]+(?:\s+[A-ZÀ-ÖØ-Ý][A-Za-zÀ-ÖØ-öø-ÿ'-]+)?)/)
    const nom = nameMatch ? nameMatch[1].trim() : ''
    if (nom) {
      return [
        {
          id: `local-lead-${nowMs}`,
          name: 'create_lead',
          args: {
            nom,
            telephone: phoneMatch ? phoneMatch[1].trim() : '',
            email: emailMatch ? emailMatch[0].trim() : '',
            montant_potentiel: amount,
            source: normalizeSourceValue(norm),
          },
        },
      ]
    }
  }

  // 5. Create note: "Ajoute une note ..." / "Note : ..."
  if (/^(?:cr[eé]e[rz]?|ajoute[rz]?|enregistre[rz]?)\s+(?:une?\s+)?note\b/i.test(raw) || /^note\s*:/i.test(raw)) {
    const body = raw
      .replace(/^(?:cr[eé]e[rz]?|ajoute[rz]?|enregistre[rz]?)\s+(?:une?\s+)?note\s*(?:sur|pour|:|-)?\s*/i, '')
      .replace(/^note\s*:\s*/i, '')
      .trim()
    if (body) {
      return [
        {
          id: `local-note-${nowMs}`,
          name: 'create_note',
          args: {
            title: matchedLead ? `Note · ${matchedLead.nom}` : body.slice(0, 48),
            content: body,
            leadName: matchedLead?.nom || '',
            category: matchedLead ? 'Vente' : 'Interne',
          },
        },
      ]
    }
  }

  return []
}
