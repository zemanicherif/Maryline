import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export const THEME_STORAGE_KEY = 'maryline-theme'

const ThemeContext = createContext(null)

function applyDomTheme(nextTheme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const isDark = nextTheme === 'dark'
  root.classList.toggle('dark', isDark)
  root.dataset.theme = nextTheme
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState('light')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      const resolved = saved === 'dark' ? 'dark' : 'light'
      setThemeState(resolved)
      applyDomTheme(resolved)
    } catch {
      applyDomTheme('light')
    }
  }, [])

  const setTheme = useCallback((nextTheme) => {
    const resolved = nextTheme === 'dark' ? 'dark' : 'light'
    setThemeState(resolved)
    applyDomTheme(resolved)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, resolved)
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }, [theme, setTheme])

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
