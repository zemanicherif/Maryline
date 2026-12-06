import { createClient } from '@supabase/supabase-js'
import { authFetch } from './client-auth'

const REALTIME_TABLES = [
  'whatsapp_customers',
  'whatsapp_messages',
  'whatsapp_orders',
  'whatsapp_scheduled_messages',
  'whatsapp_team_reminders',
  'whatsapp_monthly_usage',
]

export async function subscribeToWhatsAppChanges(onChange, onStatus) {
  const tokenResponse = await authFetch('/api/whatsapp/realtime-token')
  const tokenData = await tokenResponse.json()
  if (!tokenResponse.ok) {
    throw new Error(tokenData.error || 'Impossible de préparer la discussion en direct.')
  }

  let accessToken = tokenData.accessToken
  const supabase = createClient(tokenData.url, tokenData.anonKey, {
    accessToken: async () => accessToken,
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })

  let changeTimer = null
  const channel = supabase.channel('maryline-whatsapp-crm')
  for (const table of REALTIME_TABLES) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      if (changeTimer) window.clearTimeout(changeTimer)
      changeTimer = window.setTimeout(onChange, 200)
    })
  }
  channel.subscribe((status) => {
    onStatus(status === 'SUBSCRIBED', status)
  })

  const refreshTimer = window.setInterval(async () => {
    try {
      const response = await authFetch('/api/whatsapp/realtime-token')
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Le jeton temps réel a expiré.')
      accessToken = data.accessToken
      await supabase.realtime.setAuth(accessToken)
    } catch (error) {
      console.error('WhatsApp realtime token refresh error:', error)
      onStatus(false, 'TOKEN_REFRESH_FAILED')
    }
  }, 40 * 60 * 1000)

  return () => {
    window.clearInterval(refreshTimer)
    if (changeTimer) window.clearTimeout(changeTimer)
    supabase.removeChannel(channel)
  }
}
