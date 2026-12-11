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
      .update(`maryline-crm-session-v2:${process.cwd()}`)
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

export function isHttpsRequest(req) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  if (forwardedProto === 'https') return true
  if (String(req?.headers?.['x-forwarded-ssl'] || '').trim().toLowerCase() === 'on') return true
  return Boolean(req?.socket?.encrypted)
}

export function getBearerSessionTokenFromRequest(req) {
  if (!req?.headers) return ''
  const authHeader = String(req.headers.authorization || '').trim()
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim()
  }
  const customHeader = String(req.headers['x-maryline-session'] || '').trim()
  return customHeader
}

export function getSessionMemberIdFromRequest(req) {
  if (!req) return null
  const cookies = req.cookies && typeof req.cookies === 'object'
    ? req.cookies
    : parseCookieHeader(req.headers?.cookie || '')
  const cookieMemberId = verifySessionToken(cookies[SESSION_COOKIE_NAME])
  if (cookieMemberId) return cookieMemberId

  const headerToken = getBearerSessionTokenFromRequest(req)
  return verifySessionToken(headerToken)
}

export function buildSessionCookieHeader(value, maxAge, req) {
  const encoded = encodeURIComponent(String(value || ''))
  const securityFlags = isHttpsRequest(req)
    ? 'SameSite=None; Secure; Partitioned'
    : 'SameSite=Lax'
  return `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; ${securityFlags}; Max-Age=${maxAge}`
}

export function setSessionCookie(res, memberId, req) {
  const token = signSessionToken(memberId)
  res.setHeader('Set-Cookie', buildSessionCookieHeader(token, SESSION_TTL_SECONDS, req))
  return token
}

export function clearSessionCookie(res, req) {
  res.setHeader('Set-Cookie', buildSessionCookieHeader('', 0, req))
}
