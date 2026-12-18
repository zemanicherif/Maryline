import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAgentSignedFollowUpMessage,
  computeWhatsAppRoutingSummary,
  filterWhatsAppConversations,
  findMatchingAgent,
  resolveOutboundSenderLabel,
  toPublicAgentSummary,
} from './whatsapp-routing.js'

const SAMPLE_AGENTS = [
  toPublicAgentSummary({
    id: 'maryline',
    firstName: 'Maryline',
    shortName: 'MARYLINE',
    name: 'Maryline Ouédraogo',
    role: 'Propriétaire',
    space: 'proprietaire',
    phone: '+226 70 11 22 33',
    pin: '9999',
  }),
  toPublicAgentSummary({
    id: 'fatou',
    firstName: 'Fatou',
    shortName: 'Fatou',
    name: 'Fatou Ndiaye',
    role: 'Conseillère Vente',
    space: 'agent',
    phone: '+226 76 44 55 66',
    pin: '1234',
  }),
  toPublicAgentSummary({
    id: 'aicha',
    firstName: 'Aïcha',
    shortName: 'Aïcha',
    name: 'Aïcha Koné',
    role: 'Conseillère Vente',
    space: 'agent',
    phone: '',
    pin: '4321',
  }),
]

const SAMPLE_CUSTOMERS = [
  {
    id: 'c1',
    name: 'Awa Traoré',
    phone_number: '2250700000011',
    assigned_agent_id: 'fatou',
    assigned_agent_name: 'Fatou Ndiaye',
  },
  {
    id: 'c2',
    name: 'Mariam Koné',
    phone_number: '2250700000022',
    assigned_agent_id: null,
    assigned_agent_name: null,
  },
  {
    id: 'c3',
    name: 'Sonia Kouassi',
    phone_number: '2250500000010',
    assigned_agent_id: 'maryline',
    assigned_agent_name: 'Maryline Ouédraogo',
  },
]

test('toPublicAgentSummary strips private credentials and normalizes WhatsApp digits', () => {
  const summary = SAMPLE_AGENTS[1]
  assert.equal(summary.id, 'fatou')
  assert.equal(summary.whatsappDigits, '22676445566')
  assert.equal('pin' in summary, false)
})

test('findMatchingAgent resolves accents and short names safely', () => {
  assert.equal(findMatchingAgent(SAMPLE_AGENTS, 'aicha')?.id, 'aicha')
  assert.equal(findMatchingAgent(SAMPLE_AGENTS, 'Aïcha')?.id, 'aicha')
  assert.equal(findMatchingAgent(SAMPLE_AGENTS, 'Fatou Ndiaye')?.id, 'fatou')
  assert.equal(findMatchingAgent(SAMPLE_AGENTS, 'inconnu'), null)
})

test('filterWhatsAppConversations supports all, mine, unassigned, specific agent, and search', () => {
  assert.equal(filterWhatsAppConversations(SAMPLE_CUSTOMERS, { filterMode: 'all' }).length, 3)
  assert.deepEqual(
    filterWhatsAppConversations(SAMPLE_CUSTOMERS, { filterMode: 'mine', currentMemberId: 'fatou' }).map((c) => c.id),
    ['c1']
  )
  assert.deepEqual(
    filterWhatsAppConversations(SAMPLE_CUSTOMERS, { filterMode: 'unassigned' }).map((c) => c.id),
    ['c2']
  )
  assert.deepEqual(
    filterWhatsAppConversations(SAMPLE_CUSTOMERS, { agentId: 'maryline' }).map((c) => c.id),
    ['c3']
  )
  assert.deepEqual(
    filterWhatsAppConversations(SAMPLE_CUSTOMERS, { search: 'Fatou' }).map((c) => c.id),
    ['c1']
  )
})

test('computeWhatsAppRoutingSummary computes counts per view and per agent', () => {
  const summary = computeWhatsAppRoutingSummary(SAMPLE_CUSTOMERS, SAMPLE_AGENTS, 'fatou')
  assert.equal(summary.total, 3)
  assert.equal(summary.mine, 1)
  assert.equal(summary.unassigned, 1)
  assert.equal(summary.assigned, 2)
  assert.equal(summary.byAgent.fatou, 1)
  assert.equal(summary.byAgent.maryline, 1)
  assert.equal(summary.byAgent.aicha, 0)
})

test('resolveOutboundSenderLabel attributes messages to sending agent without leaking raw IDs', () => {
  assert.equal(resolveOutboundSenderLabel({ sent_by: 'fatou' }, SAMPLE_AGENTS, 'MARYLINE'), 'Fatou')
  assert.equal(resolveOutboundSenderLabel({ sent_by: 'demo-member' }, SAMPLE_AGENTS, 'MARYLINE'), 'MARYLINE')
  assert.equal(resolveOutboundSenderLabel({ sent_by_name: 'Aïcha', sent_by: 'aicha' }, SAMPLE_AGENTS, 'MARYLINE'), 'Aïcha')
})

test('buildAgentSignedFollowUpMessage appends agent signature cleanly without duplication', () => {
  const once = buildAgentSignedFollowUpMessage('Bonjour Awa, votre robe est prête.', SAMPLE_AGENTS[1], 'MARYLINE')
  assert.match(once, /— Fatou \(MARYLINE\)$/)
  const twice = buildAgentSignedFollowUpMessage(once, SAMPLE_AGENTS[1], 'MARYLINE')
  assert.equal(twice, once)
})
