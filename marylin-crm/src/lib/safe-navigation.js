export function normalizeRouteHref(href = '') {
  const raw = String(href || '').trim()
  if (!raw) return ''
  if (raw === '/') return '/'
  return raw.replace(/\/+$/, '') || '/'
}

export function isSameRouteHref(currentAsPath, targetHref) {
  const current = normalizeRouteHref(currentAsPath)
  const target = normalizeRouteHref(targetHref)
  if (!current || !target) return false
  return current === target
}

export function safeNavigate(router, href, options = {}) {
  if (!router || !href) return Promise.resolve(false)
  const { replace = false, shallow = false } = options
  const target = String(href)
  if (!shallow && isSameRouteHref(router.asPath, target)) {
    return Promise.resolve(true)
  }
  const method = replace ? 'replace' : 'push'
  const fn = router[method]
  if (typeof fn !== 'function') return Promise.resolve(false)
  const routeOpts = shallow ? { shallow: true } : undefined
  return Promise.resolve(
    routeOpts ? fn.call(router, target, undefined, routeOpts) : fn.call(router, target)
  ).catch((err) => {
    if (err?.cancelled) return false
    throw err
  })
}

export function installRouterCancellationGuard(RouterSingleton) {
  const instance = RouterSingleton?.router
  if (!instance || typeof instance.handleRouteInfoError !== 'function') return false
  if (instance._marylineCancelledGuardInstalled) return true

  const originalHandleRouteInfoError = instance.handleRouteInfoError.bind(instance)
  instance.handleRouteInfoError = function guardedHandleRouteInfoError(
    err,
    pathname,
    query,
    as,
    routeProps,
    loadErrorFail
  ) {
    if (err?.cancelled) {
      return Promise.reject(err)
    }
    return originalHandleRouteInfoError(err, pathname, query, as, routeProps, loadErrorFail)
  }
  instance._marylineCancelledGuardInstalled = true
  return true
}
