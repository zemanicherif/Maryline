export function MarylineHeroMark({ className = 'w-10 h-10' }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={`${className} spin-continuous`} aria-hidden="true">
      <g strokeLinecap="round" strokeWidth="3.2">
        <line x1="20" y1="5" x2="20" y2="13" stroke="#EC4899" />
        <line x1="20" y1="27" x2="20" y2="35" stroke="#6366F1" />
        <line x1="5" y1="20" x2="13" y2="20" stroke="#F59E0B" />
        <line x1="27" y1="20" x2="35" y2="20" stroke="#10B981" />
        <line x1="9.4" y1="9.4" x2="15.1" y2="15.1" stroke="#F97316" />
        <line x1="24.9" y1="24.9" x2="30.6" y2="30.6" stroke="#3B82F6" />
        <line x1="30.6" y1="9.4" x2="24.9" y2="15.1" stroke="#8B5CF6" />
        <line x1="15.1" y1="24.9" x2="9.4" y2="30.6" stroke="#06B6D4" />
      </g>
    </svg>
  )
}

export function HomeSparkIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M10 3v4M10 13v4M3 10h4M13 10h4M5.05 5.05l2.83 2.83M12.12 12.12l2.83 2.83M14.95 5.05l-2.83 2.83M7.88 12.12l-2.83 2.83" />
    </svg>
  )
}

export function DashboardIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3" width="6" height="6" rx="1.2" />
      <rect x="11" y="3" width="6" height="6" rx="1.2" />
      <rect x="3" y="11" width="6" height="6" rx="1.2" />
      <rect x="11" y="11" width="6" height="6" rx="1.2" />
    </svg>
  )
}

export function LeadsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3" />
    </svg>
  )
}

export function TasksIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3.5" y="3.5" width="13" height="13" rx="2.5" />
      <path d="M7 10.2l2 2 4-4.2" />
    </svg>
  )
}

export function CustomersIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="7.5" cy="7" r="2.75" />
      <path d="M3 16c.4-2.5 2.2-4 4.5-4s4.1 1.5 4.5 4" />
      <circle cx="14" cy="7.5" r="2" />
      <path d="M13.5 12.2c1.8.3 3.2 1.5 3.5 3.8" />
    </svg>
  )
}

export function SearchIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.2 13.2L17 17" />
    </svg>
  )
}

export function PlusIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M10 4.5v11M4.5 10h11" />
    </svg>
  )
}

export function DownloadIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 3.5v9M6.5 9.5L10 13l3.5-3.5M4 15.5h12" />
    </svg>
  )
}

export function SlidersIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M3.5 6h13M3.5 14h13" />
      <circle cx="7" cy="6" r="2" fill="white" />
      <circle cx="13" cy="14" r="2" fill="white" />
    </svg>
  )
}

export function TableIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="14" height="12" rx="2" />
      <path d="M3 8.5h14M8.5 8.5V16" />
    </svg>
  )
}

export function KanbanIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="4" height="11" rx="1" />
      <rect x="8.5" y="4" width="4" height="7" rx="1" />
      <rect x="14" y="4" width="3" height="13" rx="1" />
    </svg>
  )
}

export function TrendIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3 14.5l4.8-4.8 3.2 3.2L17 6.5" />
      <path d="M13 6.5h4v4" />
    </svg>
  )
}

export function SidebarToggleIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3.5" width="14" height="13" rx="2" />
      <path d="M8 3.5v13" />
    </svg>
  )
}

export function ArrowRightIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.5 10h11M11 5.5L15.5 10 11 14.5" />
    </svg>
  )
}

export function CloseIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
    </svg>
  )
}

export function CheckIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  )
}

export function ClockIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.5 1.5" />
    </svg>
  )
}

export function InboxIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3.5 11.5h3.8l1.2 2h3l1.2-2h3.8" />
      <path d="M4.6 4.5h10.8l1.6 7v4a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-4l1.6-7Z" />
    </svg>
  )
}

export function MessagesIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 16 15H8l-4 2.5V6A1.5 1.5 0 0 1 5.5 4.5Z" />
      <path d="M7.5 9.5h5M7.5 12h3" />
    </svg>
  )
}

export function EmailsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="14" height="11" rx="2" />
      <path d="M3.5 6.5L10 11l6.5-4.5" />
    </svg>
  )
}

export function MeetingsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.5" y="5.5" width="10.5" height="9" rx="2" />
      <path d="M13 8.5l4.5-2.5v8L13 11.5" />
    </svg>
  )
}

export function NotesIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4" y="3" width="12" height="14" rx="2" />
      <path d="M7 7h6M7 10h6M7 13h4" />
    </svg>
  )
}

