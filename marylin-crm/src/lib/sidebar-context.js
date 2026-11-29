import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export const SIDEBAR_STORAGE_KEY = 'maryline.sidebar.collapsed'

export function parseSidebarCollapsed(rawValue) {
  return rawValue === 'true' || rawValue === true
}

export function getNextSidebarCollapsed(current) {
  return !Boolean(current)
}

const SidebarContext = createContext(null)

export function SidebarProvider({ children }) {
  const [collapsed, setCollapsedState] = useState(false)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
      if (saved !== null) {
        setCollapsedState(parseSidebarCollapsed(saved))
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, [])

  const setCollapsed = useCallback((nextOrUpdater) => {
    setCollapsedState((prev) => {
      const next =
        typeof nextOrUpdater === 'function' ? Boolean(nextOrUpdater(prev)) : Boolean(nextOrUpdater)
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {
        // Ignore storage write errors
      }
      return next
    })
  }, [])

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => getNextSidebarCollapsed(prev))
  }, [setCollapsed])

  const value = useMemo(
    () => ({
      collapsed,
      setCollapsed,
      toggleCollapsed,
    }),
    [collapsed, setCollapsed, toggleCollapsed]
  )

  return createElement(SidebarContext.Provider, { value }, children)
}

export function useSidebar() {
  return useContext(SidebarContext)
}
