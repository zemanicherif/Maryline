import {
  assignWhatsAppCustomer,
  createWhatsAppCustomer,
  getWhatsAppCustomer,
  getWhatsAppCustomers,
  getWhatsAppMessages,
  getWhatsAppUsage,
} from '../../../lib/whatsapp-service'
import { getWhatsAppSetupStatus } from '../../../lib/whatsapp-config'
import { isWhatsAppDemoMode, whatsAppDemoStore } from '../../../lib/whatsapp-demo'
import { getWhatsAppMemberFromRequest } from '../../../lib/whatsapp-auth'
import { getWorkers } from '../../../lib/database'
import { findMatchingAgent } from '../../../lib/whatsapp-routing'

export default async function handler(req, res) {
  try {
    const member = await getWhatsAppMemberFromRequest(req)
    if (!member) return res.status(401).json({ error: 'Connexion requise.' })

    if (req.method === 'GET') {
      const setup = getWhatsAppSetupStatus()
      const useDemoStore = isWhatsAppDemoMode() || (!setup.ready && String(req.query.demo || '') === '1')
      if (useDemoStore) {
        const customers = whatsAppDemoStore.getCustomers()
        const customerId = String(req.query.customerId || '')
        const selectedCustomer = customerId ? whatsAppDemoStore.getCustomer(customerId) : null
        if (customerId && !selectedCustomer) return res.status(404).json({ error: 'Client de démonstration introuvable.' })
        return res.status(200).json({
          configured: true,
          demo: true,
          setup,
          customers,
          messages: selectedCustomer
            ? whatsAppDemoStore.getMessages(customerId).map((message) => {
                if (!message.media_path) return message
                const audio = whatsAppDemoStore.getMedia(message.id)
                return audio
                  ? { ...message, demo_audio_url: `data:${audio.mimeType};base64,${audio.bytes.toString('base64')}` }
                  : message
              })
            : [],
          selectedCustomer,
          usage: whatsAppDemoStore.getUsage(),
        })
      }
      if (!setup.ready) {
        return res.status(200).json({
          configured: false,
          setup,
          customers: [],
          messages: [],
          selectedCustomer: null,
          usage: null,
        })
      }

      const customers = await getWhatsAppCustomers()
      const customerId = String(req.query.customerId || '')
      if (!customerId) {
        return res.status(200).json({
          configured: true,
          setup,
          customers,
          messages: [],
          selectedCustomer: null,
          usage: await getWhatsAppUsage(),
        })
      }

      const selectedCustomer = await getWhatsAppCustomer(customerId)
      if (!selectedCustomer) return res.status(404).json({ error: 'Client WhatsApp introuvable.' })
      const [messages, usage] = await Promise.all([
        getWhatsAppMessages(customerId),
        getWhatsAppUsage(),
      ])
      return res.status(200).json({ configured: true, setup, customers, messages, selectedCustomer, usage })
    }

    if (req.method === 'POST') {
      const setup = getWhatsAppSetupStatus()
      const useDemoStore = isWhatsAppDemoMode() || (!setup.ready && (req.body?.demo === true || String(req.query.demo || '') === '1'))
      const workers = await getWorkers()
      const requestedAgent = req.body?.assignedAgentId
        ? findMatchingAgent(workers, req.body.assignedAgentId)
        : null
      const assignedAgentId = requestedAgent ? requestedAgent.id : (req.body?.assignedAgentId === '' ? null : member.id)
      const assignedAgentName = requestedAgent
        ? (requestedAgent.shortName || requestedAgent.firstName || requestedAgent.name)
        : (req.body?.assignedAgentId === '' ? null : (member.shortName || member.firstName || member.name))

      if (useDemoStore) {
        if (req.body?.demoAction === 'receive') {
          const message = whatsAppDemoStore.receiveMessage({
            customerId: String(req.body.customerId || ''),
            body: req.body.body,
          })
          return res.status(201).json({ message, demo: true })
        }
        const customer = whatsAppDemoStore.addCustomer({
          ...(req.body || {}),
          assignedAgentId,
          assignedAgentName,
        })
        return res.status(201).json({ customer, demo: true })
      }
      const customer = await createWhatsAppCustomer({
        ...(req.body || {}),
        assignedAgentId,
        assignedAgentName,
      })
      return res.status(201).json({ customer })
    }

    if (req.method === 'PATCH') {
      const customerId = String(req.body?.customerId || '').trim()
      if (!customerId) {
        return res.status(400).json({ error: 'Sélectionne un client WhatsApp à assigner.' })
      }
      const rawAgentId = String(req.body?.agentId || '').trim()
      let resolvedAgent = null
      if (rawAgentId) {
        const workers = await getWorkers()
        resolvedAgent = findMatchingAgent(workers.filter((w) => w.active !== false), rawAgentId)
        if (!resolvedAgent) {
          return res.status(404).json({ error: 'L’agent sélectionné est introuvable.' })
        }
      }

      const payload = {
        customerId,
        agentId: resolvedAgent ? resolvedAgent.id : null,
        agentName: resolvedAgent
          ? (resolvedAgent.shortName || resolvedAgent.firstName || resolvedAgent.name)
          : null,
      }

      const setup = getWhatsAppSetupStatus()
      const useDemoStore = isWhatsAppDemoMode() || (!setup.ready && (req.body?.demo === true || String(req.query.demo || '') === '1'))
      if (useDemoStore) {
        const customer = whatsAppDemoStore.assignCustomer(payload)
        return res.status(200).json({ customer, demo: true })
      }
      const customer = await assignWhatsAppCustomer(payload)
      return res.status(200).json({ customer })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('WhatsApp conversations API error:', error)
    return res.status(error.status || 400).json({ error: error.message || 'Impossible de charger les conversations WhatsApp.' })
  }
}
