import {
  createCrmTask,
  createLead,
  createMeeting,
  createNote,
  getLeadById,
  getMentorThread,
  getOrders,
  getWorkerPublicById,
  updateCrmTaskStatus,
  updateLead,
  updateMentorMessageActions,
  updateOrder,
} from '../../../lib/database'
import { isOwnerMember, memberHasPermission } from '../../../lib/auth-session'
import { matchWorkerResponsable } from '../../../lib/ai-context'
import { formatCfa, getOrderStatusMeta, getStageMeta } from '../../../lib/crm-metrics'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

async function executeSingleAction(action, sessionMember) {
  if (!action || !action.valid) {
    throw new Error(action?.validationError || 'Cette action ne peut pas être exécutée.')
  }

  const isOwner = isOwnerMember(sessionMember)
  const { toolName, args = {} } = action

  if (toolName === 'create_crm_task') {
    if (!memberHasPermission(sessionMember, 'tasks')) {
      throw new Error('Votre rôle n’inclut pas l’accès aux tâches et relances.')
    }
    const created = await createCrmTask({
      title: args.title,
      description: args.description || '',
      dueAt: args.dueAt,
      assignedTo: isOwner ? (args.assignedTo || sessionMember.firstName || sessionMember.shortName) : (sessionMember.firstName || sessionMember.shortName),
      priority: args.priority || 'normal',
      kind: args.kind || 'task',
      channel: args.channel || 'other',
      leadId: args.leadId ?? null,
    })
    return {
      resultSummary: `Tâche #${created.id} créée (${created.title}).`,
      targetRoute: '/tasks',
    }
  }

  if (toolName === 'complete_crm_task') {
    if (!memberHasPermission(sessionMember, 'tasks')) {
      throw new Error('Votre rôle n’inclut pas l’accès aux tâches et relances.')
    }
    const updated = await updateCrmTaskStatus(args.taskId, 'done')
    if (!updated) throw new Error('Tâche introuvable ou déjà supprimée.')
    return {
      resultSummary: `Tâche « ${updated.title} » marquée comme terminée.`,
      targetRoute: '/tasks',
    }
  }

  if (toolName === 'create_lead') {
    if (!memberHasPermission(sessionMember, 'leads')) {
      throw new Error('Votre rôle n’inclut pas la gestion des prospects.')
    }
    const leadId = await createLead({
      ...args,
      responsable: isOwner
        ? (args.responsable || sessionMember.firstName || sessionMember.shortName || 'MARYLINE')
        : (sessionMember.firstName || sessionMember.shortName),
    })
    return {
      resultSummary: `Prospect « ${args.nom} » enregistré (dossier #${leadId}${args.montant_potentiel ? ` · ${formatCfa(args.montant_potentiel)}` : ''}).`,
      targetRoute: '/leads',
    }
  }

  if (toolName === 'update_lead_status') {
    if (!memberHasPermission(sessionMember, 'leads')) {
      throw new Error('Votre rôle n’inclut pas la gestion des prospects.')
    }
    const lead = await getLeadById(args.leadId)
    if (!lead) throw new Error('Prospect introuvable.')
    if (!isOwner && !matchWorkerResponsable(lead.responsable, sessionMember)) {
      throw new Error('Vous ne pouvez modifier que vos propres dossiers clients.')
    }
    await updateLead(args.leadId, args.updates || { touchContact: true })
    const stageText = args.updates?.statut ? ` → ${getStageMeta(args.updates.statut).label}` : ''
    return {
      resultSummary: `Dossier « ${lead.nom} » mis à jour${stageText}.`,
      targetRoute: '/leads',
    }
  }

  if (toolName === 'update_order_status') {
    if (!memberHasPermission(sessionMember, 'orders')) {
      throw new Error('Votre rôle n’inclut pas la gestion des commandes.')
    }
    const orders = await getOrders()
    const order = orders.find((o) => Number(o.id) === Number(args.orderId))
    if (!order) throw new Error('Commande introuvable.')
    if (!isOwner && order.lead_id) {
      const linkedLead = await getLeadById(order.lead_id)
      if (linkedLead && !matchWorkerResponsable(linkedLead.responsable, sessionMember)) {
        throw new Error('Cette commande appartient au dossier d’un autre membre.')
      }
    }
    const updates = { status: args.status }
    if (args.notes) updates.notes = args.notes
    const updated = await updateOrder(order.id, updates)
    return {
      resultSummary: `${updated.order_number} passée en « ${getOrderStatusMeta(updated.status).label} ».`,
      targetRoute: '/orders',
    }
  }

  if (toolName === 'create_meeting') {
    if (!memberHasPermission(sessionMember, 'meetings')) {
      throw new Error('Votre rôle n’inclut pas la gestion des réunions.')
    }
    const created = await createMeeting({
      ...args,
      owner: sessionMember.firstName || sessionMember.shortName || 'MARYLINE',
    })
    return {
      resultSummary: `Rendez-vous « ${created.title} » planifié le ${created.date} à ${created.start_time}.`,
      targetRoute: '/meetings',
    }
  }

  if (toolName === 'create_note') {
    const created = await createNote({
      ...args,
      author: sessionMember.firstName || sessionMember.shortName || 'MARYLINE',
    })
    return {
      resultSummary: `Note « ${created.title} » enregistrée.`,
      targetRoute: '/notes',
    }
  }

  throw new Error(`Outil non pris en charge : ${toolName}`)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  try {
    const sessionMemberId = getSessionMemberIdFromRequest(req)
    const sessionMember = sessionMemberId ? await getWorkerPublicById(sessionMemberId) : null
    if (!sessionMember) {
      return res.status(401).json({ error: 'Veuillez vous connecter avec votre code PIN personnel.' })
    }

    const { messageId, actionId, decision = 'confirm' } = req.body || {}
    if (!messageId) {
      return res.status(400).json({ error: 'Identifiant du message requis.' })
    }

    const thread = await getMentorThread(sessionMember.id)
    const targetMsg = thread.find((m) => m.id === messageId)
    if (!targetMsg || !Array.isArray(targetMsg.actions) || targetMsg.actions.length === 0) {
      return res.status(404).json({ error: 'Aucune action proposée trouvée sur ce message.' })
    }

    const nowIso = new Date().toISOString()
    const nextActions = targetMsg.actions.map((a) => ({ ...a }))

    if (decision === 'cancel') {
      let matched = false
      for (const action of nextActions) {
        if ((!actionId || action.id === actionId) && action.status === 'pending') {
          action.status = 'cancelled'
          action.executedAt = nowIso
          action.resultSummary = 'Action annulée.'
          matched = true
        }
      }
      if (!matched) {
        return res.status(400).json({ error: 'Cette action a déjà été traitée.' })
      }
      await updateMentorMessageActions(sessionMember.id, messageId, nextActions)
      return res.status(200).json({
        ok: true,
        messageId,
        actions: nextActions,
        refreshRequired: false,
      })
    }

    if (decision !== 'confirm' && decision !== 'confirm_all') {
      return res.status(400).json({ error: 'Décision invalide.' })
    }

    const targets = nextActions.filter(
      (a) => a.status === 'pending' && a.valid && (decision === 'confirm_all' || a.id === actionId)
    )
    if (targets.length === 0) {
      return res.status(400).json({ error: 'Aucune action valide en attente à exécuter.' })
    }

    for (const action of targets) {
      try {
        const outcome = await executeSingleAction(action, sessionMember)
        action.status = 'executed'
        action.executedAt = nowIso
        action.resultSummary = outcome.resultSummary
        action.targetRoute = outcome.targetRoute || action.targetRoute
      } catch (err) {
        action.status = 'error'
        action.executedAt = nowIso
        action.resultSummary = err.message || 'Erreur pendant l’exécution.'
      }
    }

    await updateMentorMessageActions(sessionMember.id, messageId, nextActions)
    return res.status(200).json({
      ok: true,
      messageId,
      actions: nextActions,
      refreshRequired: true,
    })
  } catch (error) {
    console.error('API AI Execute Action Error:', error)
    return res.status(500).json({
      error: error.message || 'Erreur lors de l’exécution de l’action CRM.',
    })
  }
}
