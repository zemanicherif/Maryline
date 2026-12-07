import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AI_CRM_FUNCTION_DECLARATIONS,
  parseExplicitActionCommand,
  resolveAndStageAction,
} from './ai-actions.js'

const NOW = Date.parse('2026-12-06T12:00:00Z')

const ownerMember = {
  id: 'maryline',
  firstName: 'Maryline',
  shortName: 'Maryline',
  name: 'Maryline Diop',
  space: 'proprietaire',
  permissions: ['mentor', 'leads', 'customers', 'tasks', 'orders', 'products', 'inbox', 'messages', 'meetings', 'dashboard'],
}

const agentMember = {
  id: 'fatou',
  firstName: 'Fatou',
  shortName: 'Fatou',
  name: 'Fatou Sow',
  space: 'commercial',
  permissions: ['mentor', 'leads', 'tasks', 'meetings'],
}

const sampleLeads = [
  { id: 1, nom: 'Aminata Diallo', telephone: '+221 77 000 00 01', statut: 'discussion', responsable: 'Fatou', montant_potentiel: 45000 },
  { id: 2, nom: 'Yasmin Ba', telephone: '+221 77 000 00 08', statut: 'commande_a_confirmer', responsable: 'Aïcha', montant_potentiel: 54000 },
]

const sampleTasks = [
  { id: 10, title: 'Rappeler Aminata pour taille M', status: 'pending', due_at: '2026-12-07T10:00:00Z', assigned_to: 'Fatou', lead_id: 1, lead_name: 'Aminata Diallo' },
  { id: 11, title: 'Confirmer Yasmin Ba', status: 'pending', due_at: '2026-12-07T11:00:00Z', assigned_to: 'Aïcha', lead_id: 2, lead_name: 'Yasmin Ba' },
]

const sampleOrders = [
  { id: 5, order_number: 'CMD-2026-101', customer_name: 'Aminata Diallo', lead_id: 1, status: 'en_preparation', total: 45000 },
  { id: 6, order_number: 'CMD-2026-102', customer_name: 'Yasmin Ba', lead_id: 2, status: 'retouche', total: 54000 },
]

test('Gemini function declarations expose all executive CRM tools cleanly', () => {
  const names = AI_CRM_FUNCTION_DECLARATIONS.map((fn) => fn.name)
  assert.deepEqual(names, [
    'create_crm_task',
    'complete_crm_task',
    'create_lead',
    'update_lead_status',
    'update_order_status',
    'create_meeting',
    'create_note',
  ])
})

test('resolveAndStageAction stages task with matched lead and enforces agent isolation', () => {
  const staged = resolveAndStageAction({
    functionCall: {
      name: 'create_crm_task',
      args: {
        title: 'Relancer Aminata',
        dueAt: '2026-12-07T10:00:00Z',
        leadName: 'Aminata',
        channel: 'whatsapp',
        priority: 'high',
      },
    },
    member: agentMember,
    leads: sampleLeads,
    crmTasks: sampleTasks,
    orders: sampleOrders,
    nowMs: NOW,
  })

  assert.equal(staged.valid, true)
  assert.equal(staged.args.leadId, 1)
  assert.equal(staged.args.leadName, 'Aminata Diallo')
  assert.equal(staged.args.assignedTo, 'Fatou')
  assert.equal(staged.targetRoute, '/tasks')

  const forbiddenLeadTask = resolveAndStageAction({
    functionCall: {
      name: 'create_crm_task',
      args: {
        title: 'Relancer Yasmin',
        dueAt: '2026-12-07T10:00:00Z',
        leadName: 'Yasmin Ba',
      },
    },
    member: agentMember,
    leads: sampleLeads,
    nowMs: NOW,
  })
  assert.equal(forbiddenLeadTask.valid, false)
})

