import { useCallback, useEffect, useMemo, useState } from 'react'
import CrmShell from '../components/CrmShell'
import WhatsAppAudioPlayer from '../components/WhatsAppAudioPlayer'
import { getInitials, getAvatarGradient } from '../lib/crm-metrics'
import {
  getWhatsAppCustomerServiceWindow,
  getWhatsAppQuotaState,
} from '../lib/whatsapp-rules'
import { subscribeToWhatsAppChanges } from '../lib/whatsapp-realtime'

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

export default function WhatsAppPage() {
  const [customers, setCustomers] = useState([])
  const [messages, setMessages] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [activeCustomerId, setActiveCustomerId] = useState('')
  const [usage, setUsage] = useState(null)
  const [configured, setConfigured] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState('Connexion en cours…')
  const [now, setNow] = useState(Date.now())

  const loadConversation = useCallback(async (customerId) => {
    const url = customerId
      ? `/api/whatsapp/conversations?customerId=${encodeURIComponent(customerId)}`
      : '/api/whatsapp/conversations'
    const response = await fetch(url)
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Impossible de charger la conversation WhatsApp.')
    setConfigured(Boolean(data.configured))
    setCustomers(data.customers || [])
    setUsage(data.usage || null)
    if (customerId) {
      setSelectedCustomer(data.selectedCustomer || null)
      setMessages(data.messages || [])
    } else {
      setSelectedCustomer(null)
      setMessages([])
    }
    return data
  }, [])

  const refreshConversation = useCallback(async () => {
    try {
      await loadConversation(activeCustomerId || undefined)
      setError('')
    } catch (loadError) {
      console.error('WhatsApp conversation refresh error:', loadError)
      setError(loadError.message || 'Impossible d’actualiser la conversation.')
    }
  }, [activeCustomerId, loadConversation])

  useEffect(() => {
    let cancelled = false
    async function initialize() {
      try {
        const data = await loadConversation()
        if (cancelled) return
        if (data.configured && data.customers?.length) {
          setActiveCustomerId(data.customers[0].id)
          await loadConversation(data.customers[0].id)
        }
      } catch (loadError) {
        if (!cancelled) {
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
  }, [loadConversation])

  useEffect(() => {
    if (!configured) return undefined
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
  }, [configured, refreshConversation])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const visibleCustomers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr')
    if (!query) return customers
    return customers.filter((customer) =>
      [customer.name, customer.phone_number]
        .some((value) => String(value || '').toLocaleLowerCase('fr').includes(query))
    )
  }, [customers, search])

  const serviceWindow = getWhatsAppCustomerServiceWindow(selectedCustomer?.last_inbound_at, now)
  const quota = usage ? getWhatsAppQuotaState(usage.sent) : null

  async function selectCustomer(customer) {
    setActiveCustomerId(customer.id)
    setSelectedCustomer(customer)
    setMessages([])
    setError('')
    try {
      await loadConversation(customer.id)
    } catch (loadError) {
      console.error('WhatsApp customer load error:', loadError)
      setError(loadError.message || 'Impossible de charger ce client.')
    }
  }

  return (
    <CrmShell active="whatsapp" breadcrumb="WhatsApp Business">
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-4 md:px-6 py-3 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold text-slate-900">WhatsApp Business</h1>
            <p className="text-[12px] text-slate-500">Conversations réelles, liées à chaque numéro WhatsApp.</p>
          </div>
          <div className="flex items-center gap-3">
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
          </div>
        </div>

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
        {error && (
          <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] text-red-800">
            {error}
          </div>
        )}

        {configured === false ? (
          <div className="m-4 p-6 rounded-2xl liquid-glass-card space-y-2">
            <h2 className="text-[15px] font-semibold text-slate-900">WhatsApp n’est pas encore configuré</h2>
            <p className="text-[13px] text-slate-600">
              Ajoute les variables Meta et Supabase dans Vercel, puis exécute les deux migrations SQL. Le guide de configuration est dans le dépôt.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-[520px] grid grid-cols-1 lg:grid-cols-12">
            <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] flex flex-col min-h-0">
              <div className="p-3 border-b border-slate-900/[0.05]">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Chercher un client…"
                  aria-label="Chercher un client WhatsApp"
                  className="w-full h-9 px-3 rounded-lg liquid-glass-input text-[12.5px] outline-none"
                />
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-900/[0.04]">
                {loading ? (
                  <p className="p-5 text-[12px] text-slate-500">Chargement…</p>
                ) : visibleCustomers.length === 0 ? (
                  <p className="p-5 text-[12px] text-slate-500">Aucune conversation reçue pour le moment.</p>
                ) : visibleCustomers.map((customer) => (
                  <button
                    type="button"
                    key={customer.id}
                    onClick={() => selectCustomer(customer)}
                    className={`w-full px-3.5 py-3 text-left flex gap-2.5 ${activeCustomerId === customer.id ? 'bg-white/80' : 'hover:bg-white/45'}`}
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
                        <span className="text-[10.5px] text-slate-400 shrink-0">{formatTime(customer.updated_at)}</span>
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">{customer.phone_number || customer.whatsapp_user_id}</span>
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            <section className="lg:col-span-8 xl:col-span-6 flex flex-col min-h-[420px] bg-white/20" aria-label="Conversation WhatsApp">
              {selectedCustomer ? (
                <>
                  <header className="px-5 py-3 border-b border-slate-900/[0.06] bg-white/35">
                    <div className="text-[14px] font-semibold text-slate-900">{selectedCustomer.name}</div>
                    <div className="text-[11.5px] text-slate-500">{selectedCustomer.phone_number || selectedCustomer.whatsapp_user_id}</div>
                  </header>
                  <div className="px-4 py-2 border-b border-slate-900/[0.06] text-[11.5px]">
                    {serviceWindow.open ? (
                      <span className="text-emerald-800">Réponse libre ouverte · expire dans {formatWindowRemaining(serviceWindow.remainingMs)}</span>
                    ) : (
                      <span className="text-amber-800">Fenêtre de 24 h fermée · attends un nouveau message du client pour répondre sans modèle.</span>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                    {messages.length === 0 ? (
                      <p className="text-center text-[12px] text-slate-500">Aucun message dans cette conversation.</p>
                    ) : messages.map((message) => {
                      const own = message.direction === 'outbound'
                      return (
                        <div key={message.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                          <div className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed ${own ? 'bg-[#111827] text-white' : 'liquid-glass-card text-slate-800'}`}>
                            {message.media_path ? (
                              <WhatsAppAudioPlayer
                                audioUrl={`/api/whatsapp/media?id=${encodeURIComponent(message.id)}`}
                                duration={0}
                                label={own ? 'Vocal envoyé' : 'Vocal reçu'}
                                isOwn={own}
                              />
                            ) : message.body}
                          </div>
                          <span className="mt-1 px-1 text-[10.5px] text-slate-400">
                            {own ? 'MARYLINE' : selectedCustomer.name} · {formatTime(message.created_at)}
                            {own && message.status ? ` · ${message.status}` : ''}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="p-3.5 border-t border-slate-900/[0.06] bg-white/40">
                    <textarea
                      disabled
                      rows={2}
                      placeholder={serviceWindow.open ? 'La saisie de message sera disponible après la configuration complète.' : 'Attends le prochain message du client.'}
                      className="w-full px-3 py-2 rounded-xl liquid-glass-input text-[13px] outline-none resize-none disabled:opacity-70"
                    />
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
            </aside>
          </div>
        )}
      </div>
    </CrmShell>
  )
}
