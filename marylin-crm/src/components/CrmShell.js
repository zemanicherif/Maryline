import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { motion, MotionConfig, AnimatePresence } from 'framer-motion'
import {
  ArrowRightIcon,
  BellIcon,
  ChevronIcon,
  CloseIcon,
  CustomersIcon,
  DashboardIcon,
  EmailsIcon,
  HomeSparkIcon,
  InboxIcon,
  IntegrationsIcon,
  LeadsIcon,
  MeetingsIcon,
  MessagesIcon,
  NotesIcon,
  OrdersIcon,
  ProductsIcon,
  SearchIcon,
  SettingsIcon,
  SidebarToggleIcon,
  SupportIcon,
  TasksIcon,
  WhiteboardsIcon,
} from './Icons'
import { formatCfa, formatRelativeActivity, getAvatarGradient, getInitials, getStageMeta } from '../lib/crm-metrics'
import { useSidebar } from '../lib/sidebar-context'
import { useTeamSession } from '../lib/team-session-context'

function MarylineGlassEmblem() {
  return (
    <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(15,23,20,0.25)] border border-white/80 overflow-hidden">
      <img
        src="/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg"
        alt="Logo Maryline"
        className="w-full h-full object-cover scale-[1.12]"
      />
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
}) {
  const router = useRouter()
  const sidebarContext = useSidebar()
  const [localCollapsed, setLocalCollapsed] = useState(false)
  const collapsed = sidebarContext ? sidebarContext.collapsed : localCollapsed
  const toggleCollapsed = sidebarContext
    ? sidebarContext.toggleCollapsed
    : () => setLocalCollapsed((prev) => !prev)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [spaceOpen, setSpaceOpen] = useState(true)
  const [companyOpen, setCompanyOpen] = useState(true)
  const [supportOpen, setSupportOpen] = useState(true)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [cmdQuery, setCmdQuery] = useState('')
  const [autoCounts, setAutoCounts] = useState(null)
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef(null)
  const teamSession = useTeamSession()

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
        router.push('/')
      } else if (event.key === 'Escape') {
        setCmdOpen(false)
        setMobileMenuOpen(false)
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
  const inboxUnread = (counts.inboxUnread ?? 0) + teamUnread
  const messagesUnread = counts.messagesUnread ?? 0
  const emailsUnread = counts.emailsUnread ?? 0
  const productsCount = counts.productsCount ?? 0
  const ordersActive = counts.ordersActive ?? 0
  const openTickets = counts.openTickets ?? 0

  const mainNav = [
    { href: '/', label: 'Accueil/IA', icon: HomeSparkIcon, key: 'home', shortcut: '⌘Y' },
    { href: '/dashboard', label: 'Tableau de bord', icon: DashboardIcon, key: 'dashboard' },
    { href: '/inbox', label: 'Boîte de réception', icon: InboxIcon, key: 'inbox', badge: inboxUnread > 0 ? inboxUnread : null, badgeTone: teamUnread > 0 ? 'emerald' : undefined },
    { href: '/messages', label: 'Messages', icon: MessagesIcon, key: 'messages', badge: messagesUnread > 0 ? messagesUnread : null },
  ]

  const spaceLinks = [
    { href: '/emails', label: 'E-mails', icon: EmailsIcon, key: 'emails', badge: emailsUnread > 0 ? emailsUnread : null },
    { href: '/meetings', label: 'Rendez-vous', icon: MeetingsIcon, key: 'meetings' },
    { href: '/tasks', label: 'Relances & tâches', icon: TasksIcon, key: 'tasks', badge: resolvedOverdue > 0 ? resolvedOverdue : null, badgeTone: 'amber' },
    { href: '/notes', label: 'Notes', icon: NotesIcon, key: 'notes' },
    { href: '/whiteboards', label: 'Tableaux blancs', icon: WhiteboardsIcon, key: 'whiteboards' },
  ]

  const companyLinks = [
    { href: '/products', label: 'Catalogue produits', icon: ProductsIcon, key: 'products', badge: productsCount > 0 ? productsCount : null },
    { href: '/orders', label: 'Suivi commandes', icon: OrdersIcon, key: 'orders', badge: ordersActive > 0 ? ordersActive : null, badgeTone: 'emerald' },
    { href: '/leads', label: 'Prospects', icon: LeadsIcon, key: 'leads', badge: resolvedLeadsCount },
    { href: '/customers', label: 'Clients', icon: CustomersIcon, key: 'customers' },
  ]

  const supportLinks = [
    { href: '/settings', label: 'Paramètres', icon: SettingsIcon, key: 'settings' },
    { href: '/integrations', label: 'Intégrations', icon: IntegrationsIcon, key: 'integrations' },
    { href: '/support', label: 'Support & Aide', icon: SupportIcon, key: 'support', badge: openTickets > 0 ? openTickets : null },
  ]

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
          onClick={() => isMobile && setMobileMenuOpen(false)}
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
          <Link href="/" className="flex items-center gap-2.5 min-w-0" onClick={() => isMobile && setMobileMenuOpen(false)}>
            <MarylineGlassEmblem />
            {!isCollapsedMode && (
              <div className="min-w-0">
                <div className="font-display text-[14px] font-bold tracking-tight text-slate-900 truncate leading-tight">
                  MARYLINE
                </div>
                <div className="text-[11px] text-slate-500 truncate leading-tight mt-0.5">
                  Boutique & Pipeline
                </div>
              </div>
            )}
          </Link>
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

          <div className="pt-1.5 border-t border-emerald-950/[0.06]">
            {renderSectionLabel('MON ESPACE', 'ESP...', spaceOpen, () => setSpaceOpen((v) => !v), isMobile)}
            {(spaceOpen || isCollapsedMode) && (
              <div className="mt-0.5 space-y-0.5">
                {spaceLinks.map((item) => renderNavItem(item, isMobile))}
              </div>
            )}
          </div>

          <div className="pt-1.5 border-t border-emerald-950/[0.06]">
            {renderSectionLabel('BOUTIQUE & VENTES', 'BOU...', companyOpen, () => setCompanyOpen((v) => !v), isMobile)}
            {(companyOpen || isCollapsedMode) && (
              <div className="mt-0.5 space-y-0.5">
                {companyLinks.map((item) => renderNavItem(item, isMobile))}
              </div>
            )}
          </div>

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
            <Link
              href="/inbox"
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/70 accordee-transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-slate-900 shrink-0 border border-white shadow-sm"
                  style={{ background: teamSession?.activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #A7F3D0 55%, #E0F2FE 100%)' }}
                >
                  {getInitials(teamSession?.activeMember?.name || 'Maryline')}
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-slate-900 truncate leading-tight">
                    {teamSession?.activeMember?.name || 'Maryline Diop'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate leading-tight">
                    {teamSession?.activeMember?.role || 'Propriétaire'}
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
            <div className="flex justify-center py-1">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-slate-900 border border-white shadow-sm"
                style={{ background: teamSession?.activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7 0%, #A7F3D0 55%, #E0F2FE 100%)' }}
              >
                {getInitials(teamSession?.activeMember?.name || 'Maryline')}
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
          <header className="h-12 px-4 md:px-6 liquid-glass-bar sticky top-0 z-20 flex items-center justify-between gap-4 shrink-0">
            {/* Zone 1: Mobile Menu + Breadcrumb */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 hover:bg-white/60"
                aria-label="Ouvrir la navigation"
              >
                <SidebarToggleIcon className="w-4 h-4" />
              </button>
              <nav aria-label="Fil d'Ariane" className="flex items-center gap-2 text-[13px] font-medium text-slate-900 whitespace-nowrap shrink-0">
                <Link href="/" className="flex items-center gap-2 text-slate-500 hover:text-slate-900 accordee-transition">
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm border border-white/80 overflow-hidden">
                    <img src="/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg" alt="Logo Maryline" className="w-full h-full object-cover scale-[1.12]" />
                  </span>
                  <span className="font-display font-bold text-slate-900 tracking-tight">MARYLINE</span>
                </Link>
                <span className="text-slate-300" aria-hidden="true">/</span>
                <span className="truncate max-w-[200px]">{breadcrumb}</span>
              </nav>
            </div>

            {/* Zone 2: Concise Top Nav Links (5 single-line links) */}
            <div className="hidden xl:flex items-center gap-5 text-[13px] font-medium text-slate-600">
              <Link href="/" className={`whitespace-nowrap shrink-0 hover:text-slate-900 accordee-transition ${active === 'home' ? 'text-slate-900 font-semibold' : ''}`}>
                Accueil/IA
              </Link>
              <Link href="/dashboard" className={`whitespace-nowrap shrink-0 hover:text-slate-900 accordee-transition ${active === 'dashboard' ? 'text-slate-900 font-semibold' : ''}`}>
                Tableau de bord
              </Link>
              <Link href="/products" className={`whitespace-nowrap shrink-0 hover:text-slate-900 accordee-transition ${active === 'products' ? 'text-slate-900 font-semibold' : ''}`}>
                Catalogue
              </Link>
              <Link href="/orders" className={`whitespace-nowrap shrink-0 hover:text-slate-900 accordee-transition ${active === 'orders' ? 'text-slate-900 font-semibold' : ''}`}>
                Commandes
              </Link>
              <Link href="/leads" className={`whitespace-nowrap shrink-0 hover:text-slate-900 accordee-transition ${active === 'leads' ? 'text-slate-900 font-semibold' : ''}`}>
                Prospects
              </Link>
            </div>

            {/* Zone 3: Active Team Member & In-Site Notifications */}
            <div className="flex items-center gap-2 shrink-0">
              {teamSession && teamSession.members?.length > 0 && (
                <label className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full liquid-glass-pill text-[11.5px] text-slate-700">
                  <span
                    className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-slate-900 shrink-0"
                    style={{ background: teamSession.activeMember?.gradient || 'linear-gradient(135deg, #DCFCE7, #BBF7D0)' }}
                  >
                    {getInitials(teamSession.activeMember?.name || 'M')}
                  </span>
                  <select
                    aria-label="Profil d’équipe actif"
                    value={teamSession.activeMemberId}
                    onChange={(e) => teamSession.setActiveMemberId(e.target.value)}
                    className="bg-transparent outline-none font-medium text-slate-800 cursor-pointer pr-1 text-[11.5px]"
                  >
                    {teamSession.members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.shortName || member.firstName} ({member.space === 'proprietaire' ? 'Propriétaire' : 'Agent'})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative inline-flex items-center justify-center w-8 h-8 rounded-full liquid-glass-pill text-slate-700 hover:text-slate-950 accordee-transition"
                  aria-label="Notifications équipe en direct"
                  aria-expanded={notifOpen}
                >
                  <BellIcon className="w-4 h-4" />
                  {teamUnread > 0 && (
                    <span
                      data-testid="shell-team-unread-badge"
                      className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center shadow-sm"
                    >
                      {teamUnread}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="dialog"
                    aria-label="Notifications de l’équipe"
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl liquid-glass-modal p-3 z-50 border border-white/80 shadow-2xl"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-900/[0.07]">
                      <div>
                        <div className="text-[13px] font-semibold text-slate-900">
                          Notifications · {teamSession?.activeMember?.shortName || 'Équipe'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {teamUnread > 0 ? `${teamUnread} message${teamUnread > 1 ? 's' : ''} non lu${teamUnread > 1 ? 's' : ''}` : 'Tout est à jour'}
                        </div>
                      </div>
                      {teamUnread > 0 && (
                        <button
                          type="button"
                          onClick={() => teamSession?.markTeamRead({ markAllRead: true })}
                          className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900 px-2 py-1 rounded-lg hover:bg-emerald-50"
                        >
                          Tout lire
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-900/[0.05] my-1 accordee-scroll">
                      {(teamSession?.notifications || []).length === 0 ? (
                        <div className="py-6 text-center text-[12px] text-slate-500">
                          Aucune notification d’équipe pour le moment.
                        </div>
                      ) : (
                        teamSession.notifications.slice(0, 8).map((notif) => (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={async () => {
                              setNotifOpen(false)
                              if (!notif.read) {
                                await teamSession.markTeamRead({ notificationId: notif.id })
                              }
                              router.push(`/inbox?view=team&channel=${encodeURIComponent(notif.channelId)}`)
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
                        ))
                      )}
                    </div>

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
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="flex-1 min-w-0 flex flex-col">
            {children}
          </main>
        </div>
      </div>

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
                      router.push(`/inbox?view=team&channel=${encodeURIComponent(toast.channelId)}`)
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
                    { label: 'Accueil/IA', href: '/' },
                    { label: 'Tableau de bord', href: '/dashboard' },
                    { label: 'Boîte de réception', href: '/inbox' },
                    { label: 'Messages', href: '/messages' },
                    { label: 'E-mails', href: '/emails' },
                    { label: 'Rendez-vous', href: '/meetings' },
                    { label: 'Relances & tâches', href: '/tasks' },
                    { label: 'Notes', href: '/notes' },
                    { label: 'Tableaux blancs', href: '/whiteboards' },
                    { label: 'Catalogue produits', href: '/products' },
                    { label: 'Suivi des commandes', href: '/orders' },
                    { label: 'Pipeline prospects', href: '/leads' },
                    { label: 'Clients gagnés', href: '/customers' },
                    { label: 'Paramètres', href: '/settings' },
                    { label: 'Intégrations', href: '/integrations' },
                    { label: 'Support & Aide', href: '/support' },
                  ].map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false)
                        router.push(item.href)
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
                                router.push(`/leads?lead=${lead.id}`)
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
