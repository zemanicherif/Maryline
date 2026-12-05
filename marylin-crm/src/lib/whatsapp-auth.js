import { getWorkerPublicById } from './database'
import { getSessionMemberIdFromRequest } from './server-auth'
import { memberHasPermission } from './auth-session'
import { createWhatsAppRealtimeToken } from './whatsapp-jwt'

export { createWhatsAppRealtimeToken }

export async function getWhatsAppMemberFromRequest(req) {
  const memberId = getSessionMemberIdFromRequest(req)
  if (!memberId) return null
  const member = await getWorkerPublicById(memberId)
  return member && member.active !== false && memberHasPermission(member, 'messages') ? member : null
}

export function getWhatsAppRealtimeClientConfig() {
  const url = process.env.SUPABASE_URL?.trim()
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) {
    throw new Error('Configure SUPABASE_URL et SUPABASE_ANON_KEY pour activer les mises à jour WhatsApp en direct.')
  }
  return { url: url.replace(/\/+$/, ''), anonKey }
}
