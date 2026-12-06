import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  getSessionMemberIdFromRequest,
  isHttpsRequest,
  setSessionCookie,
  signSessionToken,
  verifySessionToken,
} from './server-auth.js'

test('detects HTTPS requests from proxy headers and TLS sockets', () => {
  assert.equal(isHttpsRequest({ headers: { 'x-forwarded-proto': 'https' } }), true)
  assert.equal(isHttpsRequest({ headers: { 'x-forwarded-proto': 'https, http' } }), true)
  assert.equal(isHttpsRequest({ headers: { 'x-forwarded-ssl': 'on' } }), true)
  assert.equal(isHttpsRequest({ socket: { encrypted: true } }), true)
  assert.equal(isHttpsRequest({ headers: { 'x-forwarded-proto': 'http' } }), false)
  assert.equal(isHttpsRequest({ headers: {} }), false)
})

test('emits Partitioned SameSite=None Secure cookies on HTTPS and SameSite=Lax on HTTP', () => {
  const httpsHeaders = {}
  const httpsToken = setSessionCookie(
    { setHeader(name, value) { httpsHeaders[name] = value } },
    'maryline',
    { headers: { 'x-forwarded-proto': 'https' } }
  )

  assert.ok(httpsToken.includes('.'))
  assert.match(httpsHeaders['Set-Cookie'], new RegExp(`^${SESSION_COOKIE_NAME}=`))
  assert.match(httpsHeaders['Set-Cookie'], /HttpOnly/)
  assert.match(httpsHeaders['Set-Cookie'], /SameSite=None; Secure; Partitioned/)

  const clearedHeaders = {}
  clearSessionCookie(
    { setHeader(name, value) { clearedHeaders[name] = value } },
    { headers: { 'x-forwarded-proto': 'https' } }
  )
  assert.match(clearedHeaders['Set-Cookie'], /Max-Age=0/)
  assert.match(clearedHeaders['Set-Cookie'], /SameSite=None; Secure; Partitioned/)

  const httpHeaders = {}
  setSessionCookie(
    { setHeader(name, value) { httpHeaders[name] = value } },
    'fatou',
    { headers: { 'x-forwarded-proto': 'http' } }
  )
  assert.match(httpHeaders['Set-Cookie'], /SameSite=Lax/)
  assert.doesNotMatch(httpHeaders['Set-Cookie'], /SameSite=None|Partitioned/)
})

test('authenticates signed cookies and falls back to Bearer or custom session header', () => {
  const token = signSessionToken('Fatou')
  assert.equal(verifySessionToken(token), 'fatou')

  assert.equal(
    getSessionMemberIdFromRequest({
      cookies: { [SESSION_COOKIE_NAME]: token },
      headers: {},
    }),
    'fatou'
  )

  assert.equal(
    getSessionMemberIdFromRequest({
      headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
    }),
    'fatou'
  )

  assert.equal(
    getSessionMemberIdFromRequest({
      headers: { authorization: `Bearer ${token}` },
    }),
    'fatou'
  )

  assert.equal(
    getSessionMemberIdFromRequest({
      headers: { 'x-maryline-session': token },
    }),
    'fatou'
  )

  assert.equal(
    getSessionMemberIdFromRequest({
      headers: { authorization: 'Bearer invalid.token' },
    }),
    null
  )

  const expiredToken = signSessionToken('maryline', Date.now() - 1000 * 60 * 60 * 24 * 14)
  assert.equal(
    getSessionMemberIdFromRequest({
      headers: { authorization: `Bearer ${expiredToken}` },
    }),
    null
  )
})
