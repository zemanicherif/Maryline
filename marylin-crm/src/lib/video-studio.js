import { formatCfa } from './crm-metrics.js'
import { extractSizesPart, normalizeProductPhotos } from './product-photos.js'

export const MARYLINE_BRAND_LOGO_URL =
  '/assets/aistudio/ba642935-e668-43db-8e8c-db1e8775f408_5c67b4a8.jpg'

export const VIDEO_STYLE_PRESETS = [
  {
    id: 'editorial',
    name: 'Éditorial Showroom',
    tagline: 'Lin & ivoire chic, reflets dorés',
    bgTop: '#F8F5EE',
    bgBottom: '#EAE2D3',
    cardBg: 'rgba(255, 255, 255, 0.88)',
    cardBorder: 'rgba(212, 175, 55, 0.45)',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    accent: '#059669',
    accentSoft: 'rgba(5, 150, 105, 0.12)',
    gold: '#C59B43',
    pillBg: 'rgba(15, 23, 42, 0.88)',
    pillText: '#FFFFFF',
    glowColor: 'rgba(16, 185, 129, 0.16)',
  },
  {
    id: 'obsidian',
    name: 'Émeraude Obsidienne',
    tagline: 'Nuit luxe, verre dépoli émeraude',
    bgTop: '#05120E',
    bgBottom: '#0B231B',
    cardBg: 'rgba(13, 33, 26, 0.78)',
    cardBorder: 'rgba(167, 243, 208, 0.32)',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    gold: '#E5C158',
    pillBg: 'rgba(16, 185, 129, 0.92)',
    pillText: '#04140E',
    glowColor: 'rgba(16, 185, 129, 0.28)',
  },
  {
    id: 'drop',
    name: 'Drop Dynamique',
    tagline: 'Rythme Reels & TikTok énergique',
    bgTop: '#0F172A',
    bgBottom: '#064E3B',
    cardBg: 'rgba(255, 255, 255, 0.12)',
    cardBorder: 'rgba(52, 211, 153, 0.55)',
    textPrimary: '#FFFFFF',
    textSecondary: '#D1FAE5',
    accent: '#10B981',
    accentSoft: 'rgba(16, 185, 129, 0.22)',
    gold: '#FBBF24',
    pillBg: '#FBBF24',
    pillText: '#0F172A',
    glowColor: 'rgba(52, 211, 153, 0.30)',
  },
]

export function getVideoStylePreset(styleId = 'editorial') {
  return VIDEO_STYLE_PRESETS.find((s) => s.id === styleId) || VIDEO_STYLE_PRESETS[0]
}

export function generateFallbackFashionHooks(product = {}) {
  const name = String(product?.name || 'Pièce signature').trim()
  const category = String(product?.category || 'Collection').trim()
  const desc = String(product?.description || '').trim()

  const hooks = []
  if (desc && desc.length <= 58) {
    hooks.push(desc)
  }
  hooks.push(
    `Coupe impeccable · ${category} signature`,
    'L’élégance du quotidien',
    `Pièce phare ${name.split(' ').slice(0, 3).join(' ')} · À découvrir`
  )
  return Array.from(new Set(hooks)).slice(0, 3)
}

export function generateFallbackFashionCampaignHooks(products = []) {
  const count = Array.isArray(products) ? products.length : 0
  const hooks = [
    'Découvrez les nouveautés du moment',
    count > 1 ? `${count} pièces, un seul coup de cœur` : 'Des pièces choisies pour vous',
    'Trouvez votre prochain look préféré',
  ]
  return hooks.slice(0, 3)
}

export function buildSocialVideoCaption(product = {}, brand = {}, hook = '') {
  const boutiqueName = String(brand?.boutiqueName || 'MARYLINE').trim()
  const boutiqueSubtitle = String(brand?.boutiqueSubtitle || 'FP ONLINE STORE').trim()
  const businessPhone = String(brand?.businessPhone || '').trim()
  const name = String(product?.name || 'Nouvel arrivage').trim()
  const priceLabel = formatCfa(product?.price || 0)
  const sizes = extractSizesPart(product?.variants || '')
  const slides = normalizeProductPhotos(product?.photos, product?.variants)
  const colors = slides.map((s) => s.colorName).filter(Boolean).join(', ')

  const lines = [
    `✨ ${name} — ${boutiqueName} · ${boutiqueSubtitle}`,
    hook ? `« ${hook.trim()} »` : null,
    `💎 Prix : ${priceLabel}`,
    sizes ? `📏 Tailles : ${sizes}` : null,
    colors ? `🎨 Coloris : ${colors}` : null,
    businessPhone
      ? `📲 Commandez vite sur WhatsApp : ${businessPhone}`
      : `📲 Commandez directement par message WhatsApp !`,
    '',
    '#ModeHomme #Lookbook #Style #FPOnlineStore #Maryline #OOTD',
  ].filter((line) => line !== null)

  return lines.join('\n')
}

