import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import {
  TEAM_GENERAL_CHANNEL_ID,
  computeTeamUnreadState,
  isDirectChannelForMember,
} from './crm-metrics'
import {
  getFirstAllowedRoute,
  getNavKeyForPath,
  memberHasPermission,
} from './auth-session'
import {
  authFetch,
  clearClientSessionToken,
  setClientSessionToken,
} from './client-auth'
import { safeNavigate } from './safe-navigation'
import MemberPinLoginScreen from '../components/MemberPinLoginScreen'
import OwnerSetupScreen from '../components/OwnerSetupScreen'
import LoginSplashReveal from '../components/LoginSplashReveal'

const TeamSessionContext = createContext(null)

export function TeamSessionProvider({ children }) {
  let router = null
  try {
    router = useRouter()
  } catch {
    router = null
  }
  const [mounted, setMounted] = useState(false)
  const [authLoading, setAuthLoading] = useState(true)
  const [initialized, setInitialized] = useState(true)
  const [boutiqueName, setBoutiqueName] = useState('MARYLINE')
  const [boutiqueSubtitle, setBoutiqueSubtitle] = useState('FP ONLINE STORE')
  const [authenticated, setAuthenticated] = useState(false)
  const [activeMember, setActiveMember] = useState(null)
  const [members, setMembers] = useState([])
  const [messages, setMessages] = useState([])
  const [notifications, setNotifications] = useState([])
  const [liveToast, setLiveToast] = useState(null)
  const [streamConnected, setStreamConnected] = useState(false)
  const [loading, setLoading] = useState(false)
  const [showLoginSplash, setShowLoginSplash] = useState(false)
  const [splashMember, setSplashMember] = useState(null)
  const toastTimerRef = useRef(null)

  const activeMemberId = activeMember?.id || ''

  const refreshSession = useCallback(async () => {
    try {
      const res = await authFetch('/api/auth/session')
      if (!res.ok) return null
      const data = await res.json()
      setInitialized(Boolean(data.initialized))
      setBoutiqueName(String(data.boutiqueName || '').trim())
      setBoutiqueSubtitle(String(data.boutiqueSubtitle || '').trim())
      if (data.authenticated && data.member) {
        if (data.sessionToken) setClientSessionToken(data.sessionToken)
        setAuthenticated(true)
        setActiveMember(data.member)
      } else {
        clearClientSessionToken()
        setAuthenticated(false)
        setActiveMember(null)
        setMessages([])
        setNotifications([])
        setMembers([])
      }
      return data
    } catch {
      return null
    } finally {
      setAuthLoading(false)
    }
  }, [])

  useEffect(() => {
    setMounted(true)
    refreshSession()
  }, [refreshSession])

  const loginWithCredentials = useCallback(async (firstName, pin) => {
    const res = await authFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName, pin }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Connexion impossible.')
    }
    if (data.sessionToken) setClientSessionToken(data.sessionToken)
    setInitialized(Boolean(data.initialized ?? true))
    setBoutiqueName(String(data.boutiqueName || '').trim())
    setBoutiqueSubtitle(String(data.boutiqueSubtitle || '').trim())
    setSplashMember(data.member)
    setShowLoginSplash(true)
    setActiveMember(data.member)
    setAuthenticated(true)
    setLiveToast(null)
    const fallbackRoute = getFirstAllowedRoute(data.member)
    if (fallbackRoute !== '/' && router?.pathname === '/') {
      safeNavigate(router, fallbackRoute, { replace: true })
    }
    return data.member
  }, [router])

  const setupOwner = useCallback(async (payload) => {
    const res = await authFetch('/api/auth/setup-owner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Création impossible.')
    }
    if (data.sessionToken) setClientSessionToken(data.sessionToken)
    setInitialized(true)
    setBoutiqueName(String(data.boutiqueName || payload.boutiqueName || '').trim())
    setBoutiqueSubtitle(String(data.boutiqueSubtitle || payload.boutiqueSubtitle || '').trim())
    setActiveMember(data.member)
    setAuthenticated(true)
    setLiveToast(null)
    if (router && router.pathname !== '/') {
      safeNavigate(router, '/', { replace: true })
    }
    return data.member
  }, [router])

  const loadDemoWorkspace = useCallback(async () => {
    const res = await authFetch('/api/auth/demo-seed', { method: 'POST' })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Impossible de charger les données de démonstration.')
    }
    if (data.sessionToken) setClientSessionToken(data.sessionToken)
    setInitialized(true)
    setBoutiqueName(String(data.boutiqueName || 'MARYLINE').trim())
    setBoutiqueSubtitle(String(data.boutiqueSubtitle || '').trim())
    setActiveMember(data.member)
    setAuthenticated(true)
    setLiveToast(null)
    if (router && router.pathname !== '/') {
      safeNavigate(router, '/', { replace: true })
    }
    return data.member
  }, [router])

  const resetWorkspaceToBlank = useCallback(async () => {
    const res = await authFetch('/api/auth/reset-workspace', { method: 'POST' })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Opération impossible.')
    }
    await refreshSession()
    return data
  }, [refreshSession])

  const logout = useCallback(async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' })
    } finally {
      clearClientSessionToken()
      setAuthenticated(false)
      setActiveMember(null)
      setMessages([])
      setNotifications([])
      setLiveToast(null)
      if (router && router.pathname !== '/') {
        safeNavigate(router, '/', { replace: true })
      }
      refreshSession()
    }
  }, [refreshSession, router])

  const refreshTeamChat = useCallback(async (memberIdOverride) => {
    const targetId = String(memberIdOverride || activeMemberId || '').trim().toLowerCase()
    if (!targetId) return null
    try {
      const res = await authFetch(`/api/team-chat?memberId=${encodeURIComponent(targetId)}`)
      if (!res.ok) return null
      const data = await res.json()
      setMembers(Array.isArray(data.members) ? data.members : [])
      setMessages(Array.isArray(data.messages) ? data.messages : [])
      setNotifications(Array.isArray(data.notifications) ? data.notifications : [])
      return data
    } catch {
      return null
    } finally {
      setLoading(false)
    }
  }, [activeMemberId])

  useEffect(() => {
    if (!authenticated || !activeMemberId) return undefined
    setLoading(true)
    refreshTeamChat(activeMemberId)

    let es = null
    try {
      es = new EventSource(`/api/team-chat/stream?memberId=${encodeURIComponent(activeMemberId)}`)

      es.addEventListener('connected', () => {
        setStreamConnected(true)
      })

      es.addEventListener('message:created', (event) => {
        try {
          const payload = JSON.parse(event.data || '{}')
          const incomingMsg = payload.message
          const incomingNotifs = Array.isArray(payload.notifications) ? payload.notifications : []

          if (incomingMsg) {
            const visible =
              incomingMsg.channelId === TEAM_GENERAL_CHANNEL_ID ||
              isDirectChannelForMember(incomingMsg.channelId, activeMemberId)
            if (visible) {
              setMessages((prev) => {
                if (prev.some((m) => Number(m.id) === Number(incomingMsg.id))) return prev
                return [...prev, incomingMsg].sort((a, b) =>
                  String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
                )
              })
            }
          }

          if (incomingNotifs.length > 0) {
            const forMe = incomingNotifs.filter(
              (n) => String(n.recipientId || '').toLowerCase() === activeMemberId
            )
            if (forMe.length > 0) {
              setNotifications((prev) => {
                const next = [...prev]
                for (const notif of forMe) {
                  if (!next.some((existing) => Number(existing.id) === Number(notif.id))) {
                    next.unshift(notif)
                  }
                }
                return next
              })

              const latest = forMe[0]
              if (String(latest.senderId || '').toLowerCase() !== activeMemberId) {
                setLiveToast(latest)
                if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
                toastTimerRef.current = window.setTimeout(() => {
                  setLiveToast(null)
                }, 6500)
              }
            }
          }
        } catch {
          // ignore malformed SSE payload
        }
      })

      es.addEventListener('notifications:read', (event) => {
        try {
          const payload = JSON.parse(event.data || '{}')
          if (String(payload.memberId || '').toLowerCase() !== activeMemberId) return
          setNotifications((prev) =>
            prev.map((n) => {
              if (payload.markAllRead) return { ...n, read: true }
              if (payload.notificationId !== undefined && payload.notificationId !== null && Number(n.id) === Number(payload.notificationId)) {
                return { ...n, read: true }
              }
              if (payload.channelId && n.channelId === payload.channelId) {
                return { ...n, read: true }
              }
              return n
            })
          )
        } catch {
          // ignore malformed SSE payload
        }
      })

      es.onerror = () => {
        setStreamConnected(false)
      }
    } catch {
      setStreamConnected(false)
    }

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      if (es) es.close()
      setStreamConnected(false)
    }
  }, [authenticated, activeMemberId, refreshTeamChat])

  const sendTeamMessage = useCallback(async ({
    channelId = TEAM_GENERAL_CHANNEL_ID,
    recipientId = null,
    text,
    type = 'text',
    audioUrl = null,
    duration = 0,
  }) => {
    const cleanText = String(text || '').trim()
    if (!cleanText && !audioUrl) throw new Error('Le message ne peut pas être vide')
    if (!activeMemberId) throw new Error('Connexion requise')

    const res = await authFetch('/api/team-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: activeMemberId,
        channelId,
        recipientId,
        text: cleanText || (type === 'audio' ? '🎤 Message vocal' : ''),
        type,
        audioUrl,
        duration,
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Impossible d’envoyer le message')
    }
    if (data.message) {
      setMessages((prev) => {
        if (prev.some((m) => Number(m.id) === Number(data.message.id))) return prev
        return [...prev, data.message]
      })
    }
    if (data.snapshot?.notifications) {
      setNotifications(data.snapshot.notifications)
    }
    return data
  }, [activeMemberId])

  const markTeamRead = useCallback(async ({ channelId, notificationId, markAllRead = false }) => {
    if (!activeMemberId) return
    const res = await authFetch('/api/team-chat', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: activeMemberId,
        channelId,
        notificationId,
        markAllRead,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      if (data.snapshot?.notifications) {
        setNotifications(data.snapshot.notifications)
      }
    }
  }, [activeMemberId])

  const unreadState = useMemo(
    () => computeTeamUnreadState(notifications, activeMemberId),
    [notifications, activeMemberId]
  )

  const canManageTeam = Boolean(activeMember && activeMember.space === 'proprietaire')

  const hasPermission = useCallback(
    (key) => memberHasPermission(activeMember, key),
    [activeMember]
  )

  const currentPath = router?.isReady ? router.pathname : (typeof window !== 'undefined' ? window.location.pathname : '/')
  const currentNavKey = getNavKeyForPath(currentPath)
  const routeAllowed = !authenticated || memberHasPermission(activeMember, currentNavKey)
  const fallbackRoute = getFirstAllowedRoute(activeMember)

  const dismissLiveToast = useCallback(() => {
    setLiveToast(null)
  }, [])

  const triggerLoginSplash = useCallback((memberOverride) => {
    setSplashMember(memberOverride || activeMember)
    setShowLoginSplash(true)
  }, [activeMember])

  const value = useMemo(
    () => ({
      authLoading,
      initialized,
      boutiqueName,
      boutiqueSubtitle,
      authenticated,
      canManageTeam,
      hasPermission,
      activeMemberId,
      activeMember,
      loginWithCredentials,
      loginWithPin: loginWithCredentials,
      setupOwner,
      loadDemoWorkspace,
      resetWorkspaceToBlank,
      logout,
      refreshSession,
      showLoginSplash,
      triggerLoginSplash,
      members,
      messages,
      notifications,
      unreadState,
      liveToast,
      dismissLiveToast,
      streamConnected,
      loading,
      sendTeamMessage,
      markTeamRead,
      refreshTeamChat,
    }),
    [
      authLoading,
      initialized,
      boutiqueName,
      boutiqueSubtitle,
      authenticated,
      canManageTeam,
      hasPermission,
      activeMemberId,
      activeMember,
      loginWithCredentials,
      setupOwner,
      loadDemoWorkspace,
      resetWorkspaceToBlank,
      logout,
      refreshSession,
      showLoginSplash,
      triggerLoginSplash,
      members,
      messages,
      notifications,
      unreadState,
      liveToast,
      dismissLiveToast,
      streamConnected,
      loading,
      sendTeamMessage,
      markTeamRead,
      refreshTeamChat,
    ]
  )

  if (!mounted) {
    return (
      <TeamSessionContext.Provider value={value}>
        <div className="min-h-screen flex items-center justify-center p-6 text-[13.5px] text-slate-600">
          Chargement de l’application…
        </div>
      </TeamSessionContext.Provider>
    )
  }

  return (
    <TeamSessionContext.Provider value={value}>
      {showLoginSplash && splashMember && (
        <LoginSplashReveal
          member={splashMember}
          boutiqueName={boutiqueName}
          onComplete={() => {
            setShowLoginSplash(false)
            setSplashMember(null)
          }}
        />
      )}
      {currentPath === '/setup-preview' || currentPath === '/setup' ? (
        children
      ) : authLoading ? (
        <div className="min-h-screen flex items-center justify-center p-6 text-[13.5px] text-slate-600">
          Vérification de votre session…
        </div>
      ) : !authenticated ? (
        initialized ? (
          <MemberPinLoginScreen
            boutiqueName={boutiqueName || 'MARYLINE'}
            loading={authLoading}
            onLogin={loginWithCredentials}
          />
        ) : (
          <OwnerSetupScreen
            onSetup={setupOwner}
            onLoadDemo={loadDemoWorkspace}
          />
        )
      ) : !routeAllowed ? (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="w-full max-w-md liquid-glass-modal rounded-3xl p-7 text-center space-y-4 border border-white/85 shadow-xl">
            <h1 className="font-display text-[20px] font-bold text-slate-950">
              Accès réservé
            </h1>
            <p className="text-[13.5px] text-slate-600 leading-relaxed">
              Cette section n’est pas activée sur votre profil. Demandez au propriétaire de l’activer si besoin.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => safeNavigate(router, fallbackRoute, { replace: true })}
                className="h-10 px-4 rounded-xl liquid-glass-btn-primary text-white text-[13px] font-medium"
              >
                Revenir à mon espace
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="h-10 px-4 rounded-xl liquid-glass-pill text-slate-700 text-[13px] font-medium"
              >
                Déconnexion
              </button>
            </div>
          </div>
        </div>
      ) : (
        children
      )}
    </TeamSessionContext.Provider>
  )
}

export function useTeamSession() {
  return useContext(TeamSessionContext)
}
