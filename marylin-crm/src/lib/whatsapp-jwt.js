import crypto from 'node:crypto'

export function createWhatsAppRealtimeToken(memberId, nowMs = Date.now()) {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim()
  if (!secret) {
    throw new Error('Configure SUPABASE_JWT_SECRET pour activer les mises à jour WhatsApp en direct.')
  }
  const nowSeconds = Math.floor(nowMs / 1000)
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({
    aud: 'authenticated',
    role: 'authenticated',
    sub: crypto.randomUUID(),
    iat: nowSeconds,
    exp: nowSeconds + 60 * 60,
    app_metadata: {
      maryline_workspace: 'true',
      crm_member_id: String(memberId || ''),
    },
  })).toString('base64url')
  const content = `${header}.${payload}`
  const signature = crypto.createHmac('sha256', secret).update(content).digest('base64url')
  return `${content}.${signature}`
}
