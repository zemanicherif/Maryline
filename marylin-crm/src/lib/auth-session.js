export const DEFAULT_MEMBER_PINS = {
  maryline: '0000',
  fatou: '1111',
  aicha: '2222',
  moussa: '3333',
}

export const AGENT_PERMISSION_OPTIONS = [
  { key: 'mentor', label: 'Accueil & Mentor IA privé', route: '/' },
  { key: 'leads', label: 'Prospects & pipeline', route: '/leads' },
  { key: 'customers', label: 'Clients gagnés', route: '/customers' },
  { key: 'tasks', label: 'Relances & tâches', route: '/tasks' },
  { key: 'orders', label: 'Suivi des commandes', route: '/orders' },
  { key: 'caisse', label: 'Caisse & Clôture du soir', route: '/caisse' },
  { key: 'products', label: 'Catalogue produits', route: '/products' },
  { key: 'organic', label: 'Contenus courts & Organique', route: '/organic' },
  { key: 'margins', label: 'Coûts d’achat & marges', route: '/products' },
  { key: 'inbox', label: 'Boîte d’équipe & alertes', route: '/inbox' },
  { key: 'messages', label: 'Messages clients', route: '/messages' },
  { key: 'meetings', label: 'Réunions équipe', route: '/meetings' },
  { key: 'dashboard', label: 'Tableau de bord analytique', route: '/dashboard' },
]

export const DEFAULT_AGENT_PERMISSIONS = [
  'mentor',
  'inbox',
  'messages',
  'meetings',
  'products',
  'organic',
  'orders',
  'caisse',
  'tasks',
  'leads',
  'customers',
]

export const ALL_OWNER_PERMISSIONS = [
  ...AGENT_PERMISSION_OPTIONS.map((p) => p.key),
  'settings',
  'integrations',
  'support',
]

export function normalizeFirstNameKey(rawName) {
  return String(rawName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizePin(rawPin) {
  return String(rawPin ?? '').replace(/\s+/g, '').trim()
}

export function isValidPin(rawPin, { exactFour = false } = {}) {
  const clean = normalizePin(rawPin)
  return exactFour ? /^\d{4}$/.test(clean) : /^\d{4,6}$/.test(clean)
}

export function isOwnerMember(member) {
  return Boolean(member && member.space === 'proprietaire')
}

export function normalizeMemberPermissions(rawPermissions, space = 'commercial') {
  if (space === 'proprietaire') {
    return [...ALL_OWNER_PERMISSIONS]
  }
  const allowedKeys = new Set(AGENT_PERMISSION_OPTIONS.map((p) => p.key))
  if (!Array.isArray(rawPermissions)) {
    return [...DEFAULT_AGENT_PERMISSIONS]
  }
  const cleaned = []
  for (const item of rawPermissions) {
    const key = String(item || '').trim()
    if (allowedKeys.has(key) && !cleaned.includes(key)) {
      cleaned.push(key)
    }
  }
  return cleaned
}

export function memberHasPermission(member, permissionKey) {
  if (!member) return false
  if (isOwnerMember(member)) return true
  if (permissionKey === 'support') return true
  if (permissionKey === 'settings' || permissionKey === 'integrations') return false
  const perms = normalizeMemberPermissions(member.permissions, member.space)
  return perms.includes(permissionKey)
}

export function canViewMargins(member) {
  return memberHasPermission(member, 'margins')
}

export function getNavKeyForPath(pathname = '/') {
  const clean = String(pathname || '/').split('?')[0].toLowerCase()
  if (clean === '/' || clean === '') return 'mentor'
  if (clean.startsWith('/dashboard')) return 'dashboard'
  if (clean.startsWith('/inbox')) return 'inbox'
  if (clean.startsWith('/messages') || clean.startsWith('/whatsapp')) return 'messages'
  if (clean.startsWith('/meetings')) return 'meetings'
  if (clean.startsWith('/products')) return 'products'
  if (clean.startsWith('/organic')) return 'organic'
  if (clean.startsWith('/orders')) return 'orders'
  if (clean.startsWith('/caisse') || clean.startsWith('/cash-register')) return 'caisse'
  if (clean.startsWith('/tasks')) return 'tasks'
  if (clean.startsWith('/leads')) return 'leads'
  if (clean.startsWith('/customers')) return 'customers'
  if (clean.startsWith('/settings')) return 'settings'
  if (clean.startsWith('/integrations')) return 'integrations'
  if (clean.startsWith('/support')) return 'support'
  return 'mentor'
}

export function getFirstAllowedRoute(member) {
  if (!member || isOwnerMember(member)) return '/'
  const perms = normalizeMemberPermissions(member.permissions, member.space)
  for (const opt of AGENT_PERMISSION_OPTIONS) {
    if (perms.includes(opt.key)) return opt.route
  }
  return '/support'
}

export function sanitizeWorkerPublic(worker) {
  if (!worker || typeof worker !== 'object') return null
  const { pin, pinHash, ...rest } = worker
  const space = worker.space === 'proprietaire' ? 'proprietaire' : 'commercial'
  return {
    ...rest,
    space,
    specialties: Array.isArray(worker.specialties) ? [...worker.specialties] : [],
    assignedLeadNames: Array.isArray(worker.assignedLeadNames) ? [...worker.assignedLeadNames] : [],
    permissions: normalizeMemberPermissions(worker.permissions, space),
    hasPin: Boolean(pin || pinHash),
  }
}

export function toLoginProfileSummary(worker) {
  if (!worker || typeof worker !== 'object') return null
  return {
    id: worker.id,
    firstName: worker.firstName || worker.shortName,
    lastName: worker.lastName || '',
    name: worker.name,
    shortName: worker.shortName || worker.firstName,
    role: worker.role,
    space: worker.space,
    spaceLabel: worker.spaceLabel,
    gradient: worker.gradient,
    avatarColor: worker.avatarColor,
  }
}

export function getMentorThreadStorageKey(memberId) {
  const cleanId = String(memberId || 'anonymous').trim().toLowerCase()
  return `maryline_mentor_thread_v2_${cleanId}`
}
