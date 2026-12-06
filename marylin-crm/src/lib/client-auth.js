const STORAGE_KEY = 'maryline_session_token_v1'
let memoryToken = ''

export function setClientSessionToken(token) {
  const clean = String(token || '').trim()
  memoryToken = clean
  if (typeof window === 'undefined') return
  try {
    if (clean) window.sessionStorage.setItem(STORAGE_KEY, clean)
    else window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage restriction errors in strict sandboxed contexts
  }
}

export function getClientSessionToken() {
  if (memoryToken) return memoryToken
  if (typeof window === 'undefined') return ''
  try {
    const stored = String(window.sessionStorage.getItem(STORAGE_KEY) || '').trim()
    if (stored) memoryToken = stored
    return stored
  } catch {
    return ''
  }
}

export function clearClientSessionToken() {
  memoryToken = ''
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function getClientAuthHeaders(extraHeaders = {}) {
  const headers = { ...extraHeaders }
  const token = getClientSessionToken()
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

export function authFetch(input, init = {}) {
  const headers = new Headers(init.headers || {})
  const token = getClientSessionToken()
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  return fetch(input, {
    credentials: 'same-origin',
    ...init,
    headers,
  })
}
