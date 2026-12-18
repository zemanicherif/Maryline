import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CrmShell from '../components/CrmShell'
import WhatsAppAudioPlayer from '../components/WhatsAppAudioPlayer'
import { ChevronIcon, MicIcon, WhatsappIcon } from '../components/Icons'
import { buildWhatsappFollowUpUrl, getInitials, getAvatarGradient } from '../lib/crm-metrics'
import {
  getWhatsAppCustomerServiceWindow,
  getWhatsAppQuotaState,
} from '../lib/whatsapp-rules'
import {
  computeWhatsAppRoutingSummary,
  filterWhatsAppConversations,
  findMatchingAgent,
  resolveOutboundSenderLabel,
} from '../lib/whatsapp-routing'
import { subscribeToWhatsAppChanges } from '../lib/whatsapp-realtime'
import { encodePcmWav } from '../lib/audio-utils'
import { authFetch } from '../lib/client-auth'
import { useTeamSession } from '../lib/team-session-context'
import { ListSkeleton } from '../components/LiquidSkeleton'

function formatTime(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

function formatWindowRemaining(milliseconds) {
  const totalMinutes = Math.max(0, Math.ceil(milliseconds / 60000))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours ? `${hours} h ${String(minutes).padStart(2, '0')} min` : `${minutes} min`
}

function formatLocalDateTimeInput(milliseconds) {
  const date = new Date(milliseconds - new Date(milliseconds).getTimezoneOffset() * 60000)
  return date.toISOString().slice(0, 16)
}

function createDemoId() {
  return globalThis.crypto?.randomUUID?.() || `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function createDemoMessage(customerId, direction, body, extra = {}) {
  const timestamp = new Date().toISOString()
  return {
    id: createDemoId(),
    customer_id: customerId,
    direction,
    type: 'text',
    body,
    media_path: null,
    mime_type: null,
    status: direction === 'inbound' ? 'received' : 'delivered',
    status_updated_at: timestamp,
    sent_by: direction === 'outbound' ? 'demo-member' : null,
    created_at: timestamp,
    ...extra,
  }
}

export default function WhatsAppPage() {
  const teamSession = useTeamSession()
  const isSessionReady = !teamSession || (!teamSession.authLoading && teamSession.authenticated && Boolean(teamSession.activeMemberId))
  const [customers, setCustomers] = useState([])
  const [messages, setMessages] = useState([])
  const [orders, setOrders] = useState([])
  const [scheduledMessages, setScheduledMessages] = useState([])
  const [teamReminders, setTeamReminders] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [activeCustomerId, setActiveCustomerId] = useState('')
  const [usage, setUsage] = useState(null)
  const [configured, setConfigured] = useState(null)
  const [demoMode, setDemoMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState('Connexion en cours…')
  const [now, setNow] = useState(Date.now())
  const [composerText, setComposerText] = useState('')
  const [sending, setSending] = useState(false)
  const [creatingCustomer, setCreatingCustomer] = useState(false)
  const [customerForm, setCustomerForm] = useState({ name: '', phoneNumber: '', optedIn: false })
  const [recording, setRecording] = useState(false)
  const [recordingLocked, setRecordingLocked] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const streamRef = useRef(null)
  const audioCaptureRef = useRef(null)
  const recordingStartRef = useRef(0)
  const recordingTooLargeRef = useRef(false)
  const recordingPressedRef = useRef(false)
  const recordingLockedRef = useRef(false)
  const recordingCancelledRef = useRef(false)
  const stopWhenReadyRef = useRef(false)
  const loadVersionRef = useRef(0)
  const demoStateRef = useRef(null)
  const demoAudioUrlsRef = useRef(new Set())
  const [orderForm, setOrderForm] = useState({ item: '', amount: '' })
  const [scheduleForm, setScheduleForm] = useState({ body: '', scheduledFor: '' })
  const [scheduleRecording, setScheduleRecording] = useState(false)
  const [scheduleAudioBlob, setScheduleAudioBlob] = useState(null)
  const [scheduleAudioUrl, setScheduleAudioUrl] = useState('')
  const [scheduleAudioDuration, setScheduleAudioDuration] = useState(0)
  const scheduleStreamRef = useRef(null)
  const scheduleAudioCaptureRef = useRef(null)
  const [reminderForm, setReminderForm] = useState({ title: '', remindAt: '' })
  const [guideModalOpen, setGuideModalOpen] = useState(false)
  const [agents, setAgents] = useState([])
  const [agentFilterMode, setAgentFilterMode] = useState('all')
  const [selectedAgentFilter, setSelectedAgentFilter] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [mobileShowThread, setMobileShowThread] = useState(false)

  const updateDemoState = useCallback((updater, customerId) => {
    const nextState = updater(demoStateRef.current)
    demoStateRef.current = nextState
    setCustomers(nextState.customers)
    setUsage(nextState.usage)
    if (customerId) {
      setSelectedCustomer(nextState.customers.find((customer) => customer.id === customerId) || null)
      setMessages(nextState.messagesByCustomer[customerId] || [])
      setOrders(nextState.orders.filter((order) => order.customer_id === customerId))
      setScheduledMessages(nextState.scheduledMessages.filter((message) => message.customer_id === customerId))
      setTeamReminders(nextState.teamReminders.filter((reminder) => reminder.customer_id === customerId))
    }
    return nextState
  }, [])

  const refreshSession = teamSession?.refreshSession

  const fetchWhatsAppJson = useCallback(async (url, init) => {
    const response = await authFetch(url, init)
    const data = await response.json().catch(() => ({}))
    if (response.status === 401) {
      if (refreshSession) await refreshSession()
      const authError = new Error(data.error || 'Connexion requise.')
      authError.status = 401
      throw authError
    }
    return { response, data }
  }, [refreshSession])

  const loadConversation = useCallback(async (customerId, { forceDemo = false } = {}) => {
    if (demoStateRef.current) {
      const state = demoStateRef.current
      const selectedCustomer = customerId
        ? state.customers.find((customer) => customer.id === customerId) || null
        : null
      if (customerId && !selectedCustomer) throw new Error('Ce client de démonstration est introuvable.')
      setConfigured(true)
      setDemoMode(true)
      setCustomers(state.customers)
      setUsage(state.usage)
      setSelectedCustomer(selectedCustomer)
      setMessages(customerId ? state.messagesByCustomer[customerId] || [] : [])
      setOrders(customerId ? state.orders.filter((order) => order.customer_id === customerId) : [])
      setScheduledMessages(customerId ? state.scheduledMessages.filter((message) => message.customer_id === customerId) : [])
      setTeamReminders(customerId ? state.teamReminders.filter((reminder) => reminder.customer_id === customerId) : [])
      return { configured: true, demo: true, customers: state.customers, selectedCustomer }
    }

    const requestId = ++loadVersionRef.current
    const query = new URLSearchParams()
    if (customerId) query.set('customerId', customerId)
    if (forceDemo) query.set('demo', '1')
    const url = query.toString()
      ? `/api/whatsapp/conversations?${query.toString()}`
      : '/api/whatsapp/conversations'
    const { response, data } = await fetchWhatsAppJson(url)
    if (!response.ok) throw new Error(data.error || 'Impossible de charger la conversation WhatsApp.')
    if (data.demo) {
      const messagesByCustomer = {}
      const seedCustomers = data.customers || []
      for (const customer of seedCustomers) {
        const seedQuery = new URLSearchParams({ customerId: customer.id })
        if (forceDemo) seedQuery.set('demo', '1')
        const seedResult = customerId === customer.id
          ? { response, data }
          : await fetchWhatsAppJson(`/api/whatsapp/conversations?${seedQuery.toString()}`)
        if (!seedResult.response.ok) {
          throw new Error(seedResult.data.error || 'Impossible de charger les exemples de conversation.')
        }
        messagesByCustomer[customer.id] = seedResult.data.messages || []
      }
      demoStateRef.current = {
        customers: seedCustomers,
        messagesByCustomer,
        orders: [],
        scheduledMessages: [],
        teamReminders: [],
        usage: data.usage || { sent: 0, remaining: 1000, limit: 1000 },
      }
      const state = demoStateRef.current
      const selectedCustomer = customerId
        ? state.customers.find((customer) => customer.id === customerId) || null
        : null
      if (requestId !== loadVersionRef.current) return data
      setConfigured(true)
      setDemoMode(true)
      setCustomers(state.customers)
      setUsage(state.usage)
      setSelectedCustomer(selectedCustomer)
      setMessages(customerId ? state.messagesByCustomer[customerId] || [] : [])
      setOrders([])
      setScheduledMessages([])
      setTeamReminders([])
      return { ...data, selectedCustomer, messages: customerId ? state.messagesByCustomer[customerId] || [] : [] }
    }
    let relatedOrders = []
    let relatedScheduledMessages = []
    let relatedTeamReminders = []
    if (customerId) {
      const [ordersResult, scheduledResult, remindersResult] = await Promise.all([
        fetchWhatsAppJson(`/api/whatsapp/orders?customerId=${encodeURIComponent(customerId)}`),
        fetchWhatsAppJson(`/api/whatsapp/scheduled?customerId=${encodeURIComponent(customerId)}`),
        fetchWhatsAppJson(`/api/whatsapp/reminders?customerId=${encodeURIComponent(customerId)}`),
      ])
      if (!ordersResult.response.ok) throw new Error(ordersResult.data.error || 'Impossible de charger les commandes WhatsApp.')
      if (!scheduledResult.response.ok) throw new Error(scheduledResult.data.error || 'Impossible de charger les programmations WhatsApp.')
      if (!remindersResult.response.ok) throw new Error(remindersResult.data.error || 'Impossible de charger les rappels de l’équipe.')
      relatedOrders = ordersResult.data.orders || []
      relatedScheduledMessages = scheduledResult.data.scheduledMessages || []
      relatedTeamReminders = remindersResult.data.reminders || []
    }
    if (requestId !== loadVersionRef.current) return data
    setConfigured(Boolean(data.configured))
    setDemoMode(Boolean(data.demo))
    setCustomers(data.customers || [])
    setUsage(data.usage || null)
    if (customerId) {
      setSelectedCustomer(data.selectedCustomer || null)
      setMessages(data.messages || [])
      setOrders(relatedOrders)
      setScheduledMessages(relatedScheduledMessages)
      setTeamReminders(relatedTeamReminders)
    } else {
      setSelectedCustomer(null)
      setMessages([])
      setOrders([])
      setScheduledMessages([])
      setTeamReminders([])
    }
    return data
  }, [fetchWhatsAppJson])

  useEffect(() => () => {
    demoAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    demoAudioUrlsRef.current.clear()
    const capture = audioCaptureRef.current
    if (capture) {
      capture.processor.onaudioprocess = null
      capture.source.disconnect()
      capture.processor.disconnect()
      capture.silentGain.disconnect()
      capture.stream.getTracks().forEach((track) => track.stop())
      if (capture.audioContext.state !== 'closed') capture.audioContext.close()
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  const refreshConversation = useCallback(async () => {
    if (!isSessionReady) return
    try {
      await loadConversation(activeCustomerId || undefined)
      setError('')
    } catch (loadError) {
      if (loadError?.status === 401) return
      console.error('WhatsApp conversation refresh error:', loadError)
      setError(loadError.message || 'Impossible d’actualiser la conversation.')
    }
  }, [activeCustomerId, isSessionReady, loadConversation])

  useEffect(() => {
    if (!isSessionReady) return undefined
    let cancelled = false
    fetchWhatsAppJson('/api/whatsapp/agents')
      .then(({ response, data }) => {
        if (!cancelled && response.ok && Array.isArray(data.agents)) {
          setAgents(data.agents)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [fetchWhatsAppJson, isSessionReady])

  useEffect(() => {
    if (!isSessionReady) return undefined
    let cancelled = false
    setLoading(true)
    async function initialize() {
      try {
        const data = await loadConversation()
        if (cancelled) return
        if (data.configured && data.customers?.length) {
          setActiveCustomerId(data.customers[0].id)
          await loadConversation(data.customers[0].id)
        }
      } catch (loadError) {
        if (!cancelled && loadError?.status !== 401) {
          console.error('WhatsApp initial load error:', loadError)
          setError(loadError.message || 'Impossible de charger WhatsApp.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    initialize()
    return () => {
      cancelled = true
    }
  }, [isSessionReady, loadConversation])

  useEffect(() => {
    if (!configured || !isSessionReady) return undefined
    if (demoMode) {
      setRealtimeStatus('Simulation locale')
      return undefined
    }
    let unsubscribe
    let cancelled = false
    setRealtimeStatus('Connexion en cours…')
    subscribeToWhatsAppChanges(
      refreshConversation,
      (connected, status) => setRealtimeStatus(connected ? 'En direct' : `Hors ligne (${status})`)
    ).then((stop) => {
      if (cancelled) stop()
      else unsubscribe = stop
    }).catch((connectError) => {
      if (cancelled) return
      console.error('WhatsApp realtime connection error:', connectError)
      setRealtimeStatus('Temps réel indisponible')
      setError(connectError.message || 'Impossible d’activer les mises à jour en direct.')
    })
    return () => {
      cancelled = true
      if (unsubscribe) unsubscribe()
    }
  }, [configured, demoMode, isSessionReady, refreshConversation])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const currentMemberId = teamSession?.activeMemberId || ''
  const currentMemberName =
    teamSession?.activeMember?.shortName ||
    teamSession?.activeMember?.firstName ||
    teamSession?.activeMember?.name ||
    ''

  const routingSummary = useMemo(
    () => computeWhatsAppRoutingSummary(customers, agents, currentMemberId),
    [customers, agents, currentMemberId]
  )

  const visibleCustomers = useMemo(
    () =>
      filterWhatsAppConversations(customers, {
        filterMode: agentFilterMode,
        agentId: selectedAgentFilter,
        currentMemberId,
        search,
      }),
    [customers, agentFilterMode, selectedAgentFilter, currentMemberId, search]
  )

  const serviceWindow = getWhatsAppCustomerServiceWindow(selectedCustomer?.last_inbound_at, now)
  const quota = usage ? getWhatsAppQuotaState(usage.sent) : null
  const whatsappFollowUpUrl = selectedCustomer && !demoMode && serviceWindow.open && selectedCustomer.whatsapp_opted_in
    ? buildWhatsappFollowUpUrl(
      { telephone: selectedCustomer.phone_number, nom: selectedCustomer.name },
      composerText.trim() || undefined
    )
    : ''
  const dueTeamReminders = teamReminders.filter((reminder) =>
    reminder.status === 'pending' && new Date(reminder.remind_at).getTime() <= now
  )

  async function selectCustomer(customer) {
    setActiveCustomerId(customer.id)
    setSelectedCustomer(customer)
    setMobileShowThread(true)
    setMessages([])
    setError('')
    try {
      await loadConversation(customer.id)
    } catch (loadError) {
      console.error('WhatsApp customer load error:', loadError)
      setError(loadError.message || 'Impossible de charger ce client.')
    }
  }

  async function startDemoSimulator() {
    setLoading(true)
    setError('')
    try {
      const data = await loadConversation(undefined, { forceDemo: true })
      if (data?.customers?.length) {
        setActiveCustomerId(data.customers[0].id)
        await loadConversation(data.customers[0].id, { forceDemo: true })
      }
    } catch (demoErr) {
      setError(demoErr.message || 'Impossible d’ouvrir le simulateur WhatsApp.')
    } finally {
      setLoading(false)
    }
  }

  async function assignConversation(customerId, rawAgentId) {
    if (!customerId || assigning) return
    setAssigning(true)
    setError('')
    try {
      const targetAgent = rawAgentId ? findMatchingAgent(agents, rawAgentId) : null
      const agentId = targetAgent ? targetAgent.id : null
      const agentName = targetAgent
        ? (targetAgent.shortName || targetAgent.firstName || targetAgent.name)
        : null

      if (demoMode && demoStateRef.current) {
        const assignedAt = agentId ? new Date().toISOString() : null
        updateDemoState((state) => ({
          ...state,
          customers: state.customers.map((customer) =>
            customer.id === customerId
              ? {
                  ...customer,
                  assigned_agent_id: agentId,
                  assigned_agent_name: agentName,
                  assigned_at: assignedAt,
                }
              : customer
          ),
        }), customerId)
        fetchWhatsAppJson('/api/whatsapp/conversations?demo=1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerId, agentId: agentId || '', demo: true }),
        }).catch(() => {})
        return
      }

      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/conversations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId, agentId: agentId || '' }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible d’assigner cette conversation.')
      await loadConversation(customerId)
    } catch (assignError) {
      console.error('WhatsApp assign error:', assignError)
      setError(assignError.message || 'Impossible d’assigner cette conversation.')
    } finally {
      setAssigning(false)
    }
  }

  async function sendMessage(event) {
    event.preventDefault()
    if (!selectedCustomer || !composerText.trim() || sending || !serviceWindow.open || quota?.blocked) return
    setSending(true)
    setError('')
    try {
      if (demoMode) {
        const message = createDemoMessage(selectedCustomer.id, 'outbound', composerText.trim(), {
          sent_by: currentMemberId || 'demo-member',
          sent_by_name: currentMemberName || undefined,
        })
        updateDemoState((state) => ({
          ...state,
          messagesByCustomer: {
            ...state.messagesByCustomer,
            [selectedCustomer.id]: [...(state.messagesByCustomer[selectedCustomer.id] || []), message],
          },
          customers: state.customers.map((customer) => customer.id === selectedCustomer.id
            ? { ...customer, updated_at: message.created_at }
            : customer),
          usage: { ...state.usage, sent: state.usage.sent + 1, remaining: Math.max(0, state.usage.remaining - 1) },
        }), selectedCustomer.id)
        setComposerText('')
        setError('')
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId: selectedCustomer.id, text: composerText }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible d’envoyer ce message.')
      setComposerText('')
      setUsage(data.usage || usage)
      await loadConversation(selectedCustomer.id)
    } catch (sendError) {
      console.error('WhatsApp send error:', sendError)
      setError(sendError.message || 'Impossible d’envoyer ce message.')
    } finally {
      setSending(false)
    }
  }

  async function addCustomer(event) {
    event.preventDefault()
    setCreatingCustomer(true)
    setError('')
    try {
      if (demoMode) {
        const phoneNumber = customerForm.phoneNumber.replace(/\D/g, '')
        if (!/^[1-9]\d{6,14}$/.test(phoneNumber)) throw new Error('Saisis un numéro international valide pour la démonstration.')
        if (!customerForm.optedIn) throw new Error('Confirme le consentement du client.')
        if (customers.some((customer) => customer.phone_number === phoneNumber)) {
          throw new Error('Ce numéro existe déjà dans les clients de démonstration.')
        }
        const timestamp = new Date().toISOString()
        const customer = {
          id: createDemoId(),
          whatsapp_user_id: phoneNumber,
          phone_number: phoneNumber,
          name: customerForm.name.trim() || phoneNumber,
          whatsapp_opted_in: true,
          opted_in_at: timestamp,
          last_inbound_at: null,
          created_at: timestamp,
          updated_at: timestamp,
        }
        updateDemoState((state) => ({
          ...state,
          customers: [customer, ...state.customers],
          messagesByCustomer: { ...state.messagesByCustomer, [customer.id]: [] },
        }), customer.id)
        setActiveCustomerId(customer.id)
        setCustomerForm({ name: '', phoneNumber: '', optedIn: false })
        setCreatingCustomer(false)
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(customerForm),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible d’ajouter ce client.')
      setCustomerForm({ name: '', phoneNumber: '', optedIn: false })
      setConfigured(true)
      await loadConversation(data.customer.id)
      setActiveCustomerId(data.customer.id)
    } catch (createError) {
      console.error('WhatsApp customer creation error:', createError)
      setError(createError.message || 'Impossible d’ajouter ce client.')
    } finally {
      setCreatingCustomer(false)
    }
  }

  async function createOrder(event) {
    event.preventDefault()
    if (!selectedCustomer) return
    try {
      if (demoMode) {
        const totalAmount = Number(orderForm.amount)
        if (!Number.isFinite(totalAmount) || totalAmount < 0) throw new Error('Montant de commande invalide.')
        const timestamp = new Date().toISOString()
        const order = {
          id: createDemoId(),
          customer_id: selectedCustomer.id,
          order_number: `DEMO-${createDemoId().slice(-8).toUpperCase()}`,
          status: 'pending',
          items: orderForm.item ? [{ name: orderForm.item, quantity: 1 }] : [],
          total_amount: totalAmount,
          currency: 'XOF',
          notes: orderForm.item.trim(),
          created_at: timestamp,
          updated_at: timestamp,
        }
        updateDemoState((state) => ({ ...state, orders: [order, ...state.orders] }), selectedCustomer.id)
        setOrderForm({ item: '', amount: '' })
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          totalAmount: Number(orderForm.amount),
          notes: orderForm.item,
          items: orderForm.item ? [{ name: orderForm.item, quantity: 1 }] : [],
        }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible de créer la commande.')
      setOrderForm({ item: '', amount: '' })
      await loadConversation(selectedCustomer.id)
    } catch (orderError) {
      console.error('WhatsApp order creation error:', orderError)
      setError(orderError.message || 'Impossible de créer la commande.')
    }
  }

  async function changeOrderStatus(orderId, status) {
    try {
      if (demoMode) {
        if (!['pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled'].includes(status)) {
          throw new Error('Le statut de cette commande est invalide.')
        }
        updateDemoState((state) => ({
          ...state,
          orders: state.orders.map((order) => order.id === orderId
            ? { ...order, status, updated_at: new Date().toISOString() }
            : order),
        }), selectedCustomer.id)
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, status }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible de modifier la commande.')
      await loadConversation(selectedCustomer.id)
    } catch (orderError) {
      console.error('WhatsApp order update error:', orderError)
      setError(orderError.message || 'Impossible de modifier la commande.')
    }
  }

  async function startScheduleRecording() {
    if (scheduleRecording) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Ce navigateur ne permet pas l’enregistrement de vocaux.')
      return
    }
    try {
      setScheduleRecording(true)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      scheduleStreamRef.current = stream
      const AudioContext = window.AudioContext || window.webkitAudioContext
      const audioContext = new AudioContext({ sampleRate: 16000 })
      await audioContext.resume()
      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      const silentGain = audioContext.createGain()
      silentGain.gain.value = 0
      const capture = {
        audioContext,
        sampleRate: audioContext.sampleRate,
        stream,
        source,
        processor,
        silentGain,
        chunks: [],
        sampleCount: 0,
      }
      processor.onaudioprocess = (event) => {
        const samples = event.inputBuffer.getChannelData(0).slice()
        capture.chunks.push(samples)
        capture.sampleCount += samples.length
      }
      source.connect(processor)
      processor.connect(silentGain)
      silentGain.connect(audioContext.destination)
      scheduleAudioCaptureRef.current = capture
    } catch (err) {
      setScheduleRecording(false)
      const isDenied = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.message?.includes('Permission') || err.message?.includes('denied')
      setError(isDenied
        ? 'Accès au micro refusé. Autorise le microphone dans les paramètres de ton navigateur ou écris ton message en texte.'
        : 'Impossible d’accéder au micro pour le vocal programmé.')
    }
  }

  async function stopScheduleRecording(cancel = false) {
    const capture = scheduleAudioCaptureRef.current
    if (!capture) {
      setScheduleRecording(false)
      scheduleStreamRef.current?.getTracks().forEach((t) => t.stop())
      return
    }
    scheduleAudioCaptureRef.current = null
    capture.processor.onaudioprocess = null
    capture.source.disconnect()
    capture.processor.disconnect()
    capture.silentGain.disconnect()
    capture.stream.getTracks().forEach((t) => t.stop())
    scheduleStreamRef.current = null
    if (capture.audioContext.state !== 'closed') await capture.audioContext.close()
    setScheduleRecording(false)

    if (cancel || !capture.sampleCount) return

    const blob = encodePcmWav(capture.chunks, capture.sampleRate)
    const duration = Math.max(1, Math.round(capture.sampleCount / capture.sampleRate))
    const audioUrl = URL.createObjectURL(blob)
    demoAudioUrlsRef.current.add(audioUrl)
    setScheduleAudioBlob(blob)
    setScheduleAudioUrl(audioUrl)
    setScheduleAudioDuration(duration)
  }

  async function createScheduledMessage(event) {
    event.preventDefault()
    if (!selectedCustomer) return
    try {
      let audioBase64 = ''
      let mimeType = ''
      if (scheduleAudioBlob) {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ''))
          reader.onerror = () => reject(new Error('Impossible de lire le vocal programmé.'))
          reader.readAsDataURL(scheduleAudioBlob)
        })
        audioBase64 = dataUrl.split(',')[1] || ''
        mimeType = scheduleAudioBlob.type || 'audio/wav'
      }

      const scheduledFor = new Date(scheduleForm.scheduledFor).getTime()
      const hasBody = Boolean(scheduleForm.body.trim())
      const hasAudio = Boolean(scheduleAudioBlob)
      if ((!hasBody && !hasAudio) || (hasBody && scheduleForm.body.trim().length > 4096)) {
        throw new Error('Le message programmé doit contenir du texte ou un vocal valide.')
      }
      if (!serviceWindow.open || !Number.isFinite(scheduledFor) || scheduledFor <= Date.now()
        || scheduledFor >= new Date(serviceWindow.closesAt).getTime()) {
        throw new Error('Choisis une heure future pendant la fenêtre client de 24 h.')
      }

      if (demoMode) {
        const timestamp = new Date().toISOString()
        const message = {
          id: createDemoId(),
          customer_id: selectedCustomer.id,
          body: scheduleForm.body.trim() || `Message vocal programmé (${scheduleAudioDuration}s)`,
          scheduled_for: new Date(scheduledFor).toISOString(),
          status: 'pending',
          sent_at: null,
          error_message: null,
          created_by: 'demo-member',
          created_at: timestamp,
          updated_at: timestamp,
          audio: scheduleAudioBlob ? {
            bytes: scheduleAudioBlob,
            mimeType: mimeType || 'audio/wav',
            duration: scheduleAudioDuration,
            demoAudioUrl: scheduleAudioUrl,
          } : null,
          media_path: scheduleAudioBlob ? 'demo-audio' : null,
          mime_type: mimeType || null,
          duration: scheduleAudioDuration,
        }
        updateDemoState((state) => ({ ...state, scheduledMessages: [...state.scheduledMessages, message] }), selectedCustomer.id)
        setScheduleForm({ body: '', scheduledFor: '' })
        setScheduleAudioBlob(null)
        setScheduleAudioUrl('')
        setScheduleAudioDuration(0)
        setScheduleOpen(false)
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/scheduled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          body: scheduleForm.body,
          scheduledFor: new Date(scheduleForm.scheduledFor).toISOString(),
          audioBase64,
          mimeType,
          duration: scheduleAudioDuration,
        }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible de programmer ce message.')
      setScheduleForm({ body: '', scheduledFor: '' })
      setScheduleAudioBlob(null)
      setScheduleAudioUrl('')
      setScheduleAudioDuration(0)
      setScheduleOpen(false)
      await loadConversation(selectedCustomer.id)
    } catch (scheduleError) {
      console.error('WhatsApp scheduled message error:', scheduleError)
      setError(scheduleError.message || 'Impossible de programmer ce message.')
    }
  }

  async function cancelScheduledMessage(id) {
    try {
      if (demoMode) {
        updateDemoState((state) => ({
          ...state,
          scheduledMessages: state.scheduledMessages.map((message) => message.id === id && message.status === 'pending'
            ? { ...message, status: 'cancelled', updated_at: new Date().toISOString() }
            : message),
        }), selectedCustomer.id)
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/scheduled', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible d’annuler ce message.')
      await loadConversation(selectedCustomer.id)
    } catch (scheduleError) {
      console.error('WhatsApp scheduled message cancellation error:', scheduleError)
      setError(scheduleError.message || 'Impossible d’annuler ce message.')
    }
  }

  async function createTeamReminder(event) {
    event.preventDefault()
    if (!selectedCustomer) return
    try {
      if (demoMode) {
        const remindAt = new Date(reminderForm.remindAt).getTime()
        if (!reminderForm.title.trim() || reminderForm.title.trim().length > 200) {
          throw new Error('Le rappel doit avoir un titre de 1 à 200 caractères.')
        }
        if (!Number.isFinite(remindAt) || remindAt <= Date.now()) {
          throw new Error('Choisis une date et une heure futures pour ce rappel.')
        }
        const timestamp = new Date().toISOString()
        const reminder = {
          id: createDemoId(),
          customer_id: selectedCustomer.id,
          customer_name: selectedCustomer.name,
          customer_phone: selectedCustomer.phone_number,
          title: reminderForm.title.trim(),
          remind_at: new Date(remindAt).toISOString(),
          status: 'pending',
          created_by: 'demo-member',
          completed_at: null,
          created_at: timestamp,
          updated_at: timestamp,
        }
        updateDemoState((state) => ({ ...state, teamReminders: [...state.teamReminders, reminder] }), selectedCustomer.id)
        setReminderForm({ title: '', remindAt: '' })
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          title: reminderForm.title,
          remindAt: new Date(reminderForm.remindAt).toISOString(),
        }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible de créer ce rappel.')
      setReminderForm({ title: '', remindAt: '' })
      await loadConversation(selectedCustomer.id)
    } catch (reminderError) {
      console.error('WhatsApp team reminder error:', reminderError)
      setError(reminderError.message || 'Impossible de créer ce rappel.')
    }
  }

  async function updateTeamReminder(id, status) {
    try {
      if (demoMode) {
        if (!['done', 'cancelled'].includes(status)) throw new Error('Le statut du rappel est invalide.')
        const timestamp = new Date().toISOString()
        updateDemoState((state) => ({
          ...state,
          teamReminders: state.teamReminders.map((reminder) => reminder.id === id && reminder.status === 'pending'
            ? { ...reminder, status, completed_at: status === 'done' ? timestamp : null, updated_at: timestamp }
            : reminder),
        }), selectedCustomer.id)
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/reminders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible de modifier ce rappel.')
      await loadConversation(selectedCustomer.id)
    } catch (reminderError) {
      console.error('WhatsApp team reminder update error:', reminderError)
      setError(reminderError.message || 'Impossible de modifier ce rappel.')
    }
  }

  async function simulateIncomingMessage() {
    if (!selectedCustomer || !demoMode) return
    const sampleTexts = [
      'Bonjour, vous avez encore ma taille ?',
      'Merci beaucoup, je vais passer demain.',
      'Est-ce que la livraison est possible ?',
    ]
    const message = createDemoMessage(
      selectedCustomer.id,
      'inbound',
      sampleTexts[Math.floor(Math.random() * sampleTexts.length)]
    )
    updateDemoState((state) => ({
      ...state,
      customers: state.customers.map((customer) => customer.id === selectedCustomer.id
        ? { ...customer, last_inbound_at: message.created_at, updated_at: message.created_at }
        : customer),
      messagesByCustomer: {
        ...state.messagesByCustomer,
        [selectedCustomer.id]: [...(state.messagesByCustomer[selectedCustomer.id] || []), message],
      },
    }), selectedCustomer.id)
    setError('')
  }

  async function runScheduledDemo() {
    try {
      if (demoMode) {
        const currentState = demoStateRef.current
        const pending = currentState.scheduledMessages.filter((message) => message.status === 'pending')
        const timestamp = new Date().toISOString()
        const messagesByCustomer = { ...currentState.messagesByCustomer }
        let sentCount = 0
        const nextScheduledMessages = currentState.scheduledMessages.map((scheduled) => {
          if (scheduled.status !== 'pending') return scheduled
          const customer = currentState.customers.find((item) => item.id === scheduled.customer_id)
          const window = getWhatsAppCustomerServiceWindow(customer?.last_inbound_at, Date.now())
          if (!customer || !window.open || sentCount >= currentState.usage.remaining) {
            return { ...scheduled, status: 'failed', error_message: 'Fenêtre de 24 h fermée ou quota de démonstration atteint.', updated_at: timestamp }
          }
          const message = createDemoMessage(customer.id, 'outbound', scheduled.body)
          messagesByCustomer[customer.id] = [
            ...(messagesByCustomer[customer.id] || []),
            message,
          ]
          sentCount += 1
          return { ...scheduled, status: 'sent', sent_at: timestamp, error_message: null, updated_at: timestamp }
        })
        updateDemoState((state) => ({
          ...state,
          messagesByCustomer,
          scheduledMessages: nextScheduledMessages,
          usage: {
            ...state.usage,
            sent: state.usage.sent + sentCount,
            remaining: Math.max(0, state.usage.remaining - sentCount),
          },
        }), selectedCustomer?.id)
        setError(pending.length ? '' : 'Aucun message programmé à exécuter.')
        return
      }
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/scheduled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoAction: 'run-due' }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible de simuler l’exécution.')
      if (selectedCustomer) await loadConversation(selectedCustomer.id)
      setError(data.processed ? '' : 'Aucun message programmé à exécuter.')
    } catch (simulationError) {
      console.error('WhatsApp demo scheduled worker error:', simulationError)
      setError(simulationError.message || 'Impossible de simuler l’exécution.')
    }
  }

  async function sendAudio(blob, duration) {
    setSending(true)
    setError('')
    try {
      if (demoMode) {
        if (!selectedCustomer || !blob.size) throw new Error('Aucun vocal valide à envoyer.')
        if (quota?.blocked) throw new Error('Limite de démonstration atteinte.')
        const audioUrl = URL.createObjectURL(blob)
        demoAudioUrlsRef.current.add(audioUrl)
        const mimeType = blob.type || 'audio/webm'
        const message = createDemoMessage(
          selectedCustomer.id,
          'outbound',
          'Vocal simulé — aucun envoi à Meta',
          {
            type: mimeType.includes('ogg') ? 'audio' : 'document',
            media_path: 'demo-audio',
            demo_audio_url: audioUrl,
            mime_type: mimeType,
            media_bytes: blob.size,
            duration,
          }
        )
        updateDemoState((state) => ({
          ...state,
          messagesByCustomer: {
            ...state.messagesByCustomer,
            [selectedCustomer.id]: [...(state.messagesByCustomer[selectedCustomer.id] || []), message],
          },
          customers: state.customers.map((customer) => customer.id === selectedCustomer.id
            ? { ...customer, updated_at: message.created_at }
            : customer),
          usage: { ...state.usage, sent: state.usage.sent + 1, remaining: Math.max(0, state.usage.remaining - 1) },
        }), selectedCustomer.id)
        return
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ''))
        reader.onerror = () => reject(new Error('Impossible de lire le vocal enregistré.'))
        reader.readAsDataURL(blob)
      })
      const base64 = dataUrl.split(',')[1] || ''
      const mimeType = blob.type || 'audio/webm'
      const extension = mimeType.startsWith('audio/ogg') ? 'ogg'
        : mimeType.startsWith('audio/wav') ? 'wav'
          : mimeType.startsWith('audio/mp4') ? 'm4a'
            : mimeType.startsWith('audio/mpeg') ? 'mp3'
              : 'webm'
      const { response, data } = await fetchWhatsAppJson('/api/whatsapp/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          audioBase64: base64,
          mimeType,
          fileName: `vocal.${extension}`,
          duration,
        }),
      })
      if (!response.ok) throw new Error(data.error || 'Impossible d’envoyer ce vocal.')
      setUsage(data.usage || usage)
      await loadConversation(selectedCustomer.id)
    } catch (sendError) {
      console.error('WhatsApp voice send error:', sendError)
      setError(sendError.message || 'Impossible d’envoyer ce vocal.')
    } finally {
      setSending(false)
    }
  }

  async function startRecording() {
    if (recording || sending) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Ce navigateur ne permet pas l’enregistrement de vocaux.')
      return
    }

    let audioContext
    try {
      recordingPressedRef.current = true
      recordingLockedRef.current = false
      recordingCancelledRef.current = false
      stopWhenReadyRef.current = false
      recordingTooLargeRef.current = false
      recordingStartRef.current = Date.now()
      setRecording(true)
      setRecordingLocked(false)
      setError('')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (recordingCancelledRef.current || (!recordingPressedRef.current && !recordingLockedRef.current)) {
        stream.getTracks().forEach((track) => track.stop())
        recordingStartRef.current = 0
        stopWhenReadyRef.current = false
        if (!recordingCancelledRef.current) {
          setError('Le micro a démarré trop tard. Appuie de nouveau sur le bouton vocal puis relâche pour préparer ton message.')
        }
        recordingCancelledRef.current = false
        setRecording(false)
        return
      }
      streamRef.current = stream
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (!AudioContext) throw new Error('Ce navigateur ne prend pas en charge la capture audio.')
      try {
        audioContext = new AudioContext({ sampleRate: 16000 })
      } catch {
        audioContext = new AudioContext()
      }
      await audioContext.resume()
      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      const silentGain = audioContext.createGain()
      silentGain.gain.value = 0
      const capture = {
        audioContext,
        sampleRate: audioContext.sampleRate,
        stream,
        source,
        processor,
        silentGain,
        chunks: [],
        sampleCount: 0,
      }
      processor.onaudioprocess = (event) => {
        const samples = event.inputBuffer.getChannelData(0).slice()
        capture.chunks.push(samples)
        capture.sampleCount += samples.length
        if (capture.sampleCount * 16000 / capture.sampleRate * 2 > 2.8 * 1024 * 1024 - 44) {
          recordingTooLargeRef.current = true
          capture.chunks = []
          processor.onaudioprocess = null
          source.disconnect()
          processor.disconnect()
          silentGain.disconnect()
          stream.getTracks().forEach((track) => track.stop())
          streamRef.current = null
          audioCaptureRef.current = null
          recordingStartRef.current = 0
          recordingPressedRef.current = false
          recordingLockedRef.current = false
          setRecording(false)
          setRecordingLocked(false)
          setError('Le vocal dépasse 2,8 Mo. Enregistre un message plus court.')
          if (audioContext.state !== 'closed') audioContext.close().catch((closeError) => {
            console.error('WhatsApp audio context close error:', closeError)
          })
        }
      }
      source.connect(processor)
      processor.connect(silentGain)
      silentGain.connect(audioContext.destination)
      audioCaptureRef.current = capture
      if (stopWhenReadyRef.current) {
        stopWhenReadyRef.current = false
        await stopRecording()
      }
    } catch (recordError) {
      recordingPressedRef.current = false
      recordingLockedRef.current = false
      recordingStartRef.current = 0
      stopWhenReadyRef.current = false
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      const capture = audioCaptureRef.current
      if (capture) {
        capture.processor.onaudioprocess = null
        capture.source.disconnect()
        capture.processor.disconnect()
        capture.silentGain.disconnect()
        audioCaptureRef.current = null
        if (capture.audioContext.state !== 'closed') await capture.audioContext.close()
      } else if (audioContext && audioContext.state !== 'closed') {
        await audioContext.close()
      }
      setRecording(false)
      setRecordingLocked(false)
      console.error('WhatsApp microphone error:', recordError)
      const isDenied = recordError.name === 'NotAllowedError' || recordError.name === 'PermissionDeniedError' || recordError.message?.includes('Permission') || recordError.message?.includes('denied')
      setError(isDenied
        ? 'Accès au micro refusé. Autorise le microphone dans les paramètres de ton navigateur pour envoyer des vocaux.'
        : recordError.message || 'Autorise l’accès au micro puis réessaie.')
    }
  }

  async function stopRecording(cancel = false) {
    const hadActiveRecording = recordingPressedRef.current
      || recordingLockedRef.current
      || recording
      || recordingStartRef.current > 0
    recordingPressedRef.current = false
    recordingLockedRef.current = false
    setRecordingLocked(false)
    if (cancel) {
      recordingCancelledRef.current = true
      stopWhenReadyRef.current = false
    }
    const capture = audioCaptureRef.current
    if (!capture && hadActiveRecording) {
      stopWhenReadyRef.current = !cancel
      if (cancel && !streamRef.current) setRecording(false)
      return
    }
    if (!capture) return

    audioCaptureRef.current = null
    capture.processor.onaudioprocess = null
    capture.source.disconnect()
    capture.processor.disconnect()
    capture.silentGain.disconnect()
    capture.stream.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (capture.audioContext.state !== 'closed') await capture.audioContext.close()

    recordingPressedRef.current = false
    recordingLockedRef.current = false
    recordingStartRef.current = 0
    setRecording(false)
    setRecordingLocked(false)

    if (cancel || recordingCancelledRef.current) {
      recordingCancelledRef.current = false
      return
    }
    if (recordingTooLargeRef.current) {
      setError('Le vocal dépasse 2,8 Mo. Enregistre un message plus court.')
      return
    }
    if (!capture.sampleCount) {
      setError('Aucun audio n’a été enregistré.')
      return
    }

    try {
      const blob = encodePcmWav(capture.chunks, capture.sampleRate)
      if (!blob.size || blob.size > 2.8 * 1024 * 1024) {
        throw new Error('Le vocal dépasse 2,8 Mo. Enregistre un message plus court.')
      }
      const duration = Math.max(1, Math.round(capture.sampleCount / capture.sampleRate))
      await sendAudio(blob, duration)
    } catch (audioError) {
      console.error('WhatsApp audio encoding error:', audioError)
      setError(audioError.message || 'Impossible de préparer le vocal enregistré.')
    }
  }

  function handleVoicePointerDown(event) {
    if (sending || recording || event.button > 0) return
    event.preventDefault()
    startRecording()

    function removeListeners() {
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
    function onPointerUp() {
      removeListeners()
      if (recordingCancelledRef.current) return
      lockRecordingForReview()
    }
    function onPointerCancel() {
      removeListeners()
      stopRecording(true)
    }

    window.addEventListener('pointerup', onPointerUp, { once: true })
    window.addEventListener('pointercancel', onPointerCancel, { once: true })
  }

  function lockRecordingForReview() {
    if (!recordingStartRef.current) return
    recordingPressedRef.current = false
    recordingLockedRef.current = true
    setRecordingLocked(true)
  }

  return (
    <CrmShell active="whatsapp" breadcrumb="Messages WhatsApp">
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-4 md:px-6 py-3 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold text-slate-900">Messages WhatsApp</h1>
            <p className="text-[12px] text-slate-500">
              {demoMode ? 'Démonstration — conversations fictives, aucun message réel.' : 'Conversations réelles, liées à chaque numéro WhatsApp.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setGuideModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100/90 border border-emerald-200 text-emerald-800 text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0"
              title="Guide pratique : multi-agents, gratuité et étapes de connexion"
            >
              <WhatsappIcon className="w-3.5 h-3.5" />
              <span>Guide Connexion & Multi-agents</span>
            </button>
            {configured && (
              <span className={`text-[11px] px-2.5 py-1 rounded-full ${realtimeStatus === 'En direct' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {realtimeStatus}
              </span>
            )}
            {quota && (
              <div className="text-[12px] text-slate-700" aria-live="polite">
                Messages ce mois : <strong>{quota.sent}/{quota.limit}</strong>
              </div>
            )}
            {configured && (
              <button
                type="button"
                onClick={() => setCreatingCustomer(true)}
                className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-[12px] font-medium hover:bg-emerald-800"
              >
                Ajouter un client
              </button>
            )}
            {demoMode && selectedCustomer && (
              <button
                type="button"
                onClick={simulateIncomingMessage}
                className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800"
              >
                Simuler message reçu
              </button>
            )}
          </div>
        </div>

        {demoMode && (
          <div role="status" className="mx-4 mt-3 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-[12px] text-sky-900">
            Démo WhatsApp : faux numéros et conversations d’exemple. Les textes et vocaux envoyés ici restent dans cette page et ne contactent ni le client, ni Meta, ni Supabase. Ils disparaissent en rechargeant la page.
          </div>
        )}

        {quota?.warning && (
          <div role="status" className="mx-4 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[12px] text-amber-900">
            Attention : la limite gratuite de WhatsApp approche. {quota.remaining} message(s) restent avant le blocage.
          </div>
        )}
        {quota?.blocked && (
          <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[12px] text-red-900">
            La limite de 1 000 messages gratuits est atteinte. Aucun nouvel envoi ne sera autorisé ce mois-ci.
          </div>
        )}
        {dueTeamReminders.length > 0 && (
          <div role="alert" className="mx-4 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[12px] text-amber-900">
            Rappel d’équipe à faire : {dueTeamReminders.map((reminder) => reminder.title).join(' · ')}
          </div>
        )}
        {error && (
          <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] text-red-800">
            {error}
          </div>
        )}

        {configured === false ? (
          <div className="m-4 md:m-6 p-6 rounded-3xl liquid-glass-card max-w-2xl space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-[16px] font-display font-bold text-slate-950">
                Boîte WhatsApp multi-agents prête à connecter
              </h2>
              <p className="text-[13px] text-slate-600 leading-relaxed">
                Vos relances directes gratuites par vendeuse fonctionnent déjà depuis les fiches clients. Pour recevoir et centraliser les messages entrants dans cette boîte, testez le simulateur multi-agents ou reliez votre ligne WhatsApp Cloud API.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={startDemoSimulator}
                data-testid="wa-enable-demo-btn"
                className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <WhatsappIcon className="w-4 h-4" />
                <span>Tester la boîte multi-agents (Démo)</span>
              </button>
              <a
                href="/settings"
                className="h-9 px-4 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-800 inline-flex items-center whitespace-nowrap shrink-0"
              >
                Configurer les numéros des vendeuses
              </a>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-[520px] grid grid-cols-1 lg:grid-cols-12">
            <aside
              className={`${
                mobileShowThread && selectedCustomer ? 'hidden lg:flex' : 'flex'
              } lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] flex-col min-h-0`}
            >
              <div className="p-3 border-b border-slate-900/[0.05] space-y-2.5">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Chercher un client ou une vendeuse…"
                  aria-label="Chercher un client WhatsApp"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                />
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/55 border border-white/80" role="tablist" aria-label="Filtre des discussions par attribution">
                  {[
                    { id: 'all', label: 'Toutes', count: routingSummary.total },
                    { id: 'mine', label: 'Mes clients', count: routingSummary.mine },
                    { id: 'unassigned', label: 'À traiter', count: routingSummary.unassigned },
                  ].map((tab) => {
                    const activeTab = agentFilterMode === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab}
                        data-testid={`wa-filter-${tab.id}`}
                        onClick={() => {
                          setAgentFilterMode(tab.id)
                          if (tab.id !== 'all') setSelectedAgentFilter('')
                        }}
                        className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 flex items-center justify-center gap-1 transition-colors ${
                          activeTab
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-950 hover:bg-white/75'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className={`font-mono-num text-[10px] ${activeTab ? 'text-emerald-300' : 'text-slate-400'}`}>
                          {tab.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
                {agents.length > 0 && (
                  <select
                    value={selectedAgentFilter}
                    onChange={(event) => {
                      const nextVal = event.target.value
                      setSelectedAgentFilter(nextVal)
                      if (nextVal) setAgentFilterMode('all')
                    }}
                    aria-label="Filtrer par vendeuse"
                    data-testid="wa-agent-filter-select"
                    className="w-full h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-slate-800 outline-none"
                  >
                    <option value="">Toutes les vendeuses ({routingSummary.total})</option>
                    <option value="__unassigned__">Non assignées ({routingSummary.unassigned})</option>
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.shortName || agent.firstName} ({routingSummary.byAgent[agent.id] || 0})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-900/[0.04]">
                {loading ? (
                  <ListSkeleton rows={5} label="Chargement des conversations WhatsApp" />
                ) : visibleCustomers.length === 0 ? (
                  <div className="p-5 space-y-2">
                    <p className="text-[12px] text-slate-500">
                      Aucune conversation dans cette vue pour le moment.
                    </p>
                    {(agentFilterMode !== 'all' || selectedAgentFilter || search) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAgentFilterMode('all')
                          setSelectedAgentFilter('')
                          setSearch('')
                        }}
                        className="text-[12px] font-medium text-emerald-700 hover:underline"
                      >
                        Afficher toutes les discussions
                      </button>
                    )}
                  </div>
                ) : visibleCustomers.map((customer) => {
                  const customerWindow = getWhatsAppCustomerServiceWindow(customer.last_inbound_at, now)
                  return (
                    <button
                      type="button"
                      key={customer.id}
                      onClick={() => selectCustomer(customer)}
                      data-testid={`wa-customer-row-${customer.id}`}
                      className={`w-full px-3.5 py-3 text-left flex gap-2.5 min-h-[56px] ${activeCustomerId === customer.id ? 'bg-white/80' : 'hover:bg-white/45'}`}
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-semibold text-gray-900 shrink-0"
                        style={{ background: getAvatarGradient(customer.name) }}
                      >
                        {getInitials(customer.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2">
                          <span className="text-[13px] font-semibold text-slate-900 truncate">{customer.name}</span>
                          <span className="text-[10.5px] font-mono-num text-slate-400 shrink-0">{formatTime(customer.updated_at)}</span>
                        </span>
                        <span className="block text-[11px] text-slate-500 truncate">
                          {customer.phone_number || customer.whatsapp_user_id}
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2 text-[10.5px]">
                          <span className={customer.assigned_agent_name ? 'text-emerald-800 font-medium truncate' : 'text-amber-700 font-medium truncate'}>
                            {customer.assigned_agent_name ? `Agent : ${customer.assigned_agent_name}` : 'Non assignée'}
                          </span>
                          <span className={`shrink-0 ${customerWindow.open ? 'text-emerald-700' : 'text-slate-400'}`}>
                            {customerWindow.open ? '24 h ouverte' : 'Fermée'}
                          </span>
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </aside>

            <section
              className={`${
                !mobileShowThread && selectedCustomer ? 'hidden lg:flex' : 'flex'
              } lg:col-span-8 xl:col-span-6 flex-col min-h-[420px] bg-white/75 backdrop-blur-xl`}
              aria-label="Conversation WhatsApp"
            >
              {selectedCustomer ? (
                <>
                  <header className="px-4 md:px-5 py-3 border-b border-slate-900/[0.06] bg-white/80 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setMobileShowThread(false)}
                        aria-label="Retour à la liste des discussions"
                        data-testid="wa-mobile-back-btn"
                        className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 px-2 rounded-xl text-slate-700 hover:bg-white/70 inline-flex items-center justify-center shrink-0"
                      >
                        <ChevronIcon direction="left" className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-slate-900 truncate">{selectedCustomer.name}</div>
                        <div className="text-[11.5px] text-slate-500 truncate">
                          {selectedCustomer.phone_number || selectedCustomer.whatsapp_user_id}
                          {' · '}
                          <span className={selectedCustomer.assigned_agent_name ? 'text-emerald-800 font-medium' : 'text-amber-700 font-medium'}>
                            {selectedCustomer.assigned_agent_name ? `Suivi : ${selectedCustomer.assigned_agent_name}` : 'Non assignée'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {currentMemberId && selectedCustomer.assigned_agent_id !== currentMemberId && (
                        <button
                          type="button"
                          disabled={assigning}
                          onClick={() => assignConversation(selectedCustomer.id, currentMemberId)}
                          data-testid="wa-take-over-btn"
                          className="h-8 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[12px] font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          Prendre en charge
                        </button>
                      )}
                      {agents.length > 0 && (
                        <select
                          value={selectedCustomer.assigned_agent_id || ''}
                          disabled={assigning}
                          onChange={(event) => assignConversation(selectedCustomer.id, event.target.value)}
                          aria-label="Assigner cette conversation à un agent"
                          data-testid="wa-assign-select"
                          className="h-8 px-2.5 rounded-lg liquid-glass-input text-[12px] text-slate-800 outline-none shrink-0"
                        >
                          <option value="">Non assignée</option>
                          {agents.map((agent) => (
                            <option key={agent.id} value={agent.id}>
                              Agent : {agent.shortName || agent.firstName}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleForm((current) => ({ ...current, body: current.body || composerText }))
                          setScheduleOpen(true)
                        }}
                        disabled={!serviceWindow.open || !selectedCustomer.whatsapp_opted_in}
                        title={!selectedCustomer.whatsapp_opted_in
                          ? 'Le consentement du client est requis.'
                          : !serviceWindow.open
                            ? 'La fenêtre WhatsApp de 24 h est fermée.'
                            : 'Choisir la date et l’heure de la relance.'}
                        className="h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-slate-800 whitespace-nowrap shrink-0 disabled:opacity-40"
                      >
                        Programmer une relance
                      </button>
                      {whatsappFollowUpUrl ? (
                        <a
                          href={whatsappFollowUpUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Ouvre WhatsApp avec ce contact et le texte préparé. Appuie ensuite sur Envoyer dans WhatsApp."
                          className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <WhatsappIcon className="w-3.5 h-3.5" />
                          Continuer sur WhatsApp
                        </a>
                      ) : (
                          <span
                            title={demoMode
                              ? 'Les numéros de démonstration sont fictifs.'
                              : !selectedCustomer.whatsapp_opted_in
                                ? 'Le consentement du client est requis.'
                                : !serviceWindow.open
                                  ? 'La fenêtre WhatsApp de 24 h est fermée.'
                                  : 'Numéro WhatsApp manquant.'}
                            className="h-8 px-3 rounded-lg bg-slate-100 text-slate-600 text-[12px] inline-flex items-center whitespace-nowrap shrink-0"
                          >
                            {demoMode ? 'Démo · numéro fictif' : 'WhatsApp indisponible'}
                          </span>
                        )}
                      </div>
                    </header>
                    <div className="px-4 py-2 border-b border-slate-900/[0.06] bg-white/60 text-[11.5px]">
                      {serviceWindow.open ? (
                        <span className="text-emerald-800 font-medium">Réponse libre ouverte · expire dans {formatWindowRemaining(serviceWindow.remainingMs)}</span>
                      ) : (
                        <span className="text-amber-800 font-medium">Fenêtre de 24 h fermée · attends un nouveau message du client pour répondre sans modèle.</span>
                      )}
                    </div>
                    <div className="flex-1 overflow-y-auto p-5 space-y-3.5 bg-white/45">
                    {messages.length === 0 ? (
                      <p className="text-center text-[12px] text-slate-500">Aucun message dans cette conversation.</p>
                    ) : messages.map((message) => {
                      const own = message.direction === 'outbound'
                      const senderLabel = own
                        ? resolveOutboundSenderLabel(message, agents, teamSession?.boutiqueName || 'MARYLINE')
                        : selectedCustomer.name
                      return (
                        <div key={message.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                          <div className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed ${own ? 'bg-[#111827] text-white' : 'liquid-glass-card text-slate-800'}`}>
                            {message.media_path ? (
                              <WhatsAppAudioPlayer
                                audioUrl={message.demo_audio_url || `/api/whatsapp/media?id=${encodeURIComponent(message.id)}`}
                                duration={0}
                                label={own ? 'Vocal envoyé' : 'Vocal reçu'}
                                isOwn={own}
                              />
                            ) : message.body}
                          </div>
                          <span className="mt-1 px-1 text-[10.5px] font-medium text-slate-600">
                            {senderLabel} · {formatTime(message.created_at)}
                            {own && message.status ? ` · ${message.status}` : ''}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="p-3.5 border-t border-slate-900/[0.06] bg-white/75">
                    <form onSubmit={sendMessage} className="flex items-end gap-2">
                    <textarea
                      value={composerText}
                      onChange={(event) => setComposerText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault()
                          sendMessage(event)
                        }
                      }}
                      disabled={!serviceWindow.open || quota?.blocked || !selectedCustomer.whatsapp_opted_in || sending}
                      rows={2}
                      placeholder={serviceWindow.open ? 'Écris ta réponse WhatsApp…' : 'Attends le prochain message du client.'}
                      className="w-full px-3 py-2 rounded-xl liquid-glass-input text-[13px] outline-none resize-none disabled:opacity-70"
                    />
                    {recordingLocked ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => stopRecording()}
                          aria-label="Envoyer le vocal enregistré"
                          className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium inline-flex items-center gap-1.5"
                        >
                          Envoyer
                        </button>
                        <button
                          type="button"
                          onClick={() => stopRecording(true)}
                          className="h-10 px-3 rounded-xl liquid-glass-pill text-slate-700 text-[12px] font-medium"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onPointerDown={handleVoicePointerDown}
                        onKeyDown={(event) => {
                          if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
                            event.preventDefault()
                            startRecording()
                          }
                        }}
                        onKeyUp={(event) => {
                          if (event.key === ' ' || event.key === 'Enter') lockRecordingForReview()
                        }}
                        onBlur={() => {
                          if (recordingPressedRef.current) lockRecordingForReview()
                        }}
                        disabled={!serviceWindow.open || quota?.blocked || !selectedCustomer.whatsapp_opted_in || sending || recording}
                        aria-label="Maintenir pour enregistrer un vocal WhatsApp, puis appuyer sur Envoyer"
                        title="Maintenir pour parler · Relâcher pour écouter avant d’envoyer"
                        className={`h-10 px-3 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 disabled:opacity-40 touch-none select-none ${
                          recording ? 'bg-red-600 text-white' : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-700 text-white'
                        }`}
                      >
                        <MicIcon className="w-4 h-4" />
                        {recording ? 'Relâche puis envoie' : 'Vocal'}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!composerText.trim() || !serviceWindow.open || quota?.blocked || !selectedCustomer.whatsapp_opted_in || sending}
                      className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-black text-white text-[12.5px] font-medium disabled:opacity-40"
                    >
                      {sending ? 'Envoi…' : 'Envoyer'}
                    </button>
                    </form>
                    <div className="mt-1 text-[10px] text-slate-500">
                      Les vocaux sont enregistrés en WAV pour rester lisibles dans le CRM. WhatsApp les reçoit comme fichier audio joint, pas comme note vocale native.
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500">
                      Maintiens le micro vert pendant que tu parles, puis relâche. Le vocal n’est pas envoyé tout de suite : appuie ensuite sur « Envoyer » ou « Annuler ».
                    </div>
                    {!selectedCustomer.whatsapp_opted_in && (
                      <p className="mt-2 text-[11px] text-amber-800">Le consentement du client est requis avant l’envoi.</p>
                    )}
                    <div className="mt-2 text-[10.5px] text-slate-500">Les changements de cette conversation sont synchronisés par Supabase Realtime.</div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8 text-center text-[13px] text-slate-500">
                  {loading ? 'Chargement des conversations…' : 'Sélectionne un client ou attends son premier message WhatsApp.'}
                </div>
              )}
            </section>

            <aside className="hidden xl:flex xl:col-span-3 border-l border-slate-900/[0.06] p-4 flex-col gap-4 bg-white/30">
              {selectedCustomer ? (
                <div className="p-4 rounded-2xl liquid-glass-card space-y-2">
                  <div className="text-[11px] text-slate-500">Fiche client WhatsApp</div>
                  <div className="text-[14px] font-semibold text-slate-900">{selectedCustomer.name}</div>
                  <div className="text-[12px] text-slate-600">{selectedCustomer.phone_number || selectedCustomer.whatsapp_user_id}</div>
                  <div className="text-[11px] text-slate-600">
                    Responsable :{' '}
                    <strong className="text-slate-900">
                      {selectedCustomer.assigned_agent_name || 'Non assignée'}
                    </strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Dernier message client : {selectedCustomer.last_inbound_at ? new Date(selectedCustomer.last_inbound_at).toLocaleString('fr-FR') : 'aucun'}
                  </div>
                  <div className="text-[11px] text-slate-500">Consentement : {selectedCustomer.whatsapp_opted_in ? 'confirmé' : 'à confirmer'}</div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl liquid-glass-card text-[12.5px] text-slate-500">Les informations du client apparaîtront ici.</div>
              )}
              {usage && (
                <div className="p-4 rounded-2xl liquid-glass-card space-y-1">
                  <div className="text-[12px] font-medium text-slate-900">Quota de messages de service</div>
                  <div className="text-[12px] text-slate-600">{usage.sent} utilisés · {usage.remaining} restants</div>
                  <div className="text-[10.5px] text-slate-500">Limite volontaire du CRM : aucun envoi après 1 000 ce mois-ci.</div>
                </div>
              )}
              {selectedCustomer && (
                <>
                  <section className="p-4 rounded-2xl liquid-glass-card space-y-3">
                    <div>
                      <h2 className="text-[12px] font-semibold text-slate-900">Rappel pour l’équipe</h2>
                      <p className="mt-1 text-[10.5px] text-slate-500">
                        Rappel interne dans le CRM : aucun message ne sera envoyé au client.
                      </p>
                    </div>
                    <form onSubmit={createTeamReminder} className="space-y-2">
                      <input
                        required
                        maxLength={200}
                        value={reminderForm.title}
                        onChange={(event) => setReminderForm((current) => ({ ...current, title: event.target.value }))}
                        placeholder="Ex. Appeler pour confirmer la taille"
                        aria-label="Objet du rappel d’équipe"
                        className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[11px]"
                      />
                      <input
                        required
                        type="datetime-local"
                        min={formatLocalDateTimeInput(now)}
                        value={reminderForm.remindAt}
                        onChange={(event) => setReminderForm((current) => ({ ...current, remindAt: event.target.value }))}
                        aria-label="Date et heure du rappel d’équipe"
                        className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[10.5px]"
                      />
                      <button
                        type="submit"
                        disabled={!reminderForm.title.trim() || !reminderForm.remindAt}
                        className="h-8 px-3 rounded-lg bg-slate-800 text-white text-[11px] disabled:opacity-40"
                      >
                        Créer le rappel interne
                      </button>
                    </form>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {teamReminders.length === 0 ? (
                        <p className="text-[10.5px] text-slate-500">Aucun rappel d’équipe prévu pour ce client.</p>
                      ) : teamReminders.map((reminder) => {
                        const due = reminder.status === 'pending' && new Date(reminder.remind_at).getTime() <= now
                        return (
                          <div key={reminder.id} className="border-t border-slate-900/[0.06] pt-2 text-[10.5px]">
                            <div className={due ? 'font-medium text-amber-800' : 'text-slate-600'}>
                              {new Date(reminder.remind_at).toLocaleString('fr-FR')} · {due ? 'À faire maintenant' : reminder.status === 'pending' ? 'À venir' : reminder.status === 'done' ? 'Terminé' : 'Annulé'}
                            </div>
                            <div className="text-slate-800 break-words">{reminder.title}</div>
                            {reminder.status === 'pending' && (
                              <div className="mt-1 flex gap-3">
                                <button type="button" onClick={() => updateTeamReminder(reminder.id, 'done')} className="text-emerald-700">
                                  Terminé
                                </button>
                                <button type="button" onClick={() => updateTeamReminder(reminder.id, 'cancelled')} className="text-red-700">
                                  Annuler
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>

                  <section className="p-4 rounded-2xl liquid-glass-card space-y-3">
                    <h2 className="text-[12px] font-semibold text-slate-900">Commandes de ce client</h2>
                    <form onSubmit={createOrder} className="space-y-2">
                      <input
                        required
                        value={orderForm.item}
                        onChange={(event) => setOrderForm((current) => ({ ...current, item: event.target.value }))}
                        placeholder="Article ou note"
                        aria-label="Article commandé"
                        className="w-full h-8 px-2 rounded-lg liquid-glass-input text-[11px]"
                      />
                      <div className="flex gap-2">
                        <input
                          required
                          type="number"
                          min="0"
                          step="1"
                          value={orderForm.amount}
                          onChange={(event) => setOrderForm((current) => ({ ...current, amount: event.target.value }))}
                          placeholder="Montant CFA"
                          aria-label="Montant de la commande"
                          className="min-w-0 flex-1 h-8 px-2 rounded-lg liquid-glass-input text-[11px]"
                        />
                        <button type="submit" className="h-8 px-2 rounded-lg bg-slate-900 text-white text-[11px]">Créer</button>
                      </div>
                    </form>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {orders.length === 0 ? (
                        <p className="text-[10.5px] text-slate-500">Aucune commande.</p>
                      ) : orders.map((order) => (
                        <div key={order.id} className="border-t border-slate-900/[0.06] pt-2 space-y-1">
                          <div className="flex justify-between gap-2 text-[10.5px]">
                            <span className="font-medium text-slate-800">{order.order_number}</span>
                            <span>{Number(order.total_amount).toLocaleString('fr-FR')} CFA</span>
                          </div>
                          {order.notes && <p className="text-[10px] text-slate-500">{order.notes}</p>}
                          <select
                            value={order.status}
                            onChange={(event) => changeOrderStatus(order.id, event.target.value)}
                            aria-label={`Statut de la commande ${order.order_number}`}
                            className="h-7 w-full rounded-md liquid-glass-input text-[10.5px]"
                          >
                            {['pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled'].map((status) => (
                              <option key={status} value={status}>{status}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </section>

                </>
              )}
            </aside>
          </div>
        )}
      </div>

      {scheduleOpen && selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatsapp-schedule-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setScheduleOpen(false)
          }}
        >
          <section className="w-full max-w-lg max-h-[90vh] overflow-y-auto liquid-glass-modal rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="whatsapp-schedule-title" className="text-[16px] font-semibold text-slate-900">Programmer une relance WhatsApp</h2>
                <p className="mt-1 text-[12px] text-slate-600">
                  Pour {selectedCustomer.name}. Le message sera envoyé à l’heure choisie si les 24 h sont encore ouvertes.
                </p>
              </div>
              <button type="button" onClick={() => setScheduleOpen(false)} className="text-[12px] text-slate-500">
                Fermer
              </button>
            </div>
            <p className="text-[11px] text-slate-600">
              Cette programmation utilise l’envoi WhatsApp du CRM, pas le bouton « Continuer sur WhatsApp ». Le planificateur Supabase doit être activé pour l’envoi automatique réel.
            </p>
            {demoMode && (
              <p role="status" className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] text-sky-900">
                En démo, la programmation est fictive et n’envoie aucun message réel.
              </p>
            )}
            <form onSubmit={createScheduledMessage} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Message texte (optionnel si vocal)</span>
                <textarea
                  maxLength={4096}
                  value={scheduleForm.body}
                  onChange={(event) => setScheduleForm((current) => ({ ...current, body: event.target.value }))}
                  placeholder="Écris ta relance…"
                  className="w-full min-h-20 px-3 py-2 rounded-lg liquid-glass-input text-[13px] resize-y"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-slate-700">Section vocale (optionnelle)</span>
                {scheduleAudioBlob ? (
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl liquid-glass-card">
                    <WhatsAppAudioPlayer
                      audioUrl={scheduleAudioUrl}
                      duration={scheduleAudioDuration}
                      label="Vocal programmé"
                      isOwn={true}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleAudioBlob(null)
                        setScheduleAudioUrl('')
                        setScheduleAudioDuration(0)
                      }}
                      className="text-[11px] text-red-700 hover:underline shrink-0"
                    >
                      Supprimer
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={scheduleRecording ? () => stopScheduleRecording() : startScheduleRecording}
                      className={`h-9 px-3 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 ${
                        scheduleRecording ? 'bg-red-600 text-white animate-pulse' : 'liquid-glass-pill text-slate-800 hover:bg-white'
                      }`}
                    >
                      <MicIcon className="w-4 h-4" />
                      <span>{scheduleRecording ? 'Arrêter l’enregistrement' : 'Enregistrer un vocal'}</span>
                    </button>
                    {scheduleRecording && (
                      <span className="text-[11px] text-red-700 font-medium animate-pulse">Enregistrement en cours…</span>
                    )}
                  </div>
                )}
              </div>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-700">Date et heure *</span>
                <input
                  required
                  type="datetime-local"
                  min={formatLocalDateTimeInput(now)}
                  max={serviceWindow.closesAt ? formatLocalDateTimeInput(new Date(serviceWindow.closesAt).getTime() - 60000) : undefined}
                  value={scheduleForm.scheduledFor}
                  onChange={(event) => setScheduleForm((current) => ({ ...current, scheduledFor: event.target.value }))}
                  className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[12px]"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={!serviceWindow.open || !selectedCustomer.whatsapp_opted_in || (!scheduleForm.body.trim() && !scheduleAudioBlob) || !scheduleForm.scheduledFor}
                  className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-[12px] font-medium disabled:opacity-40"
                >
                  Programmer le message
                </button>
                {demoMode && (
                  <button
                    type="button"
                    onClick={runScheduledDemo}
                    className="h-9 px-3 rounded-lg liquid-glass-pill text-[12px] text-slate-800"
                  >
                    Tester la programmation
                  </button>
                )}
              </div>
              {!serviceWindow.open && (
                <p className="text-[11px] text-amber-800">La fenêtre de réponse de 24 h est fermée : attends un nouveau message du client.</p>
              )}
              {!selectedCustomer.whatsapp_opted_in && (
                <p className="text-[11px] text-amber-800">Le consentement du client est requis avant de programmer un envoi.</p>
              )}
            </form>
            <div className="space-y-2">
              <h3 className="text-[12px] font-semibold text-slate-800">Messages programmés</h3>
              {scheduledMessages.length === 0 ? (
                <p className="text-[11px] text-slate-500">Aucune relance programmée pour ce client.</p>
              ) : scheduledMessages.map((message) => (
                <div key={message.id} className="border-t border-slate-900/[0.06] pt-2 text-[11px] space-y-1">
                  <div className="text-slate-600">{new Date(message.scheduled_for).toLocaleString('fr-FR')} · {message.status}</div>
                  {message.media_path || message.audio ? (
                    <WhatsAppAudioPlayer
                      audioUrl={message.demo_audio_url || message.audio?.demoAudioUrl || `/api/whatsapp/media?id=${encodeURIComponent(message.id)}`}
                      duration={message.duration || message.audio?.duration || 0}
                      label="Vocal programmé"
                      isOwn={true}
                    />
                  ) : (
                    <div className="text-slate-800 break-words">{message.body}</div>
                  )}
                  {message.status === 'pending' && (
                    <button type="button" onClick={() => cancelScheduledMessage(message.id)} className="mt-1 text-red-700">Annuler</button>
                  )}
                  {message.error_message && <div className="text-red-700">{message.error_message}</div>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {creatingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm">
          <form onSubmit={addCustomer} className="w-full max-w-md liquid-glass-modal rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-slate-900">Ajouter un client WhatsApp</h2>
              <button type="button" onClick={() => setCreatingCustomer(false)} className="text-[12px] text-slate-500">Fermer</button>
            </div>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Nom du client</span>
              <input
                value={customerForm.name}
                onChange={(event) => setCustomerForm((current) => ({ ...current, name: event.target.value }))}
                className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px]"
                placeholder="Ex. Awa Traoré"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-slate-700">Numéro WhatsApp international *</span>
              <input
                required
                value={customerForm.phoneNumber}
                onChange={(event) => setCustomerForm((current) => ({ ...current, phoneNumber: event.target.value }))}
                className="w-full h-10 px-3 rounded-lg liquid-glass-input text-[13px]"
                placeholder="2250700000000"
                inputMode="tel"
              />
            </label>
            <label className="flex gap-2 text-[12px] text-slate-700">
              <input
                type="checkbox"
                checked={customerForm.optedIn}
                onChange={(event) => setCustomerForm((current) => ({ ...current, optedIn: event.target.checked }))}
                required
              />
              <span>Le client m’a explicitement autorisé à le contacter sur WhatsApp.</span>
            </label>
            <button type="submit" disabled={creatingCustomer} className="w-full h-10 rounded-xl bg-emerald-700 text-white text-[13px] font-medium disabled:opacity-50">
              {creatingCustomer ? 'Enregistrement…' : 'Enregistrer le client'}
            </button>
          </form>
        </div>
      )}
      {guideModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatsapp-guide-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setGuideModalOpen(false)
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto liquid-glass-modal rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] pb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <WhatsappIcon className="w-5 h-5" />
                </span>
                <div>
                  <h2 id="whatsapp-guide-title" className="text-[17px] font-semibold text-slate-900">
                    Guide WhatsApp : Multi-Agents, Gratuité & Connexion
                  </h2>
                  <p className="text-[12px] text-slate-500">
                    Tout ce qu’il faut savoir pour votre rendez-vous et la mise en service client.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="text-[12px] font-medium text-slate-500 hover:text-slate-900 px-2 py-1 rounded-lg hover:bg-slate-100/75"
              >
                Fermer
              </button>
            </div>

            <div className="space-y-4 text-[13px] text-slate-700 leading-relaxed">
              {/* Point 1: Multi-agents */}
              <div className="p-4 rounded-xl bg-white/70 border border-white shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold text-[13.5px]">
                  <span>1. Plusieurs agents avec chacun son propre numéro WhatsApp</span>
                </div>
                <p>
                  Dans ce CRM, **chaque membre de l’équipe (propriétaire et commerciaux) possède son propre espace privé** sécurisé par un code PIN à 4 chiffres (ex: Maryline, Fatou, Aïcha, Moussa) :
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[12.5px] text-slate-600">
                  <li>
                    <strong>Numéro WhatsApp de chaque agent :</strong> Vous pouvez renseigner le numéro mobile personnel/pro de chaque agent dans <strong>Paramètres → Équipe & Codes PIN</strong>.
                  </li>
                  <li>
                    <strong>Relances directes :</strong> Quand un agent est sur une cliente dans <em>Prospects</em> ou <em>Relances</em>, il clique sur « Contacter sur WhatsApp » : le message pré-rempli s’ouvre directement depuis <strong>son propre téléphone WhatsApp</strong>.
                  </li>
                  <li>
                    <strong>Boîte de réception centrale :</strong> Cet écran centralise tous les messages de la boutique. Tout le monde peut voir l’historique des clientes et les commandes en cours.
                  </li>
                </ul>
              </div>

              {/* Point 2: Gratuité */}
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold text-[13.5px]">
                  <span>2. Est-ce que c’est payant ou gratuit ?</span>
                </div>
                <ul className="list-disc pl-5 space-y-1.5 text-[12.5px] text-emerald-900">
                  <li>
                    <strong>Relances directes depuis le CRM (wa.me) : 100% GRATUIT et ILLIMITÉ.</strong> Aucun abonnement, aucun compte développeur, chaque agent utilise son application WhatsApp habituelle.
                  </li>
                  <li>
                    <strong>API Cloud officielle Meta : 1 000 conversations de service GRATUITES chaque mois.</strong> Meta n’exige aucun paiement pour démarrer. Pour une boutique comme MARYLINE, 1 000 discussions par mois suffisent amplement sans débourser un centime.
                  </li>
                  <li>
                    <strong>Démonstration actuelle :</strong> Le CRM intègre un simulateur interactif complet pour tester vocaux, commandes et relances immédiatement devant le propriétaire.
                  </li>
                </ul>
              </div>

              {/* Point 3: Que faire après la signature */}
              <div className="p-4 rounded-xl bg-white/70 border border-white shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-[13.5px]">
                  <span>3. Que faire après avoir signé le contrat ? (Mise en route)</span>
                </div>
                <ol className="list-decimal pl-5 space-y-1.5 text-[12.5px] text-slate-600">
                  <li>
                    <strong>Collecter les numéros :</strong> Demandez simplement au propriétaire le numéro WhatsApp de la boutique et les numéros de chaque vendeuse/agent.
                  </li>
                  <li>
                    <strong>Les enregistrer dans le CRM :</strong> Allez dans <strong>Paramètres → Équipe commerciale & Codes PIN</strong> pour ajouter les collaborateurs et leurs numéros (ou donnez-les-moi et je les intègre pour vous).
                  </li>
                  <li>
                    <strong>Connexion API Meta (Optionnelle) :</strong> Si l’entreprise souhaite connecter le numéro officiel central au serveur, il suffit de suivre les 4 étapes du guide <code>SETUP_WHATSAPP.md</code> (création gratuite d’un compte Meta Developers).
                  </li>
                </ol>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-emerald-950/[0.08]">
              <a
                href="/settings"
                className="h-9 px-4 rounded-xl liquid-glass-btn-primary text-white text-[12.5px] font-medium inline-flex items-center gap-1.5"
              >
                <span>Gérer les agents & numéros</span>
              </a>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="h-9 px-4 rounded-xl liquid-glass-pill text-[12.5px] font-medium text-slate-700 hover:text-slate-900"
              >
                J’ai compris
              </button>
            </div>
          </div>
        </div>
      )}
    </CrmShell>
  )
}
