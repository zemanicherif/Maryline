import { normalizeWhatsappPhone } from './crm-metrics.js'

export function normalizeAgentLookupKey(value = '') {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

export function toPublicAgentSummary(worker = {}) {
  const firstName = String(worker.firstName || worker.shortName || worker.name || '').trim()
  const shortName = String(worker.shortName || firstName || worker.name || '').trim()
  const name = String(worker.name || firstName || '').trim()
  return {
    id: String(worker.id || '').trim().toLowerCase(),
    firstName,
    shortName,
    name,
    role: String(worker.role || '').trim(),
    space: worker.space === 'proprietaire' ? 'proprietaire' : 'agent',
    phone: String(worker.phone || '').trim(),
    whatsappDigits: normalizeWhatsappPhone(worker.phone || ''),
    avatarColor: worker.avatarColor || '#059669',
    gradient: worker.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #A7F3D0 100%)',
    active: worker.active !== false,
  }
}

export function findMatchingAgent(agents = [], candidate = '') {
  const key = normalizeAgentLookupKey(candidate)
  if (!key || !Array.isArray(agents)) return null

  return (
    agents.find((agent) => {
      const keys = [agent.id, agent.firstName, agent.shortName, agent.name]
        .map(normalizeAgentLookupKey)
        .filter(Boolean)
      return keys.includes(key)
    }) || null
  )
}

export function isCustomerAssignedToAgent(customer = {}, agentId = '') {
  const assignedKey = normalizeAgentLookupKey(customer?.assigned_agent_id)
  const targetKey = normalizeAgentLookupKey(agentId)
  return Boolean(assignedKey && targetKey && assignedKey === targetKey)
}

export function filterWhatsAppConversations(
  customers = [],
  {
    filterMode = 'all',
    agentId = '',
    currentMemberId = '',
    search = '',
  } = {}
) {
  const cleanSearch = normalizeAgentLookupKey(search)
  const cleanAgentId = normalizeAgentLookupKey(agentId)
  const cleanCurrentMemberId = normalizeAgentLookupKey(currentMemberId)

  return (Array.isArray(customers) ? customers : []).filter((customer) => {
    const assignedId = normalizeAgentLookupKey(customer?.assigned_agent_id)

    if (filterMode === 'mine') {
      if (!cleanCurrentMemberId || assignedId !== cleanCurrentMemberId) return false
    } else if (filterMode === 'unassigned') {
      if (assignedId) return false
    }

    if (cleanAgentId) {
      if (cleanAgentId === '__unassigned__') {
        if (assignedId) return false
      } else if (assignedId !== cleanAgentId) {
        return false
      }
    }

    if (cleanSearch) {
      const haystack = [
        customer?.name,
        customer?.phone_number,
        customer?.whatsapp_user_id,
        customer?.assigned_agent_name,
      ]
        .map(normalizeAgentLookupKey)
        .filter(Boolean)
      if (!haystack.some((value) => value.includes(cleanSearch))) return false
    }

    return true
  })
}

export function computeWhatsAppRoutingSummary(
  customers = [],
  agents = [],
  currentMemberId = ''
) {
  const list = Array.isArray(customers) ? customers : []
  const agentList = Array.isArray(agents) ? agents : []
  const cleanCurrentId = normalizeAgentLookupKey(currentMemberId)

  let mine = 0
  let unassigned = 0
  const byAgent = {}

  for (const agent of agentList) {
    const key = normalizeAgentLookupKey(agent.id)
    if (key) byAgent[key] = 0
  }

  for (const customer of list) {
    const assignedId = normalizeAgentLookupKey(customer?.assigned_agent_id)
    if (!assignedId) {
      unassigned += 1
    } else {
      if (cleanCurrentId && assignedId === cleanCurrentId) mine += 1
      byAgent[assignedId] = (byAgent[assignedId] || 0) + 1
    }
  }

  return {
    total: list.length,
    mine,
    unassigned,
    assigned: list.length - unassigned,
    byAgent,
  }
}

export function resolveOutboundSenderLabel(message = {}, agents = [], fallbackBoutiqueName = 'MARYLINE') {
  if (message?.sent_by_name && String(message.sent_by_name).trim()) {
    return String(message.sent_by_name).trim()
  }
  const matched = findMatchingAgent(agents, message?.sent_by)
  if (matched) {
    return matched.shortName || matched.firstName || matched.name
  }
  return String(fallbackBoutiqueName || 'MARYLINE').trim()
}

export function buildAgentSignedFollowUpMessage(baseMessage = '', agent = null, boutiqueName = 'MARYLINE') {
  const cleanBase = String(baseMessage || '').trim()
  if (!cleanBase) return ''
  const firstName = String(agent?.shortName || agent?.firstName || '').trim()
  const shop = String(boutiqueName || 'MARYLINE').trim()
  if (!firstName) return cleanBase

  const signature = `— ${firstName} (${shop})`
  if (cleanBase.includes(signature) || cleanBase.endsWith(`— ${firstName}`)) {
    return cleanBase
  }
  return `${cleanBase}\n\n${signature}`
}
