import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Router, { useRouter } from 'next/router'
import { motion, MotionConfig, AnimatePresence } from 'framer-motion'
import {
  ArrowRightIcon,
  BellIcon,
  ChevronIcon,
  CloseIcon,
  CustomersIcon,
  CurrencyCfaIcon,
  DashboardIcon,
  HomeSparkIcon,
  InboxIcon,
  IntegrationsIcon,
  LeadsIcon,
  LogoutIcon,
  MeetingsIcon,
  MessagesIcon,
  MoonIcon,
  OrdersIcon,
  PlusIcon,
  ProductsIcon,
  SearchIcon,
  SettingsIcon,
  SidebarToggleIcon,
  SunIcon,
  SupportIcon,
  TasksIcon,
  VideoReelIcon,
  WhatsappIcon,
} from './Icons'
import { formatCfa, formatRelativeActivity, getAvatarGradient, getInitials, getStageMeta } from '../lib/crm-metrics'
import {
  createCrmActivityNotifications,
  createCrmScheduledNotifications,
  mergeCrmNotifications,
} from '../lib/crm-business-notifications'
import { authFetch } from '../lib/client-auth'
import { isSameRouteHref, safeNavigate } from '../lib/safe-navigation'
import { useSidebar } from '../lib/sidebar-context'
import { useTeamSession } from '../lib/team-session-context'
import { useTheme } from '../lib/theme-context'

function WorkspaceGlassEmblem({ brandName }) {
  const cleanName = String(brandName || '').trim()
  const isLegacyMaryline = cleanName.toUpperCase() === 'MARYLINE'
  if (isLegacyMaryline) {
    return (
      <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(15,23,20,0.25)] border border-white/80 overflow-hidden">
        <img
          src="/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg"
          alt={`Logo ${cleanName}`}
          className="w-full h-full object-cover scale-[1.12]"
        />
      </span>
    )
  }
  return (
    <span className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white font-display text-[12px] font-bold flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(15,23,20,0.25)] border border-white/80">
      {getInitials(cleanName || 'CRM')}
    </span>
  )
}

