import test from 'node:test'
import assert from 'node:assert/strict'
import {
  installRouterCancellationGuard,
  isSameRouteHref,
  normalizeRouteHref,
  safeNavigate,
} from './safe-navigation.js'

test('normalizeRouteHref and isSameRouteHref compare route paths cleanly', () => {
  assert.equal(normalizeRouteHref('/dashboard/'), '/dashboard')
  assert.equal(normalizeRouteHref('/'), '/')
  assert.equal(normalizeRouteHref(''), '')
  assert.equal(isSameRouteHref('/dashboard', '/dashboard/'), true)
  assert.equal(isSameRouteHref('/leads?source=tiktok', '/leads'), false)
  assert.equal(isSameRouteHref('', '/'), false)
  assert.equal(isSameRouteHref(undefined, '/'), false)
})

test('safeNavigate skips redundant push to the active route and swallows err.cancelled', async () => {
  let calls = 0
  const sameRouteRouter = {
    asPath: '/dashboard',
    push: () => {
      calls += 1
      return Promise.resolve(true)
    },
  }
  const sameResult = await safeNavigate(sameRouteRouter, '/dashboard')
  assert.equal(sameResult, true)
  assert.equal(calls, 0)

  const cancelledRouter = {
    asPath: '/',
    push: () => Promise.reject(Object.assign(new Error('Abort fetching component for route: "/dashboard"'), { cancelled: true })),
  }
  const cancelledResult = await safeNavigate(cancelledRouter, '/dashboard')
  assert.equal(cancelledResult, false)
})

test('installRouterCancellationGuard rethrows err.cancelled silently without invoking original error logger', async () => {
  let originalCalled = 0
  const fakeRouterSingleton = {
    router: {
      async handleRouteInfoError(err) {
        originalCalled += 1
        throw err
      },
    },
  }
  assert.equal(installRouterCancellationGuard(fakeRouterSingleton), true)
  assert.equal(installRouterCancellationGuard(fakeRouterSingleton), true)

  await assert.rejects(
    () => fakeRouterSingleton.router.handleRouteInfoError(Object.assign(new Error('Abort'), { cancelled: true })),
    (err) => err?.cancelled === true
  )
  assert.equal(originalCalled, 0)

  await assert.rejects(
    () => fakeRouterSingleton.router.handleRouteInfoError(new Error('Real network failure')),
    /Real network failure/
  )
  assert.equal(originalCalled, 1)
})
