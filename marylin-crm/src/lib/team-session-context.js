import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  TEAM_GENERAL_CHANNEL_ID,
  computeTeamUnreadState,
  isDirectChannelForMember,
} from './crm-metrics'
import { TEAM_MEMBERS } from './team-directory'

const STORAGE_KEY = 'maryline_active_team_member_v1'

const TeamSessionContext = createContext(null)

export function TeamSessionProvider({ children }) {
  const [activeMemberId, setActiveMemberIdState] = useState('maryline')
  const [hydrated, setHydrated] = useState(false)
  const [members, setMembers] = useState(TEAM_MEMBERS)
  const [messages, setMessages] = useState([])
  const [notifications, setNotifications] = useState([])
  const [liveToast, setLiveToast] = useState(null)
  const [streamConnected, setStreamConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const toastTimerRef = useRef(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved && saved.trim()) {
        setActiveMemberIdState(saved.trim().toLowerCase())
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true)
    }
  }, [])

  const setActiveMemberId = useCallback((nextId) => {
    const clean = String(nextId || 'maryline').trim().toLowerCase()
    setActiveMemberIdState(clean)
    setLiveToast(null)
    try {
      window.localStorage.setItem(STORAGE_KEY, clean)
    } catch {
      // ignore storage errors
    }
  }, [])

  const refreshTeamChat = useCallback(async (memberIdOverride) => {
    const targetId = String(memberIdOverride || activeMemberId || 'maryline').trim().toLowerCase()
    try {
      const res = await fetch(`/api/team-chat?memberId=${encodeURIComponent(targetId)}`)
      if (!res.ok) return null
      const data = await res.json()
      setMembers(Array.isArray(data.members) && data.members.length > 0 ? data.members : TEAM_MEMBERS)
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
    if (!hydrated) return undefined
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
  }, [hydrated, activeMemberId, refreshTeamChat])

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

    const res = await fetch('/api/team-chat', {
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
    const res = await fetch('/api/team-chat', {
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

  const activeMember = useMemo(
    () => members.find((m) => m.id === activeMemberId) || members[0] || null,
    [members, activeMemberId]
  )

  const dismissLiveToast = useCallback(() => {
    setLiveToast(null)
  }, [])

  const value = useMemo(
    () => ({
      activeMemberId,
      activeMember,
      setActiveMemberId,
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
      activeMemberId,
      activeMember,
      setActiveMemberId,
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

  return (
    <TeamSessionContext.Provider value={value}>
      {children}
    </TeamSessionContext.Provider>
  )
}

export function useTeamSession() {
  return useContext(TeamSessionContext)
}