export function buildSocialCampaignCaption(products = [], brand = {}, hook = '') {
  const boutiqueName = String(brand?.boutiqueName || 'MARYLINE').trim()
  const boutiqueSubtitle = String(brand?.boutiqueSubtitle || 'FP ONLINE STORE').trim()
  const businessPhone = String(brand?.businessPhone || '').trim()
  const productLines = (Array.isArray(products) ? products : []).map((product) => (
    `• ${String(product?.name || 'Article').trim()} — ${formatCfa(product?.price || 0)}`
  ))

  return [
    `✨ Notre sélection ${boutiqueName} · ${boutiqueSubtitle}`,
    hook ? `« ${hook.trim()} »` : null,
    ...productLines,
    businessPhone
      ? `📲 Commandez sur WhatsApp : ${businessPhone}`
      : '📲 Écrivez-nous sur WhatsApp pour commander.',
    '',
    '#Mode #Lookbook #Style #FPOnlineStore #Maryline',
  ].filter((line) => line !== null).join('\n')
}

export function buildVideoMarketingPlan(product = {}, options = {}) {
  const style = getVideoStylePreset(options.styleId)
  const rawSlides = normalizeProductPhotos(product?.photos, product?.variants)
  const slides =
    rawSlides.length > 0
      ? rawSlides
      : [
          {
            id: 'default-1',
            url: '',
            colorName: 'Édition Atelier',
            colorHex: '#D6C3A5',
          },
        ]

  const introDuration = style.id === 'drop' ? 0.85 : 1.15
  const perSlideDuration = style.id === 'drop' ? 1.55 : 2.15
  const outroDuration = style.id === 'drop' ? 1.85 : 2.25
  const slidesTotal = slides.length * perSlideDuration
  const totalDuration = Number((introDuration + slidesTotal + outroDuration).toFixed(2))

  return {
    width: 1080,
    height: 1920,
    fps: 30,
    style,
    slides,
    introDuration,
    perSlideDuration,
    outroDuration,
    totalDuration,
    productName: String(product?.name || 'Nouvelle pièce').trim(),
    category: String(product?.category || 'Collection').trim(),
    sku: String(product?.sku || '').trim(),
    priceText: formatCfa(product?.price || 0),
    sizesText: String(product?.variants || '').trim()
      ? extractSizesPart(product.variants)
      : '',
    hookText:
      String(options.hookText || '').trim() ||
      generateFallbackFashionHooks(product)[0],
    boutiqueName: String(options.boutiqueName || 'MARYLINE').trim(),
    boutiqueSubtitle: String(options.boutiqueSubtitle || 'FP ONLINE STORE').trim(),
    businessPhone: String(options.businessPhone || '').trim(),
    brandLogoUrl:
      String(options.brandLogoUrl || '').trim() ||
      (String(options.boutiqueName || 'MARYLINE').trim().toUpperCase() === 'MARYLINE'
        ? MARYLINE_BRAND_LOGO_URL
        : ''),
    trackingCode: String(options.trackingCode || '').trim(),
    testimonial:
      options.testimonial && String(options.testimonial.quote || '').trim()
        ? {
            quote: String(options.testimonial.quote || '').trim(),
            customerName: String(options.testimonial.customerName || 'Client vérifié').trim(),
            city: String(options.testimonial.city || 'Ouagadougou').trim(),
            rating: Math.min(5, Math.max(1, Math.round(Number(options.testimonial.rating ?? 5)) || 5)),
          }
        : null,
  }
}

export function buildVideoCampaignPlan(products = [], options = {}) {
  const selectedProducts = Array.isArray(products) ? products.filter(Boolean) : []
  if (selectedProducts.length === 0) return null

  const style = getVideoStylePreset(options.styleId)
  const slides = selectedProducts.map((product, index) => {
    const photo = normalizeProductPhotos(product?.photos, product?.variants)[0]
    return {
      id: `campaign-${product.id ?? index}`,
      url: photo?.url || '',
      colorName: photo?.colorName || product?.name || 'Sélection boutique',
      colorHex: photo?.colorHex || '#D6C3A5',
      productName: String(product?.name || 'Article').trim(),
      category: String(product?.category || 'Collection').trim(),
      priceText: formatCfa(product?.price || 0),
      sizesText: String(product?.variants || '').trim()
        ? extractSizesPart(product.variants)
        : '',
    }
  })

  const introDuration = style.id === 'drop' ? 0.85 : 1.15
  const perSlideDuration = style.id === 'drop' ? 2.1 : 2.55
  const outroDuration = style.id === 'drop' ? 2.2 : 2.5
  const totalDuration = Number((introDuration + slides.length * perSlideDuration + outroDuration).toFixed(2))
  const lowestPrice = Math.min(...selectedProducts.map((product) => Number(product.price) || 0))

  return {
    width: 1080,
    height: 1920,
    fps: 30,
    style,
    slides,
    introDuration,
    perSlideDuration,
    outroDuration,
    totalDuration,
    isCampaign: true,
    campaignCount: selectedProducts.length,
    productName: 'Sélection du moment',
    category: 'Collection',
    priceText: lowestPrice > 0 ? `À partir de ${formatCfa(lowestPrice)}` : 'Découvrez la sélection',
    hookText: String(options.hookText || '').trim() || 'Découvrez nos nouveautés',
    boutiqueName: String(options.boutiqueName || 'MARYLINE').trim(),
    boutiqueSubtitle: String(options.boutiqueSubtitle || 'FP ONLINE STORE').trim(),
    businessPhone: String(options.businessPhone || '').trim(),
    brandLogoUrl:
      String(options.brandLogoUrl || '').trim() ||
      (String(options.boutiqueName || 'MARYLINE').trim().toUpperCase() === 'MARYLINE'
        ? MARYLINE_BRAND_LOGO_URL
        : ''),
  }
}