test('resolveAndStageAction enforces RBAC permission on orders and requires phone/email for new leads', () => {
  const deniedOrder = resolveAndStageAction({
    functionCall: {
      name: 'update_order_status',
      args: { orderNumber: 'CMD-2026-101', status: 'retouche' },
    },
    member: agentMember, // agentMember lacks 'orders' permission
    leads: sampleLeads,
    orders: sampleOrders,
    nowMs: NOW,
  })
  assert.equal(deniedOrder.valid, false)

  const ownerOrder = resolveAndStageAction({
    functionCall: {
      name: 'update_order_status',
      args: { orderNumber: 'CMD-2026-102', status: 'expediee', notes: 'Prêt pour DHL' },
    },
    member: ownerMember,
    leads: sampleLeads,
    orders: sampleOrders,
    nowMs: NOW,
  })
  assert.equal(ownerOrder.valid, true)
  assert.equal(ownerOrder.args.orderId, 6)
  assert.equal(ownerOrder.args.status, 'expediee')

  const missingContactLead = resolveAndStageAction({
    functionCall: {
      name: 'create_lead',
      args: { nom: 'Ndeye Sarr', montant_potentiel: 60000 },
    },
    member: ownerMember,
    leads: sampleLeads,
    nowMs: NOW,
  })
  assert.equal(missingContactLead.valid, false)

  const validLead = resolveAndStageAction({
    functionCall: {
      name: 'create_lead',
      args: { nom: 'Ndeye Sarr', telephone: '+221 77 555 44 33', montant_potentiel: 60000, produit: 'Robe en lin' },
    },
    member: ownerMember,
    leads: sampleLeads,
    nowMs: NOW,
  })
  assert.equal(validLead.valid, true)
  assert.equal(validLead.args.source, 'whatsapp')
  assert.equal(validLead.targetRoute, '/leads')
})

test('parseExplicitActionCommand parses French CRM task, order, lead, meeting, and note commands', () => {
  const taskCalls = parseExplicitActionCommand({
    query: 'Crée une tâche de relance WhatsApp pour Aminata demain à 10h30',
    member: ownerMember,
    leads: sampleLeads,
    orders: sampleOrders,
    nowMs: NOW,
  })
  assert.equal(taskCalls.length, 1)
  assert.equal(taskCalls[0].name, 'create_crm_task')
  assert.equal(taskCalls[0].args.leadName, 'Aminata Diallo')
  assert.equal(taskCalls[0].args.channel, 'whatsapp')
  assert.equal(taskCalls[0].args.title, 'Relance WhatsApp pour Aminata')

  const orderCalls = parseExplicitActionCommand({
    query: 'Passe la commande CMD-2026-101 en retouche atelier',
    member: ownerMember,
    leads: sampleLeads,
    orders: sampleOrders,
    nowMs: NOW,
  })
  assert.equal(orderCalls.length, 1)
  assert.equal(orderCalls[0].name, 'update_order_status')
  assert.equal(orderCalls[0].args.orderNumber, 'CMD-2026-101')
  assert.equal(orderCalls[0].args.status, 'retouche')

  const leadCalls = parseExplicitActionCommand({
    query: 'Ajoute un prospect Fatimata Diop +221 77 888 99 00 pour 75000 CFA',
    member: ownerMember,
    leads: sampleLeads,
    orders: sampleOrders,
    nowMs: NOW,
  })
  assert.equal(leadCalls.length, 1)
  assert.equal(leadCalls[0].name, 'create_lead')
  assert.equal(leadCalls[0].args.nom, 'Fatimata Diop')
  assert.equal(leadCalls[0].args.montant_potentiel, 75000)

  const noteCalls = parseExplicitActionCommand({
    query: 'Ajoute une note pour Aminata : Préfère le lin écru taille M',
    member: ownerMember,
    leads: sampleLeads,
    orders: sampleOrders,
    nowMs: NOW,
  })
  assert.equal(noteCalls.length, 1)
  assert.equal(noteCalls[0].name, 'create_note')
  assert.equal(noteCalls[0].args.leadName, 'Aminata Diallo')
})
