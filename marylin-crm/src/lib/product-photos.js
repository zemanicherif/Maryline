export const BOUTIQUE_COLOR_PRESETS = [
  { name: 'Bleu glacier', hex: '#93C5FD' },
  { name: 'Écru', hex: '#EFECE6' },
  { name: 'Beige sable', hex: '#D6C3A5' },
  { name: 'Vert sauge', hex: '#84A98C' },
  { name: 'Émeraude', hex: '#059669' },
  { name: 'Noir profond', hex: '#18181B' },
  { name: 'Marron cognac', hex: '#8B4513' },
  { name: 'Camel', hex: '#C19A6B' },
  { name: 'Ivoire', hex: '#FAF8F0' },
  { name: 'Blanc cassé', hex: '#F3F4F6' },
  { name: 'Doré', hex: '#D4AF37' },
  { name: 'Bordeaux', hex: '#7F1D1D' },
  { name: 'Rose poudré', hex: '#F4ACB7' },
  { name: 'Terracotta', hex: '#C2410C' },
]

const COLOR_KEYWORDS = [
  { match: ['bleu glacier', 'glacier', 'ciel'], hex: '#93C5FD' },
  { match: ['bleu nuit', 'marine'], hex: '#1E3A8A' },
  { match: ['bleu'], hex: '#3B82F6' },
  { match: ['écru', 'ecru'], hex: '#EFECE6' },
  { match: ['beige', 'sable'], hex: '#D6C3A5' },
  { match: ['vert sauge', 'sauge'], hex: '#84A98C' },
  { match: ['émeraude', 'emeraude'], hex: '#059669' },
  { match: ['vert'], hex: '#16A34A' },
  { match: ['noir'], hex: '#18181B' },
  { match: ['cognac'], hex: '#8B4513' },
  { match: ['marron', 'chocolat', 'brun'], hex: '#78350F' },
  { match: ['camel', 'caramel'], hex: '#C19A6B' },
  { match: ['ivoire', 'crème', 'creme'], hex: '#FAF8F0' },
  { match: ['blanc'], hex: '#F3F4F6' },
  { match: ['doré', 'dore', 'or'], hex: '#D4AF37' },
  { match: ['argent'], hex: '#CBD5E1' },
  { match: ['bordeaux', 'grenat'], hex: '#7F1D1D' },
  { match: ['rouge', 'carmin'], hex: '#DC2626' },
  { match: ['rose', 'poudré', 'poudre'], hex: '#F4ACB7' },
  { match: ['fuchsia', 'magenta'], hex: '#DB2777' },
  { match: ['terracotta', 'ocre', 'rouille'], hex: '#C2410C' },
  { match: ['jaune', 'moutarde'], hex: '#EAB308' },
  { match: ['violet', 'lavande', 'prune'], hex: '#7E22CE' },
  { match: ['gris', 'anthracite'], hex: '#64748B' },
]

export function guessColorHex(colorName = '', fallback = '#D6C3A5') {
  const clean = String(colorName || '').trim().toLocaleLowerCase('fr')
  if (!clean) return fallback
  const preset = BOUTIQUE_COLOR_PRESETS.find((p) => p.name.toLocaleLowerCase('fr') === clean)
  if (preset) return preset.hex
  const keywordMatch = COLOR_KEYWORDS.find((entry) =>
    entry.match.some((kw) => clean.includes(kw))
  )
  return keywordMatch ? keywordMatch.hex : fallback
}

export function extractSizesPart(variantsStr = '') {
  const raw = String(variantsStr || '').trim()
  if (!raw) return 'S, M, L'
  if (raw.includes('·')) {
    return raw.split('·')[0].trim() || 'S, M, L'
  }
  return raw
}

export function extractColorsPart(variantsStr = '') {
  const raw = String(variantsStr || '').trim()
  if (!raw || !raw.includes('·')) return []
  const afterDot = raw.split('·').slice(1).join('·').trim()
  if (!afterDot) return []
  return afterDot
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
}

export function isValidColorHex(hex) {
  return /^#[0-9a-fA-F]{6}$/.test(String(hex || '').trim())
}

export function normalizeProductPhotos(photos, fallbackVariants = '') {
  if (Array.isArray(photos) && photos.length > 0) {
    return photos
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null
        const url = String(item.url || '').trim()
        const colorName = String(item.colorName || '').trim()
        if (!url && !colorName) return null
        const colorHex = isValidColorHex(item.colorHex)
          ? String(item.colorHex).trim()
          : guessColorHex(colorName, BOUTIQUE_COLOR_PRESETS[idx % BOUTIQUE_COLOR_PRESETS.length].hex)
        return {
          id: String(item.id || `photo-${idx + 1}`).trim(),
          url,
          colorName: colorName || `Coloris ${idx + 1}`,
          colorHex,
        }
      })
      .filter(Boolean)
  }

  const parsedColors = extractColorsPart(fallbackVariants)
  if (parsedColors.length > 0) {
    return parsedColors.map((colorName, idx) => ({
      id: `studio-${idx + 1}`,
      url: '',
      colorName,
      colorHex: guessColorHex(colorName, BOUTIQUE_COLOR_PRESETS[idx % BOUTIQUE_COLOR_PRESETS.length].hex),
    }))
  }

  return []
}

export function syncColorsToVariants(variantsStr = '', photos = []) {
  const sizesPart = extractSizesPart(variantsStr)
  const seen = new Set()
  const uniqueColors = []

  for (const photo of Array.isArray(photos) ? photos : []) {
    const label = String(photo?.colorName || '').trim()
    if (!label) continue
    const key = label.toLocaleLowerCase('fr')
    if (seen.has(key)) continue
    seen.add(key)
    uniqueColors.push(label)
  }

  if (uniqueColors.length === 0) {
    return String(variantsStr || '').trim() || sizesPart
  }

  return `${sizesPart} · ${uniqueColors.join(', ')}`
}

export function getNextCarouselIndex(currentIndex, total, direction = 'next') {
  const count = Math.max(0, Number(total) || 0)
  if (count <= 1) return 0
  const safeCurrent = ((Number(currentIndex) || 0) % count + count) % count
  if (direction === 'prev') {
    return (safeCurrent - 1 + count) % count
  }
  return (safeCurrent + 1) % count
}