export default function CrmShell({
  children,
  active = 'home',
  breadcrumb = 'Accueil/IA',
  leadCount,
  overdueCount,
  workspaceCounts: externalCounts,
  leads = [],
  onSelectLead,
  onNewLead,
}) {
  let router = null
  try {
    router = useRouter()
  } catch {
    router = null
  }
  const sidebarContext = useSidebar()
  const [localCollapsed, setLocalCollapsed] = useState(false)
  const collapsed = sidebarContext ? sidebarContext.collapsed : localCollapsed
  const toggleCollapsed = sidebarContext
    ? sidebarContext.toggleCollapsed
    : () => setLocalCollapsed((prev) => !prev)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileQuickActionsOpen, setMobileQuickActionsOpen] = useState(false)
  const [companyOpen, setCompanyOpen] = useState(true)
  const [supportOpen, setSupportOpen] = useState(true)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [cmdQuery, setCmdQuery] = useState('')
  const [autoCounts, setAutoCounts] = useState(null)
  const [notifOpen, setNotifOpen] = useState(false)
  const [businessNotifications, setBusinessNotifications] = useState([])
  const [notificationSyncError, setNotificationSyncError] = useState('')
  const [nativeNotificationPermission, setNativeNotificationPermission] = useState('unsupported')
  const [pendingHref, setPendingHref] = useState('')
  const notifRef = useRef(null)
  const businessNotificationsRef = useRef([])
  const teamSession = useTeamSession()
  const themeCtx = useTheme()
  const activeMember = teamSession?.activeMember
  const activeMemberId = activeMember?.id || ''
  const activeMemberName = activeMember?.name || activeMember?.shortName || activeMember?.firstName || ''

  useEffect(() => {
    const onStart = (url) => setPendingHref(String(url || ''))
    const onEnd = () => setPendingHref('')
    Router.events.on('routeChangeStart', onStart)
    Router.events.on('routeChangeComplete', onEnd)
    Router.events.on('routeChangeError', onEnd)
    return () => {
      Router.events.off('routeChangeStart', onStart)
      Router.events.off('routeChangeComplete', onEnd)
      Router.events.off('routeChangeError', onEnd)
    }
  }, [])

  function handleGuardedLinkClick(e, targetHref, afterClick) {
    const matchesCurrent = Boolean(router?.asPath) && isSameRouteHref(router.asPath, targetHref)
    const matchesPending = Boolean(pendingHref) && isSameRouteHref(pendingHref, targetHref)
    if (matchesCurrent || matchesPending) {
      e.preventDefault()
      afterClick?.()
      return
    }
    afterClick?.()
  }

  useEffect(() => {
    if (!activeMemberId) {
      businessNotificationsRef.current = []
      setBusinessNotifications([])
      return undefined
    }

    let cancelled = false
    let polling = false
    let previousSnapshot = null
    const storageKey = `maryline_crm_notifications_v1_${String(activeMemberId).toLowerCase()}`

    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) || 'null')
      if (saved && Array.isArray(saved.items)) {
        businessNotificationsRef.current = saved.items
        setBusinessNotifications(saved.items)
      }
      if (saved?.snapshot && typeof saved.snapshot === 'object') previousSnapshot = saved.snapshot
    } catch (error) {
      console.error('Unable to restore CRM notifications:', error)
      setNotificationSyncError('Les anciennes alertes n’ont pas pu être restaurées sur cet appareil.')
    }

    if ('Notification' in window) {
      setNativeNotificationPermission(window.Notification.permission)
    } else {
      setNativeNotificationPermission('unsupported')
    }

    async function pollNotifications() {
      if (cancelled || polling) return
      if (typeof document !== 'undefined' && document.hidden) return
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return
      polling = true
      try {
        const response = await authFetch('/api/notifications')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Impossible d’actualiser les alertes.')
        if (cancelled || !data.snapshot) return

        const now = new Date()
        const events = createCrmActivityNotifications(previousSnapshot, data.snapshot, now, activeMember)
        const scheduled = createCrmScheduledNotifications(data.snapshot, activeMember, now)
        const candidates = [...events, ...scheduled]
        const current = businessNotificationsRef.current
        const knownIds = new Set(current.map((item) => item.id))
        const freshItems = candidates.filter((item) => !knownIds.has(item.id))
        const updated = mergeCrmNotifications(current, candidates)
        businessNotificationsRef.current = updated
        setBusinessNotifications(updated)

        let persistenceFailed = false
        try {
          window.localStorage.setItem(storageKey, JSON.stringify({
            items: updated,
            snapshot: data.snapshot,
          }))
        } catch (error) {
          console.warn('Unable to persist CRM notifications:', error)
          setNotificationSyncError('Les alertes ne peuvent pas être conservées sur cet appareil.')
          persistenceFailed = true
        }

        if (window.Notification?.permission === 'granted' && document.hidden) {
          for (const item of freshItems) {
            try {
              const notification = new window.Notification(item.title, {
                body: item.body,
                tag: item.id,
                icon: '/favicon.ico',
              })
              notification.onclick = () => {
                window.focus()
                if (item.href) router?.push(item.href)
              }
            } catch (error) {
              console.warn('Unable to display browser notification:', error)
              setNotificationSyncError('Une alerte système n’a pas pu être affichée.')
            }
          }
        }

        previousSnapshot = data.snapshot
        if (!persistenceFailed) setNotificationSyncError('')
      } catch (error) {
        if (!cancelled) {
          console.warn('CRM notification refresh skipped:', error?.message || error)
        }
      } finally {
        polling = false
      }
    }

    pollNotifications()
    const intervalId = window.setInterval(pollNotifications, 45000)
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        pollNotifications()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [activeMemberId, activeMemberName, router])

  async function enableBrowserNotifications() {
    if (!('Notification' in window)) {
      setNativeNotificationPermission('unsupported')
      return
    }
    try {
      const permission = await window.Notification.requestPermission()
      setNativeNotificationPermission(permission)
    } catch (error) {
      console.error('Unable to request browser notification permission:', error)
      setNotificationSyncError('Impossible d’activer les alertes dans ce navigateur.')
    }
  }

  function markBusinessNotificationRead(notification) {
    const updated = businessNotificationsRef.current.map((item) =>
      item.id === notification.id ? { ...item, read: true } : item
    )
    businessNotificationsRef.current = updated
    setBusinessNotifications(updated)
    try {
      const storageKey = `maryline_crm_notifications_v1_${String(activeMemberId).toLowerCase()}`
      const saved = JSON.parse(window.localStorage.getItem(storageKey) || '{}')
      window.localStorage.setItem(storageKey, JSON.stringify({ ...saved, items: updated }))
    } catch (error) {
      console.error('Unable to save CRM notification state:', error)
      setNotificationSyncError('Le statut de lecture ne peut pas être conservé sur cet appareil.')
    }
  }

  function markAllBusinessNotificationsRead() {
    const updated = businessNotificationsRef.current.map((item) => ({ ...item, read: true }))
    businessNotificationsRef.current = updated
    setBusinessNotifications(updated)
    try {
      const storageKey = `maryline_crm_notifications_v1_${String(activeMemberId).toLowerCase()}`
      const saved = JSON.parse(window.localStorage.getItem(storageKey) || '{}')
      window.localStorage.setItem(storageKey, JSON.stringify({ ...saved, items: updated }))
    } catch (error) {
      console.error('Unable to save CRM notification state:', error)
      setNotificationSyncError('Le statut de lecture ne peut pas être conservé sur cet appareil.')
    }
  }

  useEffect(() => {
    function handleOutsideClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false)
      }
    }
    if (notifOpen) {
      document.addEventListener('mousedown', handleOutsideClick)
      return () => document.removeEventListener('mousedown', handleOutsideClick)
    }
    return undefined
  }, [notifOpen])

  useEffect(() => {
    let cancelled = false
    fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.workspaceCounts) {
          setAutoCounts(data.workspaceCounts)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [active])

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCmdOpen((prev) => !prev)
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        toggleCollapsed()
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        safeNavigate(router, '/')
      } else if (event.key === 'Escape') {
        setCmdOpen(false)
        setMobileMenuOpen(false)
        setMobileQuickActionsOpen(false)
        setNotifOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [router, toggleCollapsed])

  const counts = externalCounts || autoCounts || {}
  const resolvedLeadsCount = leadCount ?? counts.leadCount ?? leads.length ?? 0
  const resolvedOverdue = overdueCount ?? counts.overdueTasks ?? 0
  const teamUnread = teamSession?.unreadState?.totalUnread ?? counts.teamUnread ?? 0
  const businessUnread = businessNotifications.filter((item) => !item.read).length
  const totalNotificationUnread = teamUnread + businessUnread
  const inboxUnread = (counts.inboxUnread ?? 0) + teamUnread
  const messagesUnread = counts.messagesUnread ?? 0
  const meetingsUpcoming = counts.meetingsUpcoming ?? 0
  const productsCount = counts.productsCount ?? 0
  const ordersActive = counts.ordersActive ?? 0
  const openTickets = counts.openTickets ?? 0

  const boutiqueName = teamSession?.boutiqueName || 'Mon Entreprise'
  const boutiqueSubtitle = teamSession?.boutiqueSubtitle || 'Espace & Pipeline'
  const canAccess = (permKey) => (teamSession?.hasPermission ? teamSession.hasPermission(permKey) : true)

  const mainNav = [
    { href: '/', label: 'Accueil/IA', icon: HomeSparkIcon, key: 'home', permKey: 'mentor', shortcut: '⌘Y' },
    { href: '/dashboard', label: 'Tableau de bord', icon: DashboardIcon, key: 'dashboard', permKey: 'dashboard' },
    { href: '/inbox', label: 'Boîte de réception', icon: InboxIcon, key: 'inbox', permKey: 'inbox', badge: inboxUnread > 0 ? inboxUnread : null, badgeTone: teamUnread > 0 ? 'emerald' : undefined },
    { href: '/whatsapp', label: 'Messages WhatsApp', icon: WhatsappIcon, key: 'whatsapp', permKey: 'messages' },
    { href: '/meetings', label: 'Réunions', icon: MeetingsIcon, key: 'meetings', permKey: 'meetings', badge: meetingsUpcoming > 0 ? meetingsUpcoming : null },
  ].filter((item) => canAccess(item.permKey))

  const companyLinks = [
    { href: '/products', label: 'Catalogue produits', icon: ProductsIcon, key: 'products', permKey: 'products', badge: productsCount > 0 ? productsCount : null },
    { href: '/organic', label: 'Contenus Organiques', icon: VideoReelIcon, key: 'organic', permKey: 'organic' },
    { href: '/orders', label: 'Suivi commandes', icon: OrdersIcon, key: 'orders', permKey: 'orders', badge: ordersActive > 0 ? ordersActive : null, badgeTone: 'emerald' },
    { href: '/caisse', label: 'Caisse & Clôture', icon: CurrencyCfaIcon, key: 'caisse', permKey: 'caisse' },
    { href: '/tasks', label: 'Relances & tâches', icon: TasksIcon, key: 'tasks', permKey: 'tasks', badge: resolvedOverdue > 0 ? resolvedOverdue : null, badgeTone: 'amber' },
    { href: '/leads', label: 'Prospects', icon: LeadsIcon, key: 'leads', permKey: 'leads', badge: resolvedLeadsCount },
    { href: '/customers', label: 'Clients', icon: CustomersIcon, key: 'customers', permKey: 'customers' },
  ].filter((item) => canAccess(item.permKey))

  const supportLinks = [
    { href: '/settings', label: 'Paramètres', icon: SettingsIcon, key: 'settings', permKey: 'settings' },
    { href: '/integrations', label: 'Intégrations', icon: IntegrationsIcon, key: 'integrations', permKey: 'integrations' },
    { href: '/support', label: 'Support & Aide', icon: SupportIcon, key: 'support', permKey: 'support', badge: openTickets > 0 ? openTickets : null },
  ].filter((item) => canAccess(item.permKey))

  const topQuickLinks = [
    { href: '/', label: 'Accueil/IA', key: 'home', permKey: 'mentor' },
    { href: '/dashboard', label: 'Tableau de bord', key: 'dashboard', permKey: 'dashboard' },
    { href: '/products', label: 'Catalogue', key: 'products', permKey: 'products' },
    { href: '/orders', label: 'Commandes', key: 'orders', permKey: 'orders' },
    { href: '/leads', label: 'Prospects', key: 'leads', permKey: 'leads' },
  ].filter((item) => canAccess(item.permKey))

  const mobileThumbLinks = [
    { href: '/whatsapp', label: 'WhatsApp', icon: WhatsappIcon, key: 'whatsapp', permKey: 'messages' },
    { href: '/products', label: 'Catalogue', icon: ProductsIcon, key: 'products', permKey: 'products' },
    {
      href: '/orders',
      label: 'Commandes',
      icon: OrdersIcon,
      key: 'orders',
      permKey: 'orders',
      badge: ordersActive > 0 ? ordersActive : null,
      badgeTone: 'emerald',
    },
    { href: '/caisse', label: 'Caisse', icon: CurrencyCfaIcon, key: 'caisse', permKey: 'caisse' },
    {
      href: '/tasks',
      label: 'Relances',
      icon: TasksIcon,
      key: 'tasks',
      permKey: 'tasks',
      badge: resolvedOverdue > 0 ? resolvedOverdue : null,
      badgeTone: 'amber',
    },
  ].filter((item) => canAccess(item.permKey))

  const mobileThumbGridClass =
    {
      1: 'grid-cols-1',
      2: 'grid-cols-2',
      3: 'grid-cols-3',
      4: 'grid-cols-4',
      5: 'grid-cols-5',
    }[mobileThumbLinks.length] || 'grid-cols-5'

  const matchingLeads = useMemo(() => {
    const q = cmdQuery.trim().toLocaleLowerCase('fr')
    if (!q) return leads.slice(0, 5)
    return leads
      .filter((lead) =>
        [lead.nom, lead.telephone, lead.produit, lead.ville, lead.pays]
          .some((field) => field && String(field).toLocaleLowerCase('fr').includes(q))
      )
      .slice(0, 6)
  }, [cmdQuery, leads])

  const navLinkClass = (isActive, isCollapsedMode) =>
    `accordee-transition relative flex items-center gap-2.5 ${
      isCollapsedMode ? 'justify-center px-0 mx-2' : 'justify-between px-3 mx-2.5'
    } h-[31px] rounded-[10px] text-[12.5px] font-medium whitespace-nowrap shrink-0 ${
      isActive
        ? 'liquid-glass-nav-active text-slate-950 font-semibold'
        : 'text-slate-700 hover:bg-white/60 hover:text-slate-950 hover:shadow-[0_6px_16px_-4px_rgba(10,28,22,0.12)] border border-transparent hover:border-white/80'
    }`

  const renderBadge = (item) => {
    if (item.badge === undefined || item.badge === null) return null
    if (item.badgeTone === 'amber') {
      return (
        <span className="text-[11px] font-mono-num text-amber-800 bg-amber-100/85 border border-amber-200/80 rounded-md px-1.5 py-0.5 leading-none">
          {item.badge}
        </span>
      )
    }
    if (item.badgeTone === 'emerald') {
      return (
        <span className="text-[11px] font-mono-num text-emerald-800 bg-emerald-100/85 border border-emerald-200/80 rounded-md px-1.5 py-0.5 leading-none">
          {item.badge}
        </span>
      )
    }
    return (
      <span className="text-[11px] font-mono-num text-slate-600 bg-white/80 border border-emerald-950/10 rounded-md px-1.5 py-0.5 leading-none">
        {item.badge}
      </span>
    )
  }

  const renderNavItem = (item, isMobile) => {
    const Icon = item.icon
    const isActive = active === item.key
    const isCollapsedMode = collapsed && !isMobile
    return (
      <motion.div
        key={item.key}
        whileHover={{ x: isCollapsedMode ? 0 : 2 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      >
        <Link
          href={item.href}
          onClick={(e) => handleGuardedLinkClick(e, item.href, () => isMobile && setMobileMenuOpen(false))}
          className={navLinkClass(isActive, isCollapsedMode)}
          title={isCollapsedMode ? item.label : undefined}
          aria-current={isActive ? 'page' : undefined}
        >
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute -left-2.5 top-0 bottom-0 w-[4.5px] rounded-r-full bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#059669] shadow-[0_0_14px_rgba(16,185,129,0.85),0_0_4px_#34D399]"
            />
          )}
          <span className="flex items-center gap-2.5 min-w-0">
            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-950' : 'text-slate-500'}`} />
            {!isCollapsedMode && <span className="truncate">{item.label}</span>}
          </span>
          {!isCollapsedMode && (
            item.shortcut
              ? <span className="text-[10px] font-mono-num text-slate-400">{item.shortcut}</span>
              : renderBadge(item)
          )}
        </Link>
      </motion.div>
    )
  }

  const renderSectionLabel = (fullLabel, shortLabel, isOpen, onToggle, isMobile) => {
    const isCollapsedMode = collapsed && !isMobile
    if (isCollapsedMode) {
      return (
        <div className="px-2 pb-1 text-center text-[10px] font-semibold tracking-wider text-slate-500 select-none">
          {shortLabel}
        </div>
      )
    }
    return (
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-1 text-[10.5px] font-semibold tracking-[0.08em] text-slate-500 hover:text-slate-800 accordee-transition"
        aria-expanded={isOpen}
      >
        <span>{fullLabel}</span>
        {onToggle && <span className="text-[10px]">{isOpen ? '▾' : '▸'}</span>}
      </button>
    )
  }

  const renderSidebarContent = (isMobile = false) => {
    const isCollapsedMode = collapsed && !isMobile
    return (
      <div className="flex flex-col h-full flex-1 select-none relative z-10">
        {/* Full-length illuminated optical lamp rail along the entire coulisse */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[1px] top-4 bottom-4 w-[2.5px] rounded-full z-20 overflow-hidden"
          style={{
            background:
              'linear-gradient(180deg, rgba(52,211,153,0.15) 0%, rgba(16,185,129,0.7) 15%, rgba(52,211,153,0.9) 50%, rgba(16,185,129,0.7) 85%, rgba(52,211,153,0.15) 100%)',
            boxShadow: '0 0 10px rgba(16,185,129,0.55), 0 0 2px rgba(255,255,255,0.8)',
          }}
        />
        {/* Workspace Header (Flowly-inspired emblem + subtitle + floating collapse toggle) */}
        <div className={`flex items-center ${isCollapsedMode ? 'justify-center px-2' : 'justify-between px-4'} pt-3.5 pb-2.5 border-b border-emerald-950/[0.06]`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                teamSession?.triggerLoginSplash?.()
              }}
              title="Rejouer l'animation d'accueil MARYLINE"
              aria-label="Rejouer l'animation d'accueil"
              className="shrink-0 transition-transform hover:scale-105 active:scale-95"
            >
              <WorkspaceGlassEmblem brandName={boutiqueName} />
            </button>
            <Link href={mainNav[0]?.href || '/'} className="flex items-center gap-2 min-w-0" onClick={() => isMobile && setMobileMenuOpen(false)}>
              {!isCollapsedMode && (
                <div className="min-w-0">
                  <div className="font-display text-[14px] font-bold tracking-tight text-slate-900 truncate leading-tight">
                    {boutiqueName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate leading-tight mt-0.5">
                    {boutiqueSubtitle}
                  </div>
                </div>
              )}
            </Link>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/70"
              aria-label="Fermer le menu"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Floating Collapse Button matching the reference '>' button */}
        {!isMobile && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-controls="maryline-desktop-sidebar"
            className="hidden md:flex items-center justify-center absolute -right-3.5 top-5 z-30 w-7 h-7 rounded-lg liquid-glass-pill text-slate-700 hover:text-slate-950 accordee-transition"
            aria-label={collapsed ? 'Déplier la barre latérale' : 'Réduire la barre latérale'}
            title={collapsed ? 'Déplier (⌘B)' : 'Réduire (⌘B)'}
          >
            <ChevronIcon direction={collapsed ? 'right' : 'left'} className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Quick Search Button (⌘K) */}
        <div className="px-2.5 pt-2.5 pb-1.5">
          <button
            type="button"
            onClick={() => {
              setCmdQuery('')
              setCmdOpen(true)
              if (isMobile) setMobileMenuOpen(false)
            }}
            className={`w-full flex items-center ${isCollapsedMode ? 'justify-center px-0' : 'justify-between px-2.5'} h-8 rounded-xl liquid-glass-input text-[12.5px] text-slate-600 hover:text-slate-900 accordee-transition`}
            aria-label="Rechercher un prospect ou naviguer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <SearchIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              {!isCollapsedMode && <span className="truncate">Rechercher</span>}
            </span>
            {!isCollapsedMode && (
              <kbd className="text-[10px] font-mono-num text-slate-500 bg-white/80 border border-white rounded px-1 py-0.5 leading-none">
                ⌘K
              </kbd>
            )}
          </button>
        </div>

        {/* Navigation Sections (fills in length without being cut off) */}
        <nav
          className="flex-1 flex flex-col justify-between py-1 space-y-1.5 overflow-y-auto accordee-scroll min-h-0"
          aria-label="Navigation principale"
        >
          {mainNav.length > 0 && (
            <div>
              {!isCollapsedMode ? (
                <div className="px-4 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-slate-500">
                  PRINCIPAL
                </div>
              ) : (
                <div className="px-2 pb-0.5 text-center text-[10px] font-semibold tracking-wider text-slate-500">
                  PRI
                </div>
              )}
              <div className="mt-0.5 space-y-0.5">
                {mainNav.map((item) => renderNavItem(item, isMobile))}
              </div>
            </div>
          )}

          {companyLinks.length > 0 && (
            <div className="pt-1.5 border-t border-emerald-950/[0.06]">
              {renderSectionLabel('ACTIVITÉ & VENTES', 'ACT...', companyOpen, () => setCompanyOpen((v) => !v), isMobile)}
              {(companyOpen || isCollapsedMode) && (
                <div className="mt-0.5 space-y-0.5">
                  {companyLinks.map((item) => renderNavItem(item, isMobile))}
                </div>
              )}
            </div>
          )}

          <div className="pt-1.5 border-t border-emerald-950/[0.06]">
            {renderSectionLabel('SUPPORT', 'SUP...', supportOpen, () => setSupportOpen((v) => !v), isMobile)}
            {(supportOpen || isCollapsedMode) && (
              <div className="mt-0.5 space-y-0.5">
                {supportLinks.map((item) => renderNavItem(item, isMobile))}
              </div>
            )}
          </div>
        </nav>

        {/* Bottom Profile Footer */}
        <div className="p-2.5 border-t border-emerald-950/[0.06]">
          {!isCollapsedMode ? (
            canAccess('inbox') ? (
              <Link
                href="/inbox"
                className="flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/70 accordee-transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-slate-900 shrink-0 border border-white shadow-sm"
                    style={{ background: teamSession?.activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #A7F3D0 55%, #E0F2FE 100%)' }}
                  >
                    {getInitials(teamSession?.activeMember?.name || boutiqueName)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-slate-900 truncate leading-tight">
                      {teamSession?.activeMember?.name || 'Membre connecté'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate leading-tight">
                      {teamSession?.activeMember?.role || 'Espace personnel'}
                    </div>
                  </div>
                </div>
                {teamUnread > 0 && (
                  <span className="text-[10.5px] font-mono-num font-semibold text-emerald-800 bg-emerald-100/90 border border-emerald-200 rounded-full px-1.5 py-0.5 leading-none">
                    {teamUnread}
                  </span>
                )}
              </Link>
            ) : (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-slate-900 shrink-0 border border-white shadow-sm"
                    style={{ background: teamSession?.activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #A7F3D0 55%, #E0F2FE 100%)' }}
                  >
                    {getInitials(teamSession?.activeMember?.name || boutiqueName)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-slate-900 truncate leading-tight">
                      {teamSession?.activeMember?.name || 'Membre connecté'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate leading-tight">
                      {teamSession?.activeMember?.role || 'Espace personnel'}
                    </div>
                  </div>
                </div>
              </div>
            )
          ) : (
            <div className="flex justify-center py-1">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-slate-900 border border-white shadow-sm"
                style={{ background: teamSession?.activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #A7F3D0 55%, #E0F2FE 100%)' }}
              >
                {getInitials(teamSession?.activeMember?.name || boutiqueName)}
              </span>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen text-slate-900 relative flex">
      {/* Desktop Floating Refractive Liquid Glass Sidebar (Selector 1 & 2 fill in length) */}
      <div className="hidden md:flex shrink-0 p-2.5 pr-1.5 relative z-10 flex-col self-stretch">
        <motion.aside
          id="maryline-desktop-sidebar"
          data-sidebar-state={collapsed ? 'collapsed' : 'expanded'}
          whileHover={{ y: -5 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className={`liquid-glass-sidebar glass-card-sidebar rounded-2xl sticky top-2.5 h-full min-h-[calc(100vh-20px)] flex flex-col flex-1 motion-reduce:transition-none ${
            collapsed ? 'w-[82px]' : 'w-[284px]'
          }`}
        >
          {renderSidebarContent(false)}
        </motion.aside>
      </div>

      {/* Mobile Drawer with Fluid Spring Animations */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex p-2">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -300, opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -300, opacity: 0.8 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              data-sidebar-state="expanded"
              className="relative z-10 w-[288px] liquid-glass-sidebar rounded-[24px] h-full shadow-2xl overflow-hidden flex flex-col"
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Liquid Glass Framed Workspace */}
      <div className="flex-1 min-w-0 p-0 md:p-2.5 flex flex-col relative z-10">
        <div className="flex-1 liquid-glass-shell md:rounded-[24px] flex flex-col min-w-0 overflow-hidden">
          {/* Top Bar Contract: 1 row, 3 zones */}
          <header className="h-12 px-4 md:px-6 liquid-glass-bar sticky top-0 z-20 flex items-center justify-between gap-3 shrink-0 min-w-0">
            {/* Zone 1: Mobile Menu + Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 hover:bg-white/60"
                aria-label="Ouvrir la navigation"
              >
                <SidebarToggleIcon className="w-4 h-4" />
              </button>
              <nav aria-label="Fil d'Ariane" className="flex items-center gap-2 text-[13px] font-medium text-slate-900 whitespace-nowrap min-w-0">
                <Link
                  href={mainNav[0]?.href || '/'}
                  onClick={(e) => handleGuardedLinkClick(e, mainNav[0]?.href || '/')}
                  className="flex items-center gap-2 text-slate-500 hover:text-slate-900 accordee-transition shrink-0"
                >
                  {boutiqueName.toUpperCase() === 'MARYLINE' ? (
                    <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm border border-white/80 overflow-hidden">
                      <img src="/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg" alt={`Logo ${boutiqueName}`} className="w-full h-full object-cover scale-[1.12]" />
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-sm border border-white/80">
                      {getInitials(boutiqueName)}
                    </span>
                  )}
                  <span className="font-display font-bold text-slate-900 tracking-tight max-w-[150px] truncate">{boutiqueName}</span>
                </Link>
                <span className="text-slate-300 shrink-0" aria-hidden="true">/</span>
                <span className="truncate max-w-[200px]">{breadcrumb}</span>
              </nav>
            </div>

            {/* Zone 2: Concise Top Nav Links (Filtered by active member permissions) */}
            <div className="hidden 2xl:flex items-center gap-4 text-[13px] font-medium text-slate-600 min-w-0">
              {topQuickLinks.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={(e) => handleGuardedLinkClick(e, item.href)}
                  className={`whitespace-nowrap shrink-0 hover:text-slate-900 accordee-transition ${active === item.key ? 'text-slate-900 font-semibold' : ''}`}
                >
                  {item.label}
                </Link>
              ))}
            </div>

            {/* Zone 3: Signed-in Member Badge, Notifications & Logout */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileQuickActionsOpen(true)}
                data-testid="mobile-quick-actions-btn"
                aria-label="Ouvrir les actions rapides"
                className="md:hidden inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-emerald-700 text-white text-[11.5px] font-semibold shadow-sm whitespace-nowrap shrink-0 active:scale-95"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Rapide</span>
              </button>
              {teamSession?.activeMember && (
                <div
                  data-testid="active-member-badge"
                  className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-full liquid-glass-pill text-[11.5px] text-slate-800"
                >
                  <span
                    className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-slate-900 shrink-0"
                    style={{ background: teamSession.activeMember.gradient || 'linear-gradient(135deg, #DCFCE7, #BBF7D0)' }}
                  >
                    {getInitials(teamSession.activeMember.name)}
                  </span>
                  <span className="font-semibold text-slate-900 whitespace-nowrap">
                    {teamSession.activeMember.shortName || teamSession.activeMember.firstName}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-slate-600 whitespace-nowrap">
                    {teamSession.activeMember.space === 'proprietaire' ? 'Propriétaire' : 'Agent'}
                  </span>
                </div>
              )}

              {teamSession?.authenticated && (
                <button
                  type="button"
                  onClick={() => teamSession.logout()}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full liquid-glass-pill text-[11.5px] font-medium text-slate-700 hover:text-slate-950 hover:bg-white/85 accordee-transition"
                  aria-label="Se déconnecter"
                  title="Verrouiller et changer de compte"
                >
                  <LogoutIcon className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Déconnexion</span>
                </button>
              )}

              {themeCtx && (
                <button
                  type="button"
                  onClick={themeCtx.toggleTheme}
                  data-testid="theme-toggle-btn"
                  aria-label={themeCtx.isDark ? 'Passer au thème clair' : 'Passer au thème sombre Émeraude'}
                  title={themeCtx.isDark ? 'Thème clair Liquid Glass' : 'Thème sombre Émeraude Obsidienne'}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-full liquid-glass-pill text-slate-700 hover:text-slate-950 accordee-transition active:scale-95"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={themeCtx.isDark ? 'sun' : 'moon'}
                      initial={{ rotate: -45, scale: 0.65, opacity: 0 }}
                      animate={{ rotate: 0, scale: 1, opacity: 1 }}
                      exit={{ rotate: 45, scale: 0.65, opacity: 0 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-center justify-center"
                    >
                      {themeCtx.isDark ? (
                        <SunIcon className="w-4 h-4 text-amber-300" />
                      ) : (
                        <MoonIcon className="w-4 h-4" />
                      )}
                    </motion.span>
                  </AnimatePresence>
                </button>
              )}

              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative inline-flex items-center justify-center w-8 h-8 rounded-full liquid-glass-pill text-slate-700 hover:text-slate-950 accordee-transition"
                  aria-label={`Notifications${totalNotificationUnread ? `, ${totalNotificationUnread} non lues` : ''}`}
                  aria-expanded={notifOpen}
                >
                  <BellIcon className="w-4 h-4" />
                  {totalNotificationUnread > 0 && (
                    <span
                      data-testid="shell-team-unread-badge"
                      className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center shadow-sm"
                    >
                      {totalNotificationUnread > 99 ? '99+' : totalNotificationUnread}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Notifications"
                    className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[80vh] overflow-y-auto rounded-2xl liquid-glass-modal p-3 z-50 border border-white/80 shadow-2xl accordee-scroll"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-900/[0.07]">
                      <div>
                        <div className="text-[13px] font-semibold text-slate-900">
                          Notifications · {teamSession?.activeMember?.shortName || 'Équipe'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {totalNotificationUnread > 0
                            ? `${totalNotificationUnread} notification${totalNotificationUnread > 1 ? 's' : ''} non lue${totalNotificationUnread > 1 ? 's' : ''}`
                            : 'Tout est à jour'}
                        </div>
                      </div>
                      {totalNotificationUnread > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (teamUnread > 0) teamSession?.markTeamRead({ markAllRead: true })
                            markAllBusinessNotificationsRead()
                          }}
                          className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900 px-2 py-1 rounded-lg hover:bg-emerald-50"
                        >
                          Tout lire
                        </button>
                      )}
                    </div>

                    {(teamSession?.notifications || []).length > 0 && (
                      <section className="pt-2">
                        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Messages de l’équipe
                        </div>
                        <div className="max-h-52 overflow-y-auto divide-y divide-slate-900/[0.05] accordee-scroll">
                          {teamSession.notifications.slice(0, 8).map((notif) => (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={async () => {
                              setNotifOpen(false)
                              if (!notif.read) {
                                await teamSession.markTeamRead({ notificationId: notif.id })
                              }
                              safeNavigate(router, `/inbox?view=team&channel=${encodeURIComponent(notif.channelId)}`)
                            }}
                            className={`w-full text-left px-2.5 py-2.5 rounded-xl flex items-start gap-2.5 accordee-transition ${
                              notif.read ? 'hover:bg-white/60 opacity-75' : 'bg-emerald-50/75 hover:bg-emerald-50'
                            }`}
                          >
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                notif.read ? 'bg-slate-300' : 'bg-emerald-500'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-900 truncate">
                                  {notif.title}
                                </span>
                                <span className="text-[10.5px] text-slate-400 shrink-0">
                                  {formatRelativeActivity(notif.createdAt)}
                                </span>
                              </div>
                              <p className="text-[11.5px] text-slate-600 line-clamp-2 mt-0.5">
                                {notif.preview}
                              </p>
                            </div>
                          </button>
                          ))}
                        </div>
                      </section>
                    )}

                    <section className="pt-2">
                      <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Activité et rappels du CRM
                      </div>
                      {businessNotifications.length === 0 ? (
                        <div className="px-2.5 py-3 text-[11.5px] text-slate-500">
                          Les nouvelles ventes, messages, rendez-vous et relances apparaîtront ici.
                        </div>
                      ) : (
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-900/[0.05] accordee-scroll">
                          {businessNotifications.slice(0, 12).map((notification) => (
                            <button
                              key={notification.id}
                              type="button"
                              onClick={() => {
                                markBusinessNotificationRead(notification)
                                setNotifOpen(false)
                                if (notification.href) safeNavigate(router, notification.href)
                              }}
                              className={`w-full text-left px-2.5 py-2.5 rounded-xl flex items-start gap-2.5 accordee-transition ${
                                notification.read ? 'hover:bg-white/60 opacity-75' : 'bg-amber-50/75 hover:bg-amber-50'
                              }`}
                            >
                              <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${notification.read ? 'bg-slate-300' : 'bg-amber-500'}`} />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-2">
                                  <span className="text-[12px] font-semibold text-slate-900 truncate">
                                    {notification.title}
                                  </span>
                                  <span className="text-[10.5px] text-slate-400 shrink-0">
                                    {formatRelativeActivity(notification.createdAt)}
                                  </span>
                                </span>
                                <span className="block text-[11.5px] text-slate-600 line-clamp-2 mt-0.5">
                                  {notification.body}
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>

                    <div className="mt-2 pt-2 border-t border-slate-900/[0.07]">
                      {nativeNotificationPermission === 'default' ? (
                        <button
                          type="button"
                          onClick={enableBrowserNotifications}
                          className="w-full h-8 rounded-xl liquid-glass-pill text-slate-700 text-[11.5px] font-medium hover:bg-white/70"
                        >
                          Activer les alertes sur cet appareil
                        </button>
                      ) : nativeNotificationPermission === 'granted' ? (
                        <p className="px-2 text-[10.5px] text-emerald-700">
                          Alertes de cet appareil activées
                        </p>
                      ) : nativeNotificationPermission === 'denied' ? (
                        <p className="px-2 text-[10.5px] text-slate-500">
                          Autorisez les notifications dans les réglages du navigateur pour recevoir les alertes système.
                        </p>
                      ) : (
                        <p className="px-2 text-[10.5px] text-slate-500">
                          Les alertes apparaissent ici tant que le CRM est ouvert.
                        </p>
                      )}
                      {notificationSyncError && (
                        <p role="status" className="px-2 mt-1 text-[10.5px] text-rose-700">
                          {notificationSyncError}
                        </p>
                      )}
                    </div>

                    {canAccess('inbox') && (
                      <div className="pt-2 border-t border-slate-900/[0.07]">
                        <Link
                          href="/inbox?view=team"
                          onClick={() => setNotifOpen(false)}
                          className="w-full h-8 rounded-xl liquid-glass-btn-primary text-white text-[12px] font-medium flex items-center justify-center gap-1.5"
                        >
                          <span>Ouvrir la discussion d’équipe</span>
                          <ArrowRightIcon className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className={`flex-1 min-w-0 flex flex-col ${mobileThumbLinks.length > 0 ? 'pb-[68px] md:pb-0' : ''}`}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col min-w-0"
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>

      {/* Design #2: Mobile Thumb Action Bar for Store-Floor Sellers */}
      {mobileThumbLinks.length > 0 && (
        <nav
          aria-label="Navigation rapide vendeur"
          data-testid="mobile-thumb-bar"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 liquid-glass-bottom-bar pb-[env(safe-area-inset-bottom)]"
        >
          <div className={`h-14 px-1.5 grid ${mobileThumbGridClass} gap-1 items-center max-w-md mx-auto`}>
            {mobileThumbLinks.map((item) => {
              const Icon = item.icon
              const isActive = active === item.key
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={(e) => handleGuardedLinkClick(e, item.href)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`mobile-thumb-${item.key}`}
                  className={`relative min-h-[44px] min-w-[44px] h-11 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 accordee-transition active:scale-95 ${
                    isActive
                      ? 'liquid-glass-nav-active text-slate-950 font-semibold'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <span className="relative flex items-center justify-center">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-700' : 'text-slate-600'}`} />
                    {item.badge !== null && item.badge !== undefined && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9.5px] font-mono-num font-bold flex items-center justify-center leading-none ${
                          item.badgeTone === 'amber'
                            ? 'bg-amber-500 text-white'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] leading-none truncate max-w-full">
                    {item.label}
                  </span>
                </Link>
              )
            })}
          </div>
        </nav>
      )}

      {/* Mobile Thumb-Zone Quick Actions Bottom Sheet */}
      <AnimatePresence>
        {mobileQuickActionsOpen && (
          <div
            className="fixed inset-0 z-50 md:hidden flex items-end justify-center bg-slate-900/30 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Actions rapides boutique"
            data-testid="mobile-quick-actions-sheet"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileQuickActionsOpen(false)
            }}
          >
            <motion.div
              initial={{ y: 120, opacity: 0.7 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 120, opacity: 0.7 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="w-full max-w-md liquid-glass-modal rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 border-t border-white/90 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-display font-bold text-slate-950">Actions rapides vendeuse</h2>
                  <p className="text-[12px] text-slate-500">Accès direct au pouce depuis le showroom.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileQuickActionsOpen(false)}
                  aria-label="Fermer les actions rapides"
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-white/70"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    id: 'new-lead',
                    label: 'Nouveau client',
                    hint: 'Créer une fiche',
                    icon: PlusIcon,
                    permKey: 'leads',
                    action: () => {
                      setMobileQuickActionsOpen(false)
                      if (onNewLead) onNewLead()
                      else safeNavigate(router, '/leads')
                    },
                  },
                  {
                    id: 'open-whatsapp',
                    label: 'WhatsApp',
                    hint: 'Ouvrir les chats',
                    icon: WhatsappIcon,
                    permKey: 'messages',
                    action: () => {
                      setMobileQuickActionsOpen(false)
                      safeNavigate(router, '/whatsapp')
                    },
                  },
                  {
                    id: 'open-caisse',
                    label: 'Encaisser',
                    hint: 'Caisse du jour',
                    icon: CurrencyCfaIcon,
                    permKey: 'caisse',
                    action: () => {
                      setMobileQuickActionsOpen(false)
                      safeNavigate(router, '/caisse')
                    },
                  },
                  {
                    id: 'open-tasks',
                    label: 'Relances',
                    hint: resolvedOverdue > 0 ? `${resolvedOverdue} à relancer` : 'Suivi client',
                    icon: TasksIcon,
                    permKey: 'tasks',
                    action: () => {
                      setMobileQuickActionsOpen(false)
                      safeNavigate(router, '/tasks')
                    },
                  },
                  {
                    id: 'open-orders',
                    label: 'Commandes',
                    hint: ordersActive > 0 ? `${ordersActive} en cours` : 'Suivi colis',
                    icon: OrdersIcon,
                    permKey: 'orders',
                    action: () => {
                      setMobileQuickActionsOpen(false)
                      safeNavigate(router, '/orders')
                    },
                  },
                  {
                    id: 'open-settings',
                    label: 'Équipe & PIN',
                    hint: 'Lancement CRM',
                    icon: SettingsIcon,
                    permKey: 'settings',
                    action: () => {
                      setMobileQuickActionsOpen(false)
                      safeNavigate(router, '/settings')
                    },
                  },
                ]
                  .filter((item) => canAccess(item.permKey))
                  .map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.action}
                        className="min-h-[56px] p-2.5 rounded-2xl liquid-glass-card text-left flex items-center gap-2 active:scale-[0.98]"
                      >
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[12px] font-semibold text-slate-900 leading-tight">{item.label}</span>
                          <span className="block text-[10.5px] text-slate-500 leading-tight mt-0.5">{item.hint}</span>
                        </span>
                      </button>
                    )
                  })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Real-time In-Site Team Notification Toast */}
      {teamSession?.liveToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="live-team-toast"
          className="fixed right-5 top-16 z-50 max-w-sm w-full liquid-glass-modal rounded-2xl p-3.5 border border-emerald-200/90 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <BellIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-slate-900 truncate">
                  {teamSession.liveToast.title}
                </div>
                <p className="text-[12px] text-slate-600 line-clamp-2 mt-0.5">
                  {teamSession.liveToast.preview}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const toast = teamSession.liveToast
                      teamSession.dismissLiveToast()
                      await teamSession.markTeamRead({ notificationId: toast.id })
                      safeNavigate(router, `/inbox?view=team&channel=${encodeURIComponent(toast.channelId)}`)
                    }}
                    className="h-7 px-2.5 rounded-lg liquid-glass-btn-primary text-white text-[11px] font-medium"
                  >
                    Répondre
                  </button>
                  <button
                    type="button"
                    onClick={teamSession.dismissLiveToast}
                    className="h-7 px-2 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Command Palette Modal (⌘K) */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-slate-900/25 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Recherche rapide"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCmdOpen(false)
          }}
        >
          <div className="w-full max-w-lg liquid-glass-modal rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 h-12 border-b border-white/70">
              <SearchIcon className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Rechercher un prospect, un produit, ou ouvrir une vue…"
                className="flex-1 text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="text-[11px] font-mono-num text-slate-500 hover:text-slate-900 px-1.5 py-0.5 rounded border border-slate-200/80 bg-white/70"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[400px] overflow-y-auto p-2.5 space-y-3 accordee-scroll">
              <div>
                <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">Navigation rapide</div>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { label: 'Accueil/IA', href: '/', permKey: 'mentor' },
                    { label: 'Tableau de bord', href: '/dashboard', permKey: 'dashboard' },
                    { label: 'Boîte de réception', href: '/inbox', permKey: 'inbox' },
                    { label: 'Messages', href: '/messages', permKey: 'messages' },
                    { label: 'Réunions & RDV', href: '/meetings', permKey: 'meetings' },
                    { label: 'Catalogue produits', href: '/products', permKey: 'products' },
                    { label: 'Suivi des commandes', href: '/orders', permKey: 'orders' },
                    { label: 'Caisse & Clôture du soir', href: '/caisse', permKey: 'caisse' },
                    { label: 'Relances & tâches', href: '/tasks', permKey: 'tasks' },
                    { label: 'Pipeline prospects', href: '/leads', permKey: 'leads' },
                    { label: 'Clients gagnés', href: '/customers', permKey: 'customers' },
                    { label: 'Paramètres', href: '/settings', permKey: 'settings' },
                    { label: 'Intégrations', href: '/integrations', permKey: 'integrations' },
                    { label: 'Support & Aide', href: '/support', permKey: 'support' },
                  ]
                    .filter((item) => canAccess(item.permKey))
                    .map((item) => (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() => {
                          setCmdOpen(false)
                          safeNavigate(router, item.href)
                        }}
                        className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[12.5px] text-slate-700 hover:bg-white/85 text-left accordee-transition"
                      >
                        <span>{item.label}</span>
                        <ArrowRightIcon className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    ))}
                </div>
              </div>

              {leads.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                    Prospects ({matchingLeads.length})
                  </div>
                  {matchingLeads.length === 0 ? (
                    <div className="px-3 py-4 text-[12.5px] text-slate-500 text-center">
                      Aucun prospect ne correspond à « {cmdQuery} ».
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {matchingLeads.map((lead) => {
                        const stage = getStageMeta(lead.statut)
                        return (
                          <button
                            key={lead.id}
                            type="button"
                            onClick={() => {
                              setCmdOpen(false)
                              if (onSelectLead) {
                                onSelectLead(lead)
                              } else {
                                safeNavigate(router, `/leads?lead=${lead.id}`)
                              }
                            }}
                            className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg hover:bg-white/85 text-left accordee-transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-7 h-7 rounded-md flex items-center justify-center text-[11px] font-semibold text-slate-800 shrink-0"
                                style={{ background: getAvatarGradient(lead.nom || lead.telephone) }}
                              >
                                {getInitials(lead.nom, lead.telephone)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[13px] font-medium text-slate-900 truncate">
                                  {lead.nom || 'Nom à compléter'}
                                </div>
                                <div className="text-[11.5px] text-slate-500 truncate">
                                  {lead.produit || lead.telephone} · {stage.label}
                                </div>
                              </div>
                            </div>
                            <span className="text-[12px] font-mono-num text-slate-700 shrink-0">
                              {formatCfa(lead.montant_potentiel)}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
    </MotionConfig>
  )
}