export function WhiteboardsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="14" height="9.5" rx="1.5" />
      <path d="M10 13.5v3.5M7 17l3-3.5 3 3.5" />
    </svg>
  )
}

export function SendIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M17 3L9.5 10.5M17 3l-4.5 14-3-6.5L3 7.5 17 3Z" />
    </svg>
  )
}

export function StarIcon({ className = 'w-4 h-4', filled = false }) {
  return (
    <svg viewBox="0 0 20 20" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 3l2.1 4.4 4.9.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8L3 8.1l4.9-.7L10 3Z" />
    </svg>
  )
}

export function ArchiveIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="14" height="3.5" rx="1" />
      <path d="M4.5 7.5v8a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-8M8.5 11h3" />
    </svg>
  )
}

export function PinIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12.5 3.5l4 4-2 2-1.5-.5-3 3 .5 2.5-1.5 1.5-2.8-2.8L3.5 16l2.7-2.7L3.4 10.5 4.9 9l2.5.5 3-3-.5-1.5 2.6-1.5Z" />
    </svg>
  )
}

export function TrashIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 5.5h12M7.5 5.5V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5M6.5 5.5l.6 10a1.5 1.5 0 0 0 1.5 1.5h2.8a1.5 1.5 0 0 0 1.5-1.5l.6-10" />
    </svg>
  )
}

export function PencilIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M13.5 3.5l3 3-9.5 9.5H4v-3l9.5-9.5Z" />
    </svg>
  )
}

export function MapPinIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 17s5-4.3 5-8.5a5 5 0 1 0-10 0C5 12.7 10 17 10 17Z" />
      <circle cx="10" cy="8.5" r="1.7" />
    </svg>
  )
}

export function ProductsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M5.5 6.5h9l1 9.5h-11l1-9.5Z" />
      <path d="M7.5 6.5V5a2.5 2.5 0 0 1 5 0v1.5" />
    </svg>
  )
}

export function OrdersIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 2.8L16.5 6.2v7.6L10 17.2l-6.5-3.4V6.2L10 2.8Z" />
      <path d="M3.5 6.2L10 9.6l6.5-3.4M10 9.6v7.6" />
    </svg>
  )
}

export function SettingsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="2.6" />
      <path d="M10 3v1.8M10 15.2V17M3 10h1.8M15.2 10H17M5.05 5.05l1.3 1.3M13.65 13.65l1.3 1.3M14.95 5.05l-1.3 1.3M6.35 13.65l-1.3 1.3" />
    </svg>
  )
}

export function IntegrationsIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7.5 4.5h2a1.5 1.5 0 0 1 3 0h2a1 1 0 0 1 1 1v2a1.5 1.5 0 0 1 0 3v2a1 1 0 0 1-1 1h-2a1.5 1.5 0 0 1-3 0h-2a1 1 0 0 1-1-1v-2a1.5 1.5 0 0 1 0-3v-2a1 1 0 0 1 1-1Z" />
    </svg>
  )
}

export function SupportIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 3.5a6.5 6.5 0 0 1 5.6 9.8l.9 3.2-3.2-.9A6.5 6.5 0 1 1 10 3.5Z" />
      <path d="M8.5 8.2a1.6 1.6 0 0 1 3.1.5c0 1.1-1.6 1.3-1.6 2.3M10 13.4h.01" />
    </svg>
  )
}

export function ChevronIcon({ className = 'w-3.5 h-3.5', direction = 'right' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {direction === 'left' ? <path d="M12.5 5l-5 5 5 5" /> : <path d="M7.5 5l5 5-5 5" />}
    </svg>
  )
}

export function SparklesIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 2.5l1.6 4.3 4.4 1.7-4.4 1.7L10 14.5l-1.6-4.3-4.4-1.7 4.4-1.7L10 2.5z" />
      <path d="M15.5 13l.8 2.1 2.2.9-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.9.8-2.1z" />
    </svg>
  )
}

export function FolderIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h3.5l1.6 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9Z" />
    </svg>
  )
}

export function ArrowUpRightIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 14L14 6M8 6h6v6" />
    </svg>
  )
}

export function CurrencyCfaIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M12.2 7.4a2.8 2.8 0 0 0-4.4 2.6c0 1.6 1.2 2.7 2.8 2.7.7 0 1.3-.2 1.8-.6" />
      <path d="M6.8 10h4.4" />
    </svg>
  )
}

export function CalendarIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
      <path d="M6.5 2.5v3M13.5 2.5v3M3 8.5h14" />
    </svg>
  )
}

