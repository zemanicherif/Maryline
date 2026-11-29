import crypto from 'node:crypto'

export const SESSION_COOKIE_NAME = 'maryline_member_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim()
  }
  if (!globalThis.__marylineSessionSecret) {
    globalThis.__marylineSessionSecret = crypto
      .createHash('sha256')
      .update(`maryline-crm-session:${process.cwd()}`)
      .digest('hex')
  }
  return globalThis.__marylineSessionSecret
}

export function signSessionToken(memberId, nowMs = Date.now()) {
  const cleanId = String(memberId || '').trim().toLowerCase()
  if (!cleanId) return ''
  const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS
  const payload = Buffer.from(JSON.stringify({ memberId: cleanId, exp })).toString('base64url')
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifySessionToken(token, nowMs = Date.now()) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  if (!payload || !sig) return null

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url')
  const sigBuf = Buffer.from(sig)
  const expectedBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!parsed?.memberId || !parsed?.exp) return null
    if (Math.floor(nowMs / 1000) > Number(parsed.exp)) return null
    return String(parsed.memberId).trim().toLowerCase()
  } catch {
    return null
  }
}

export function parseCookieHeader(cookieHeader = '') {
  const result = {}
  const raw = String(cookieHeader || '')
  if (!raw) return result
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) {
      try {
        result[key] = decodeURIComponent(val)
      } catch {
        result[key] = val
      }
    }
  }
  return result
}

export function getSessionMemberIdFromRequest(req) {
  if (!req) return null
  const cookies = req.cookies && typeof req.cookies === 'object'
    ? req.cookies
    : parseCookieHeader(req.headers?.cookie || '')
  const token = cookies[SESSION_COOKIE_NAME]
  return verifySessionToken(token)
}

export function setSessionCookie(res, memberId) {
  const token = signSessionToken(memberId)
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`
  res.setHeader('Set-Cookie', cookie)
}

export function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  )
}