export function pickSupportedVideoMimeType(
  mediaRecorderGlobal = globalThis?.MediaRecorder,
  hasAudio = false
) {
  const candidates = hasAudio
    ? [
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4', extension: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
      ]
    : [
        { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
        { mimeType: 'video/mp4', extension: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
      ]
  if (!mediaRecorderGlobal || typeof mediaRecorderGlobal.isTypeSupported !== 'function') {
    return { mimeType: '', extension: 'webm' }
  }
  for (const candidate of candidates) {
    if (mediaRecorderGlobal.isTypeSupported(candidate.mimeType)) {
      return candidate
    }
  }
  return { mimeType: '', extension: 'webm' }
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0))
}

function easeOutCubic(t) {
  const x = clamp01(t)
  return 1 - Math.pow(1 - x, 3)
}

function easeInOutQuart(t) {
  const x = clamp01(t)
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines = []
  let current = words[0]
  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`
    if (ctx.measureText(next).width <= maxWidth) {
      current = next
    } else {
      lines.push(current)
      current = words[i]
      if (lines.length >= maxLines - 1) {
        // Fill remaining line and truncate cleanly if needed
        const rest = [current, ...words.slice(i + 1)].join(' ')
        let trimmed = rest
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd()
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`)
        return lines
      }
    }
  }
  lines.push(current)
  return lines
}