export function ChevronDownIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M5.5 7.5l4.5 4.5 4.5-4.5" />
    </svg>
  )
}

export function WhatsappIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 3a7 7 0 0 0-6.06 10.5L3 17l3.6-.92A7 7 0 1 0 10 3Z" />
      <path d="M7.6 7.4c.2-.3.4-.3.6-.3h.4c.15 0 .35.05.45.3l.55 1.3c.08.18.04.35-.08.48l-.35.38c-.1.1-.12.24-.04.38.35.6.9 1.15 1.5 1.5.14.08.28.06.38-.04l.38-.35c.13-.12.3-.16.48-.08l1.3.55c.25.1.3.3.3.45v.4c0 .2 0 .4-.3.6-.4.28-1.15.42-1.95.18-1.65-.5-3.2-2.05-3.7-3.7-.24-.8-.1-1.55.18-1.95Z" />
    </svg>
  )
}

export function CopyIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
      <path d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v6.5A1.5 1.5 0 0 0 5 13h2" />
    </svg>
  )
}

export function BellIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 3a4.5 4.5 0 0 0-4.5 4.5v2.7c0 .8-.3 1.5-.8 2.1L3.6 13.6a.7.7 0 0 0 .5 1.2h11.8a.7.7 0 0 0 .5-1.2l-1.1-1.3a3.3 3.3 0 0 1-.8-2.1V7.5A4.5 4.5 0 0 0 10 3Z" />
      <path d="M8.2 15.2a1.8 1.8 0 0 0 3.6 0" />
    </svg>
  )
}

export function UsersGroupIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="7" cy="7.5" r="2.3" />
      <path d="M2.8 15.5c.4-2.1 2-3.3 4.2-3.3s3.8 1.2 4.2 3.3" />
      <circle cx="13.5" cy="8" r="2" />
      <path d="M12.5 12.2c1.9.2 3.3 1.3 3.7 3.3" />
    </svg>
  )
}

export function MicIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="7" y="3" width="6" height="8" rx="3" />
      <path d="M4.5 10a5.5 5.5 0 0 0 11 0M10 15.5V18M7 18h6" />
    </svg>
  )
}

export function PlayIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.5 4.5v11l9-5.5-9-5.5Z" />
    </svg>
  )
}

export function PauseIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <rect x="5" y="4" width="3.5" height="12" rx="1" />
      <rect x="11.5" y="4" width="3.5" height="12" rx="1" />
    </svg>
  )
}

export function LockIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4" y="8.5" width="12" height="8.5" rx="2" />
      <path d="M7 8.5V6a3 3 0 0 1 6 0v2.5" />
    </svg>
  )
}

export function LogoutIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7.5 16.5H5A1.5 1.5 0 0 1 3.5 15V5A1.5 1.5 0 0 1 5 3.5h2.5" />
      <path d="M12.5 13.5L16.5 10l-4-3.5M16.5 10H7.5" />
    </svg>
  )
}

export function SunIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M15.3 4.7l-1.1 1.1M5.8 14.2l-1.1 1.1" />
    </svg>
  )
}

export function MoonIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M16.2 12.1A6.5 6.5 0 0 1 7.9 3.8a6.7 6.7 0 1 0 8.3 8.3Z" />
    </svg>
  )
}

export function TruckIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2.5 5.5h9.5v8H2.5z" />
      <path d="M12 8h3.2l2.3 2.7v2.8H12V8Z" />
      <circle cx="6" cy="14.5" r="1.6" />
      <circle cx="14.5" cy="14.5" r="1.6" />
    </svg>
  )
}

export function WalletIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.5" y="5" width="15" height="10.5" rx="2.2" />
      <path d="M2.5 8.2h15" />
      <path d="M13 11.5h2.2" />
    </svg>
  )
}

export function VideoReelIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3.5" width="14" height="13" rx="2.5" />
      <path d="M3 7.5h14M7.5 3.5l1.5 4M12 3.5l1.5 4" />
      <path d="M8.5 10.2l4 2.3-4 2.3v-4.6Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function PrinterIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M5.5 7V3.5h9V7" />
      <path d="M5 14H3.5a1.5 1.5 0 0 1-1.5-1.5V9a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 18 9v3.5a1.5 1.5 0 0 1-1.5 1.5H15" />
      <rect x="5" y="11" width="10" height="5.5" rx="1" />
      <circle cx="15.5" cy="10" r="0.75" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function DocumentTextIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 3.5a1.5 1.5 0 0 1 1.5-1.5h6l5 5V16.5a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 4 16.5v-13Z" />
      <path d="M11.5 2v5h5" />
      <path d="M7 11h6M7 14h4" />
    </svg>
  )
}