function drawCoverImage(ctx, img, dx, dy, dw, dh, zoom = 1, panX = 0, panY = 0) {
  const iw = img.naturalWidth || img.width || dw
  const ih = img.naturalHeight || img.height || dh
  const scale = Math.max(dw / iw, dh / ih) * zoom
  const sw = dw / scale
  const sh = dh / scale
  const sx = Math.max(0, Math.min(iw - sw, (iw - sw) / 2 + panX * (iw - sw) * 0.45))
  const sy = Math.max(0, Math.min(ih - sh, (ih - sh) / 2 + panY * (ih - sh) * 0.45))
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

function drawStudioGarmentOnCanvas(ctx, category, colorHex, cx, cy, size) {
  const cat = String(category || '').toLowerCase()
  ctx.save()
  ctx.translate(cx, cy)
  const s = size / 120
  ctx.scale(s, s)
  ctx.translate(-60, -55)

  ctx.fillStyle = colorHex || '#D6C3A5'
  ctx.strokeStyle = '#1E293B'
  ctx.lineWidth = 2.4
  ctx.lineJoin = 'round'

  ctx.beginPath()
  if (cat.includes('chaussure') || cat.includes('mocassin') || cat.includes('sneaker')) {
    ctx.moveTo(22, 66)
    ctx.quadraticCurveTo(24, 44, 42, 40)
    ctx.lineTo(52, 50)
    ctx.quadraticCurveTo(75, 52, 94, 58)
    ctx.quadraticCurveTo(102, 61, 102, 74)
    ctx.lineTo(22, 74)
    ctx.closePath()
  } else if (cat.includes('pantalon') || cat.includes('jean')) {
    ctx.moveTo(36, 16)
    ctx.lineTo(84, 16)
    ctx.lineTo(89, 96)
    ctx.lineTo(66, 96)
    ctx.lineTo(60, 52)
    ctx.lineTo(54, 96)
    ctx.lineTo(31, 96)
    ctx.closePath()
  } else if (cat.includes('t-shirt') || cat.includes('polo')) {
    ctx.moveTo(36, 20)
    ctx.lineTo(48, 16)
    ctx.quadraticCurveTo(60, 24, 72, 16)
    ctx.lineTo(84, 20)
    ctx.lineTo(98, 40)
    ctx.lineTo(84, 48)
    ctx.lineTo(78, 38)
    ctx.lineTo(78, 90)
    ctx.lineTo(42, 90)
    ctx.lineTo(42, 38)
    ctx.lineTo(36, 48)
    ctx.lineTo(22, 40)
    ctx.closePath()
  } else if (cat.includes('accessoire')) {
    ctx.arc(60, 52, 24, 0, Math.PI * 2)
  } else {
    // Chemise / Ensemble silhouette
    ctx.moveTo(38, 18)
    ctx.lineTo(49, 14)
    ctx.lineTo(60, 22)
    ctx.lineTo(71, 14)
    ctx.lineTo(82, 18)
    ctx.lineTo(94, 74)
    ctx.lineTo(81, 78)
    ctx.lineTo(77, 42)
    ctx.lineTo(77, 92)
    ctx.lineTo(43, 92)
    ctx.lineTo(43, 42)
    ctx.lineTo(39, 78)
    ctx.lineTo(26, 74)
    ctx.closePath()
  }
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function getBrandInitials(name = 'ML') {
  const words = String(name || 'ML').trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase()
  const clean = String(name || 'ML').replace(/[^A-Za-z0-9]/g, '')
  if (clean.toUpperCase() === 'MARYLINE') return 'ML'
  return (clean.slice(0, 2) || 'ML').toUpperCase()
}

function drawBrandLogoBadge(
  ctx,
  cx,
  cy,
  r,
  plan,
  loadedImages = {},
  elapsedSec = 0,
  withHalo = false
) {
  ctx.save()

  if (withHalo) {
    // Rotating champagne/emerald halo matching LoginSplashReveal
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(elapsedSec * 0.7)
    ctx.beginPath()
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(197, 155, 67, 0.55)'
    ctx.lineWidth = Math.max(2, r * 0.045)
    ctx.setLineDash([r * 0.16, r * 0.18])
    ctx.stroke()
    ctx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r * 1.09, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)'
    ctx.lineWidth = Math.max(2, r * 0.05)
    ctx.stroke()
    ctx.restore()
  }

  // Crisp white circular background medallion
  ctx.save()
  ctx.shadowColor = 'rgba(10, 28, 22, 0.16)'
  ctx.shadowBlur = r * 0.35
  ctx.shadowOffsetY = r * 0.08
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()

  const logoImg = plan?.brandLogoUrl ? loadedImages?.[plan.brandLogoUrl] : null
  const hasLoadedLogo = Boolean(logoImg && (logoImg.naturalWidth || logoImg.width))

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2)

  if (hasLoadedLogo) {
    // Zoom slightly to crop away the dark outer frame of the JPG, preserving pure white disc + green ML monogram
    drawCoverImage(ctx, logoImg, cx - r, cy - r, r * 2, r * 2, 1.24, 0, 0)
  } else {
    ctx.fillStyle = '#059669'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${Math.round(r * 0.84)}px "Outfit", system-ui, sans-serif`
    ctx.fillText(getBrandInitials(plan?.boutiqueName), cx, cy + r * 0.04)
  }
  ctx.restore()

  // Delicate outer emerald/gold ring border
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.lineWidth = Math.max(1.5, r * 0.055)
  ctx.strokeStyle = withHalo ? 'rgba(16, 185, 129, 0.72)' : 'rgba(16, 185, 129, 0.45)'
  ctx.stroke()

  ctx.restore()
}

export function renderVideoFrame(ctx, width, height, plan, elapsedSec, loadedImages = {}) {
  const { style, slides, introDuration, perSlideDuration, totalDuration } = plan
  const t = Math.max(0, Math.min(totalDuration, elapsedSec))
  const S = width / 1080 // scale factor relative to 1080x1920

  // 1. Background gradient + subtle animated glow orbs
  const bgGrad = ctx.createLinearGradient(0, 0, width * 0.3, height)
  bgGrad.addColorStop(0, style.bgTop)
  bgGrad.addColorStop(1, style.bgBottom)
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, width, height)

  const orbPhase = (t / Math.max(1, totalDuration)) * Math.PI * 2
  const orb1X = width * (0.22 + Math.sin(orbPhase) * 0.08)
  const orb1Y = height * (0.24 + Math.cos(orbPhase) * 0.05)
  const rad1 = ctx.createRadialGradient(orb1X, orb1Y, 0, orb1X, orb1Y, width * 0.62)
  rad1.addColorStop(0, style.glowColor)
  rad1.addColorStop(1, 'transparent')
  ctx.fillStyle = rad1
  ctx.fillRect(0, 0, width, height)

  const orb2X = width * (0.82 - Math.cos(orbPhase) * 0.07)
  const orb2Y = height * (0.78 + Math.sin(orbPhase) * 0.05)
  const rad2 = ctx.createRadialGradient(orb2X, orb2Y, 0, orb2X, orb2Y, width * 0.58)
  rad2.addColorStop(0, style.accentSoft)
  rad2.addColorStop(1, 'transparent')
  ctx.fillStyle = rad2
  ctx.fillRect(0, 0, width, height)

  // Determine current phase
  const slidesStart = introDuration
  const slidesEnd = introDuration + slides.length * perSlideDuration
  const isOutro = t >= slidesEnd
  const activeSlideIndex = isOutro
    ? slides.length - 1
    : Math.max(0, Math.min(slides.length - 1, Math.floor(Math.max(0, t - slidesStart) / perSlideDuration)))
  const slideLocalT = isOutro
    ? 1
    : clamp01((t - (slidesStart + activeSlideIndex * perSlideDuration)) / perSlideDuration)

  // 2. Top Brand Header (always anchored cleanly with safe margin for Reels/TikTok UI)
  const headerY = 92 * S
  const headerAlpha = easeOutCubic(Math.min(1, t / 0.45))
  ctx.save()
  ctx.globalAlpha = headerAlpha

  // Brand emblem pill
  const pillW = 660 * S
  const pillH = 92 * S
  const pillX = (width - pillW) / 2
  roundRectPath(ctx, pillX, headerY, pillW, pillH, 46 * S)
  ctx.fillStyle = style.cardBg
  ctx.fill()
  ctx.lineWidth = 2 * S
  ctx.strokeStyle = style.cardBorder
  ctx.stroke()

  drawBrandLogoBadge(ctx, pillX + 54 * S, headerY + pillH / 2, 27 * S, plan, loadedImages, t, false)

  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = style.textPrimary
  ctx.font = `700 ${Math.round(30 * S)}px "Outfit", system-ui, sans-serif`
  ctx.fillText(plan.boutiqueName.toUpperCase(), pillX + 98 * S, headerY + 36 * S)

  ctx.fillStyle = style.accent
  ctx.font = `600 ${Math.round(20 * S)}px "Manrope", system-ui, sans-serif`
  ctx.fillText(plan.boutiqueSubtitle.toUpperCase(), pillX + 98 * S, headerY + 64 * S)

  // Category tag on right of pill
  ctx.textAlign = 'right'
  ctx.fillStyle = style.textSecondary
  ctx.font = `600 ${Math.round(20 * S)}px "IBM Plex Mono", monospace`
  ctx.fillText(plan.category.toUpperCase(), pillX + pillW - 34 * S, headerY + pillH / 2)
  ctx.restore()

  // Drop Ticker Banner for 'drop' style
  if (style.id === 'drop') {
    ctx.save()
    const tickerY = 208 * S
    const tickerH = 44 * S
    ctx.fillStyle = style.accentSoft
    ctx.fillRect(0, tickerY, width, tickerH)
    ctx.fillStyle = style.textSecondary
    ctx.font = `700 ${Math.round(20 * S)}px "IBM Plex Mono", monospace`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const tickerStr = plan.isCampaign
      ? `SÉLECTION  •  ${plan.boutiqueSubtitle}  •  ${plan.campaignCount} ARTICLES  •  `
      : `NOUVELLE SÉLECTION  •  ${plan.boutiqueSubtitle}  •  ${plan.priceText}  •  `
    const loopW = ctx.measureText(tickerStr).width
    const offset = -((t * 140 * S) % loopW)
    for (let x = offset; x < width + loopW; x += loopW) {
      ctx.fillText(tickerStr, x, tickerY + tickerH / 2)
    }
    ctx.restore()
  }

  // 3. Central Editorial Photo Stage (9:16 centerpiece)
  const stageX = 84 * S
  const stageY = (style.id === 'drop' ? 278 : 230) * S
  const stageW = width - stageX * 2
  const stageH = 1040 * S

  const stageEnter = easeOutCubic(Math.min(1, t / 0.75))
  const stageScale = isOutro ? 0.96 : 0.94 + stageEnter * 0.06
  const stageOpacity = isOutro ? 1 - clamp01((t - slidesEnd) / 0.45) * 0.78 : stageEnter

  ctx.save()
  ctx.globalAlpha = stageOpacity
  ctx.translate(width / 2, stageY + stageH / 2)
  ctx.scale(stageScale, stageScale)
  ctx.translate(-width / 2, -(stageY + stageH / 2))

  // Soft elevation shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)'
  ctx.shadowBlur = 46 * S
  ctx.shadowOffsetY = 22 * S
  roundRectPath(ctx, stageX, stageY, stageW, stageH, 44 * S)
  ctx.fillStyle = '#EAE6DE'
  ctx.fill()
  ctx.shadowColor = 'transparent'

  // Clip to rounded editorial frame
  ctx.save()
  roundRectPath(ctx, stageX, stageY, stageW, stageH, 44 * S)
  ctx.clip()

  const activeSlide = slides[activeSlideIndex]
  const prevSlide = activeSlideIndex > 0 ? slides[activeSlideIndex - 1] : null
  const crossfadeT = t < slidesStart ? 1 : easeInOutQuart(Math.min(1, slideLocalT / 0.28))

  const drawSlideVisual = (slide, localProgress, alpha) => {
    if (!slide) return
    ctx.save()
    ctx.globalAlpha *= alpha
    const img = slide.url ? loadedImages[slide.url] : null
    if (img && (img.naturalWidth || img.width)) {
      const kenBurnsZoom = 1.03 + localProgress * 0.09
      const panDir = activeSlideIndex % 2 === 0 ? 1 : -1
      const panX = (localProgress - 0.5) * 0.25 * panDir
      drawCoverImage(ctx, img, stageX, stageY, stageW, stageH, kenBurnsZoom, panX, 0)
    } else {
      const studioGrad = ctx.createRadialGradient(
        stageX + stageW * 0.35,
        stageY + stageH * 0.3,
        0,
        stageX + stageW * 0.5,
        stageY + stageH * 0.5,
        stageW * 0.85
      )
      studioGrad.addColorStop(0, '#FFFFFF')
      studioGrad.addColorStop(0.58, `${slide.colorHex || '#E5E7EB'}55`)
      studioGrad.addColorStop(1, '#E5E2DA')
      ctx.fillStyle = studioGrad
      ctx.fillRect(stageX, stageY, stageW, stageH)

      const silhouetteScale = 1 + localProgress * 0.06
      drawStudioGarmentOnCanvas(
        ctx,
        slide.category || plan.category,
        slide.colorHex || '#D6C3A5',
        stageX + stageW / 2,
        stageY + stageH * (plan.testimonial?.quote ? 0.39 : 0.46),
        520 * S * silhouetteScale
      )

      if (!plan.testimonial?.quote) {
        ctx.textAlign = 'center'
        ctx.fillStyle = '#334155'
        ctx.font = `600 ${Math.round(30 * S)}px "Manrope", system-ui, sans-serif`
        ctx.fillText(`Teinte · ${slide.colorName}`, stageX + stageW / 2, stageY + stageH * 0.77)
      }
    }
    ctx.restore()
  }

  if (prevSlide && crossfadeT < 1) {
    drawSlideVisual(prevSlide, 1, 1)
  }
  drawSlideVisual(activeSlide, slideLocalT, crossfadeT)

  // Specular light sweep across garment
  const sweepProgress = (slideLocalT * 1.3) % 1.3
  const sweepX = stageX + (sweepProgress - 0.25) * stageW * 1.4
  const sheenGrad = ctx.createLinearGradient(sweepX - 180 * S, stageY, sweepX + 180 * S, stageY + stageH)
  sheenGrad.addColorStop(0, 'transparent')
  sheenGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)')
  sheenGrad.addColorStop(1, 'transparent')
  ctx.fillStyle = sheenGrad
  ctx.fillRect(stageX, stageY, stageW, stageH)

  // Bottom contrast gradient on photo
  const scrimH = plan.testimonial?.quote ? 390 * S : 280 * S
  const scrim = ctx.createLinearGradient(0, stageY + stageH - scrimH, 0, stageY + stageH)
  scrim.addColorStop(0, 'transparent')
  scrim.addColorStop(1, 'rgba(7, 15, 12, 0.84)')
  ctx.fillStyle = scrim
  ctx.fillRect(stageX, stageY + stageH - scrimH, stageW, scrimH)

  // Verified Client Testimonial Social-Proof Overlay (if present)
  if (plan.testimonial?.quote) {
    const tCardX = stageX + 34 * S
    const tCardW = stageW - 68 * S
    const tCardH = 180 * S
    const tCardY = stageY + stageH - 280 * S

    ctx.save()
    roundRectPath(ctx, tCardX, tCardY, tCardW, tCardH, 24 * S)
    ctx.fillStyle = 'rgba(10, 20, 17, 0.86)'
    ctx.fill()
    ctx.lineWidth = 2 * S
    ctx.strokeStyle = style.gold || 'rgba(197, 155, 67, 0.65)'
    ctx.stroke()

    const stars = '★'.repeat(plan.testimonial.rating || 5)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#FBBF24'
    ctx.font = `700 ${Math.round(21 * S)}px "Manrope", system-ui, sans-serif`
    ctx.fillText(`${stars}  AVIS CLIENT VÉRIFIÉ`, tCardX + 26 * S, tCardY + 34 * S)

    ctx.fillStyle = '#FFFFFF'
    ctx.font = `600 ${Math.round(25 * S)}px "Manrope", system-ui, sans-serif`
    const quoteLines = wrapTextLines(ctx, `« ${plan.testimonial.quote} »`, tCardW - 52 * S, 2)
    quoteLines.forEach((line, idx) => {
      ctx.fillText(line, tCardX + 26 * S, tCardY + (76 + idx * 34) * S)
    })

    ctx.fillStyle = '#A7F3D0'
    ctx.font = `600 ${Math.round(21 * S)}px "IBM Plex Mono", monospace`
    ctx.fillText(
      `${plan.testimonial.customerName} · ${plan.testimonial.city}`,
      tCardX + 26 * S,
      tCardY + tCardH - 24 * S
    )
    ctx.restore()
  }

  // Active color & counter badge inside bottom of photo
  ctx.textBaseline = 'middle'
  const badgeY = stageY + stageH - 58 * S
  ctx.beginPath()
  ctx.arc(stageX + 54 * S, badgeY, 15 * S, 0, Math.PI * 2)
  ctx.fillStyle = activeSlide?.colorHex || '#E5E7EB'
  ctx.fill()
  ctx.lineWidth = 3 * S
  ctx.strokeStyle = '#FFFFFF'
  ctx.stroke()

  ctx.textAlign = 'left'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `600 ${Math.round(30 * S)}px "Manrope", system-ui, sans-serif`
  ctx.fillText(activeSlide?.colorName || 'Édition Atelier', stageX + 86 * S, badgeY)

  if (slides.length > 1) {
    ctx.textAlign = 'right'
    ctx.font = `600 ${Math.round(26 * S)}px "IBM Plex Mono", monospace`
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillText(`0${activeSlideIndex + 1} / 0${slides.length}`, stageX + stageW - 42 * S, badgeY)
  }

  // Optional Organic Tracking Badge at top-left of photo
  if (plan.trackingCode) {
    ctx.font = `700 ${Math.round(24 * S)}px "IBM Plex Mono", monospace`
    const codeLabel = `CODE ${plan.trackingCode}`
    const codeW = Math.max(190 * S, ctx.measureText(codeLabel).width + 52 * S)
    const codeH = 56 * S
    const codeX = stageX + 28 * S
    const codeY = stageY + 34 * S
    roundRectPath(ctx, codeX, codeY, codeW, codeH, 28 * S)
    ctx.fillStyle = 'rgba(10, 20, 17, 0.82)'
    ctx.fill()
    ctx.lineWidth = 2 * S
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.45)'
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.fillStyle = '#A7F3D0'
    ctx.fillText(codeLabel, codeX + codeW / 2, codeY + codeH / 2 + 1 * S)
  }

  // Price floating tag at top-right of photo
  const activePriceText = plan.isCampaign ? activeSlide?.priceText || plan.priceText : plan.priceText
  ctx.font = `700 ${Math.round(30 * S)}px "IBM Plex Mono", monospace`
  const priceTagW = Math.max(250 * S, ctx.measureText(activePriceText).width + 76 * S)
  const priceTagH = 68 * S
  const priceTagX = stageX + stageW - priceTagW - 28 * S
  const priceTagY = stageY + 28 * S
  roundRectPath(ctx, priceTagX, priceTagY, priceTagW, priceTagH, 34 * S)
  ctx.fillStyle = style.pillBg
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = style.pillText
  ctx.fillText(activePriceText, priceTagX + priceTagW / 2, priceTagY + priceTagH / 2 + 1 * S)

  ctx.restore() // end clip

  // Outer editorial border
  roundRectPath(ctx, stageX, stageY, stageW, stageH, 44 * S)
  ctx.lineWidth = 3 * S
  ctx.strokeStyle = style.cardBorder
  ctx.stroke()
  ctx.restore()

  // 4. Color Swatches Palette Strip + Progress Bar
  const paletteY = stageY + stageH + 42 * S
  const dotSpacing = 44 * S
  const totalDotsW = (slides.length - 1) * dotSpacing
  const dotsStartX = width / 2 - totalDotsW / 2

  for (let i = 0; i < slides.length; i += 1) {
    const cx = dotsStartX + i * dotSpacing
    const isCurrent = i === activeSlideIndex
    ctx.save()
    if (isCurrent) {
      ctx.beginPath()
      ctx.arc(cx, paletteY, 19 * S, 0, Math.PI * 2)
      ctx.strokeStyle = style.accent
      ctx.lineWidth = 3.5 * S
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(cx, paletteY, (isCurrent ? 13 : 10) * S, 0, Math.PI * 2)
    ctx.fillStyle = slides[i].colorHex || '#D6C3A5'
    ctx.fill()
    ctx.lineWidth = 2 * S
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.stroke()
    ctx.restore()
  }

  // 5. Product Title, Hook & Sizes Card at Bottom
  const infoY = paletteY + 46 * S
  const infoH = 420 * S
  const infoX = 84 * S
  const infoW = width - infoX * 2

  ctx.save()
  roundRectPath(ctx, infoX, infoY, infoW, infoH, 36 * S)
  ctx.fillStyle = style.cardBg
  ctx.fill()
  ctx.lineWidth = 2 * S
  ctx.strokeStyle = style.cardBorder
  ctx.stroke()

  // Product Name
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = style.textPrimary
  ctx.font = `700 ${Math.round(48 * S)}px "Outfit", system-ui, sans-serif`
  const activeProductName = plan.isCampaign ? activeSlide?.productName || plan.productName : plan.productName
  const nameLines = wrapTextLines(ctx, activeProductName, infoW - 72 * S, 2)
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, infoY + (42 + idx * 54) * S)
  })

  // Marketing Hook
  const hookY = infoY + (nameLines.length > 1 ? 162 : 114) * S
  ctx.fillStyle = style.accent
  ctx.font = `600 ${Math.round(30 * S)}px "Manrope", system-ui, sans-serif`
  const hookLines = wrapTextLines(ctx, `« ${plan.hookText} »`, infoW - 84 * S, 2)
  hookLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, hookY + idx * 38 * S)
  })

  // Sizes + Price row
  const metaY = infoY + 276 * S
  ctx.fillStyle = style.textSecondary
  ctx.font = `600 ${Math.round(25 * S)}px "Manrope", system-ui, sans-serif`
  const activeSizesText = plan.isCampaign ? activeSlide?.sizesText : plan.sizesText
  const metaText = activeSizesText
    ? `Tailles : ${activeSizesText}`
    : plan.isCampaign
      ? activeSlide?.category || 'Collection'
      : 'Collection boutique'
  ctx.fillText(metaText, width / 2, metaY)

  // Bottom CTA pill inside info card
  const ctaW = 540 * S
  const ctaH = 64 * S
  const ctaX = (width - ctaW) / 2
  const ctaY = infoY + infoH - 86 * S
  roundRectPath(ctx, ctaX, ctaY, ctaW, ctaH, 32 * S)
  ctx.fillStyle = style.pillBg
  ctx.fill()

  ctx.textBaseline = 'middle'
  ctx.fillStyle = style.pillText
  ctx.font = `700 ${Math.round(26 * S)}px "Manrope", system-ui, sans-serif`
  const ctaText = plan.isCampaign
    ? 'Écrivez-nous sur WhatsApp'
    : plan.businessPhone
    ? `Commander sur WhatsApp · ${plan.businessPhone}`
    : `Commander maintenant · ${plan.priceText}`
  ctx.fillText(ctaText, width / 2, ctaY + ctaH / 2)
  ctx.restore()

  // 6. Cinematic Outro Overlay Card (when t >= slidesEnd)
  if (isOutro) {
    const outroProgress = easeOutCubic((t - slidesEnd) / 0.5)
    ctx.save()
    ctx.globalAlpha = outroProgress

    const modalW = 880 * S
    const modalH = 680 * S
    const modalX = (width - modalW) / 2
    const modalY = (height - modalH) / 2 - 40 * S
    const scalePop = 0.9 + outroProgress * 0.1

    ctx.translate(width / 2, modalY + modalH / 2)
    ctx.scale(scalePop, scalePop)
    ctx.translate(-width / 2, -(modalY + modalH / 2))

    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)'
    ctx.shadowBlur = 64 * S
    roundRectPath(ctx, modalX, modalY, modalW, modalH, 48 * S)
    ctx.fillStyle = style.cardBg
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.lineWidth = 3 * S
    ctx.strokeStyle = style.gold
    ctx.stroke()

    drawBrandLogoBadge(ctx, width / 2, modalY + 112 * S, 52 * S, plan, loadedImages, t, true)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = style.textPrimary
    ctx.font = `700 ${Math.round(44 * S)}px "Outfit", system-ui, sans-serif`
    ctx.fillText(plan.boutiqueName.toUpperCase(), width / 2, modalY + 206 * S)

    ctx.fillStyle = style.accent
    ctx.font = `600 ${Math.round(24 * S)}px "IBM Plex Mono", monospace`
    ctx.fillText(plan.boutiqueSubtitle.toUpperCase(), width / 2, modalY + 252 * S)

    // Big Price Highlight
    ctx.fillStyle = style.textPrimary
    ctx.font = `700 ${Math.round((plan.isCampaign ? 48 : 74) * S)}px "IBM Plex Mono", monospace`
    ctx.fillText(plan.priceText, width / 2, modalY + 356 * S)

    ctx.fillStyle = style.textSecondary
    ctx.font = `600 ${Math.round(28 * S)}px "Manrope", system-ui, sans-serif`
    const outroProductText = plan.isCampaign
      ? `${plan.campaignCount} articles sélectionnés`
      : `${plan.productName} · ${plan.sizesText}`
    const outroProductLines = wrapTextLines(ctx, outroProductText, modalW - 80 * S, 1)
    ctx.fillText(outroProductLines[0] || plan.productName, width / 2, modalY + 436 * S)

    // WhatsApp CTA Pill
    const oCtaW = 640 * S
    const oCtaH = 92 * S
    const oCtaX = (width - oCtaW) / 2
    const oCtaY = modalY + 518 * S
    roundRectPath(ctx, oCtaX, oCtaY, oCtaW, oCtaH, 46 * S)
    ctx.fillStyle = style.pillBg
    ctx.fill()
    ctx.fillStyle = style.pillText
    ctx.font = `700 ${Math.round(30 * S)}px "Manrope", system-ui, sans-serif`
    const outroCtaText = plan.trackingCode
      ? plan.businessPhone
        ? `WhatsApp ${plan.businessPhone} · ${plan.trackingCode}`
        : `Écrivez "${plan.trackingCode}" sur WhatsApp`
      : plan.businessPhone
        ? `WhatsApp : ${plan.businessPhone}`
        : 'Écrivez-nous sur WhatsApp'
    ctx.fillText(outroCtaText, width / 2, oCtaY + oCtaH / 2)
    ctx.restore()
  }

  // 7. Sleek Bottom Progress Line
  const overallProgress = clamp01(t / Math.max(0.1, totalDuration))
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(0, height - 8 * S, width, 8 * S)
  ctx.fillStyle = style.accent
  ctx.fillRect(0, height - 8 * S, width * overallProgress, 8 * S)
  ctx.restore()
}
