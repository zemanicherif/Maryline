import { buildWhatsappFollowUpUrl, formatCfa } from './crm-metrics.js'
import { extractSizesPart, normalizeProductPhotos } from './product-photos.js'

export const ORGANIC_PLATFORMS = [
  {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TikTok',
    prefix: 'TK',
    leadSource: 'tiktok_reels',
    defaultStyleId: 'drop',
    recommendedDuration: '12–16s',
    pacingNote: 'Accroche choc dès la 1re seconde, coupe dynamique, appel WhatsApp visible.',
    hashtags: ['#TikTokBurkina', '#OuagaMode', '#ModeHomme', '#MarylineBoutique', '#FPOnlineStore'],
  },
  {
    id: 'instagram_reels',
    label: 'Reels Instagram',
    shortLabel: 'Reels IG',
    prefix: 'IG',
    leadSource: 'instagram_reels',
    defaultStyleId: 'editorial',
    recommendedDuration: '14–18s',
    pacingNote: 'Esthétique atelier soignée, détails matière & preuve client vérifiée.',
    hashtags: ['#ReelsMode', '#AtelierOuaga', '#StyleAfricain', '#Maryline', '#OOTDHomme'],
  },
  {
    id: 'facebook_reels',
    label: 'Reels Facebook',
    shortLabel: 'Reels FB',
    prefix: 'FB',
    leadSource: 'facebook_reels',
    defaultStyleId: 'obsidian',
    recommendedDuration: '15–20s',
    pacingNote: 'Texte très lisible même sans le son, prix en CFA et livraison Ouaga/DHL mis en avant.',
    hashtags: ['#Ouagadougou', '#BurkinaFaso', '#ModeMasculine', '#LivraisonRapide', '#Maryline'],
  },
]

export const ORGANIC_ANGLES = [
  {
    id: 'testimonial_proof',
    label: 'Preuve & Témoignage Client',
    shortLabel: 'Témoignage',
    description: 'Met l’avis d’un vrai client au centre pour rassurer et déclencher la commande sans pub.',
  },
  {
    id: 'objection_killer',
    label: 'Réponse Objection & Confiance',
    shortLabel: 'Anti-freins',
    description: 'Lève les doutes (tissu respirant, taille, paiement Wave/Orange Money ou à la livraison).',
  },
  {
    id: 'social_scarcity',
    label: 'Dernières Pièces en Stock',
    shortLabel: 'Stock limité',
    description: 'S’appuie sur le stock réel restant au showroom pour créer une urgence authentique.',
  },
  {
    id: 'look_outfit',
    label: 'Détail Atelier & Coupe',
    shortLabel: 'Atelier',
    description: 'Valorise la finition, les coloris réels disponibles et les occasions de port.',
  },
]

export const ORGANIC_POST_STATUSES = [
  { id: 'brouillon', label: 'Brouillon' },
  { id: 'pret', label: 'Prêt à poster' },
  { id: 'publie', label: 'Publié' },
  { id: 'en_pause', label: 'En pause' },
]

export const DEFAULT_META_CPA_BENCHMARK_CFA = 12500

export function getOrganicPlatformMeta(platformId = 'tiktok') {
  return ORGANIC_PLATFORMS.find((p) => p.id === platformId) || ORGANIC_PLATFORMS[0]
}

export function getOrganicAngleMeta(angleId = 'testimonial_proof') {
  return ORGANIC_ANGLES.find((a) => a.id === angleId) || ORGANIC_ANGLES[0]
}

export function extractAvailableProductStock(product = {}) {
  if (product?.size_stocks && typeof product.size_stocks === 'object') {
    const sum = Object.values(product.size_stocks).reduce(
      (acc, count) => acc + Math.max(0, Number(count) || 0),
      0
    )
    const reserved = Math.max(0, Number(product?.reserved_stock) || 0)
    return Math.max(0, sum - reserved)
  }
  return Math.max(0, Number(product?.stock) || 0)
}

export function extractProductSizesSummary(product = {}) {
  if (product?.size_stocks && typeof product.size_stocks === 'object') {
    const available = Object.entries(product.size_stocks)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([size]) => size)
    if (available.length > 0) return available.join(', ')
  }
  return extractSizesPart(product?.variants || '') || 'Tailles atelier'
}

export function buildTrackingCode(platformId = 'tiktok', skuOrName = '', suffix = '') {
  const platform = getOrganicPlatformMeta(platformId)
  const rawToken = String(skuOrName || 'ML')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(-5) || 'PIECE'
  const cleanSuffix = String(suffix || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 3)
  return cleanSuffix ? `${platform.prefix}-${rawToken}-${cleanSuffix}` : `${platform.prefix}-${rawToken}`
}

export function normalizeTestimonial(raw = {}) {
  const ratingNum = Math.round(Number(raw?.rating ?? 5))
  const clampedRating = Math.min(5, Math.max(1, Number.isFinite(ratingNum) ? ratingNum : 5))
  return {
    id: raw?.id ?? null,
    customerName: String(raw?.customerName || raw?.customer_name || 'Client vérifié').trim(),
    city: String(raw?.city || 'Ouagadougou').trim(),
    productId: raw?.productId ?? raw?.product_id ?? null,
    productName: String(raw?.productName || raw?.product_name || 'Collection MARYLINE').trim(),
    rating: clampedRating,
    quote: String(raw?.quote || '').trim(),
    sourceChannel: String(raw?.sourceChannel || raw?.source_channel || 'whatsapp').trim(),
    verifiedPurchase: raw?.verifiedPurchase !== false && raw?.verified_purchase !== false,
    approvedForSocial: raw?.approvedForSocial !== false && raw?.approved_for_social !== false,
    createdBy: String(raw?.createdBy || raw?.created_by || 'MARYLINE').trim(),
    createdAt: raw?.createdAt || raw?.created_at || new Date().toISOString(),
  }
}

export function buildShortHook({ product = {}, platformId = 'tiktok', angleId = 'testimonial_proof', testimonial = null }) {
  const name = String(product?.name || 'Pièce signature').trim()
  const shortName = name.split(' ').slice(0, 3).join(' ')
  const stockAvail = extractAvailableProductStock(product)
  const priceText = formatCfa(product?.price || 0)

  if (angleId === 'testimonial_proof' && testimonial?.quote) {
    const author = testimonial.customerName.split(' ')[0] || 'Nos clients'
    if (platformId === 'facebook_reels') {
      return `Avis ${author} (${testimonial.city}) · ${priceText}`
    }
    return `« ${testimonial.quote.slice(0, 38).trim()}${testimonial.quote.length > 38 ? '…' : ''} »`
  }

  if (angleId === 'objection_killer') {
    if (platformId === 'tiktok') return `Zéro regret : essayage & livraison rapide`
    if (platformId === 'facebook_reels') return `Paiement Wave/OM · ${priceText}`
    return `Tissu respirant · Finition Ouaga 2000`
  }

  if (angleId === 'social_scarcity') {
    if (stockAvail > 0 && stockAvail <= 4) {
      return `Plus que ${stockAvail} pièce${stockAvail > 1 ? 's' : ''} dispo · ${shortName}`
    }
    return `Quantité atelier limitée · ${priceText}`
  }

  return platformId === 'tiktok'
    ? `Pourquoi tout Ouaga demande ce look`
    : `${shortName} · Coupe atelier ${priceText}`
}

export function buildOrganicScriptAndPack({
  product = {},
  platformId = 'tiktok',
  angleId = 'testimonial_proof',
  testimonial = null,
  brand = {},
  customHook = '',
  customSuffix = '',
} = {}) {
  const platform = getOrganicPlatformMeta(platformId)
  const angle = getOrganicAngleMeta(angleId)
  const boutiqueName = String(brand?.boutiqueName || 'MARYLINE').trim()
  const boutiqueSubtitle = String(brand?.boutiqueSubtitle || 'FP ONLINE STORE').trim()
  const businessPhone = String(brand?.businessPhone || '').trim()

  const productName = String(product?.name || 'Pièce signature').trim()
  const priceText = formatCfa(product?.price || 0)
  const stockAvail = extractAvailableProductStock(product)
  const sizesText = extractProductSizesSummary(product)
  const slides = normalizeProductPhotos(product?.photos, product?.variants)
  const colorsText = slides.map((s) => s.colorName).filter(Boolean).join(', ')

  const cleanTestimonial = testimonial?.quote ? normalizeTestimonial(testimonial) : null
  const trackingCode = buildTrackingCode(platform.id, product?.sku || productName, customSuffix)
  const hook =
    String(customHook || '').trim() ||
    buildShortHook({ product, platformId: platform.id, angleId: angle.id, testimonial: cleanTestimonial })

  const proofBeat = cleanTestimonial
    ? {
        time: '3–9s',
        label: 'Preuve client vérifiée',
        visual: `Gros plan sur ${productName} + incrustation avis de ${cleanTestimonial.customerName} (${cleanTestimonial.city}) : « ${cleanTestimonial.quote} »`,
        voiceover: `« Voici ce que ${cleanTestimonial.customerName.split(' ')[0]} à ${cleanTestimonial.city} nous a écrit après réception : "${cleanTestimonial.quote}". »`,
      }
    : angle.id === 'objection_killer'
      ? {
          time: '3–9s',
          label: 'Preuve qualité & paiement',
          visual: `Zoom sur la texture et les coutures + mention Wave / Orange Money / Livraison Ouaga 2000.`,
          voiceover: `« Coupe nette, matière respirante adaptée au climat, et tu peux commander avec paiement sécurisé ou à la livraison. »`,
        }
      : {
          time: '3–9s',
          label: 'Détail matière & coloris',
          visual: `Défilement des coloris (${colorsText || 'teintes atelier'}) en lumière naturelle au showroom.`,
          voiceover: `« Regarde le tombé et la finition sur ${colorsText || 'nos coloris phares'} — zéro retouche photo, c’est le rendu réel en boutique. »`,
        }

  const offerBeat = {
    time: '9–14s',
    label: 'Offre claire & disponibilité',
    visual: `Texte écran centré : ${priceText} · Tailles ${sizesText}${stockAvail > 0 && stockAvail <= 5 ? ` · ${stockAvail} en stock` : ''}.`,
    voiceover:
      stockAvail > 0 && stockAvail <= 4
        ? `« Tarif atelier : ${priceText}. Tailles ${sizesText}, il reste seulement ${stockAvail} pièce${stockAvail > 1 ? 's' : ''} disponibles aujourd’hui. »`
        : `« Disponible dès maintenant à ${priceText} en tailles ${sizesText}, livraison rapide Ouaga, Abidjan et DHL. »`,
  }

  const ctaBeat = {
    time: '14–18s',
    label: 'Conversion WhatsApp traçable',
    visual: `Carte finale ${boutiqueName} · Code message : ${trackingCode}`,
    voiceover: `« Écris-nous "${trackingCode}" sur WhatsApp en bio pour réserver ta taille avant rupture. »`,
  }

  const scriptBeats = [
    {
      time: '0–3s',
      label: 'Accroche arrêt de scroll',
      visual: `Plan d’ouverture rapide sur ${productName} + titre plein écran : "${hook}"`,
      voiceover:
        platform.id === 'tiktok'
          ? `« Attends avant d’acheter ailleurs : regarde cette pièce ${boutiqueName}. »`
          : `« ${hook}. »`,
    },
    proofBeat,
    offerBeat,
    ctaBeat,
  ]

  const whatsappMessage = [
    `Bonjour ${boutiqueName}, je viens de voir votre vidéo ${platform.label} (${trackingCode}).`,
    `Je souhaite commander : ${productName} (${priceText}).`,
    sizesText ? `Pouvez-vous confirmer les tailles disponibles (${sizesText}) ?` : null,
  ]
    .filter(Boolean)
    .join(' ')

  const whatsappUrl =
    buildWhatsappFollowUpUrl({ telephone: businessPhone }, whatsappMessage) ||
    `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`

  const captionLines = [
    `${hook} — ${productName}`,
    cleanTestimonial
      ? `💬 Retour client (${cleanTestimonial.customerName}, ${cleanTestimonial.city}) : « ${cleanTestimonial.quote} »`
      : null,
    `💎 Prix boutique : ${priceText}${sizesText ? ` · Tailles : ${sizesText}` : ''}`,
    colorsText ? `🎨 Coloris : ${colorsText}` : null,
    stockAvail > 0 && stockAvail <= 4 ? `⚡ Stock actuel : ${stockAvail} pièce${stockAvail > 1 ? 's' : ''}` : null,
    businessPhone
      ? `📲 Commandez directement sur WhatsApp (${businessPhone}) avec le code ${trackingCode}`
      : `📲 Envoyez "${trackingCode}" en message WhatsApp pour commander directement !`,
    '',
    platform.hashtags.join(' '),
  ].filter((line) => line !== null)

  return {
    platform,
    angle,
    trackingCode,
    hook,
    scriptBeats,
    caption: captionLines.join('\n'),
    hashtags: platform.hashtags,
    whatsappMessage,
    whatsappUrl,
    styleId: platform.defaultStyleId,
    testimonial: cleanTestimonial,
  }
}

export function computeOrganicImpactMetrics({
  leads = [],
  orders = [],
  posts = [],
  testimonials = [],
  benchmark = {},
} = {}) {
  const metaSpendCfa = Math.max(0, Number(benchmark?.metaSpendCfa) || 0)
  const configuredMetaCpa = Math.max(1000, Number(benchmark?.metaAvgCpaCfa) || DEFAULT_META_CPA_BENCHMARK_CFA)

  const leadSourceById = new Map()
  for (const lead of leads) {
    if (lead?.id != null) {
      leadSourceById.set(String(lead.id), lead.source || 'whatsapp')
    }
  }

  const organicSources = new Set(['tiktok_reels', 'instagram_reels', 'facebook_reels'])
  const channelDefs = [
    { key: 'tiktok_reels', label: 'Reels TikTok', type: 'organique' },
    { key: 'instagram_reels', label: 'Reels Instagram', type: 'organique' },
    { key: 'facebook_reels', label: 'Reels Facebook', type: 'organique' },
    { key: 'whatsapp', label: 'WhatsApp direct', type: 'direct' },
    { key: 'facebook_ads', label: 'Publicité Facebook (Meta Ads)', type: 'payant' },
  ]

  const channelMap = Object.fromEntries(
    channelDefs.map((ch) => [
      ch.key,
      {
        ...ch,
        leadsCount: 0,
        wonCount: 0,
        revenueCfa: 0,
        spendCfa: ch.key === 'facebook_ads' ? metaSpendCfa : 0,
      },
    ])
  )

  for (const lead of leads) {
    const src = String(lead?.source || 'whatsapp')
    if (!channelMap[src]) continue
    channelMap[src].leadsCount += 1
    if (lead?.statut === 'gagne') {
      channelMap[src].wonCount += 1
      channelMap[src].revenueCfa += Math.max(0, Number(lead?.montant_potentiel) || 0)
    }
  }

  // Include explicit orders created directly or attributed via post metrics
  const countedOrderLeadIds = new Set(
    leads.filter((l) => l?.statut === 'gagne').map((l) => String(l.id))
  )

  for (const order of orders) {
    if (order?.status === 'annulee') continue
    const linkedLeadId = order?.lead_id != null ? String(order.lead_id) : ''
    if (linkedLeadId && countedOrderLeadIds.has(linkedLeadId)) continue
    const inferredSource =
      String(order?.source || (linkedLeadId ? leadSourceById.get(linkedLeadId) : '') || '').trim()
    if (inferredSource && channelMap[inferredSource]) {
      channelMap[inferredSource].wonCount += 1
      channelMap[inferredSource].revenueCfa += Math.max(0, Number(order?.total) || 0)
    }
  }

  // Add attributed orders tracked on organic posts if not already represented by leads
  for (const post of posts) {
    const postPlatform = getOrganicPlatformMeta(post?.platform)
    const target = channelMap[postPlatform.leadSource]
    if (!target) continue
    const extraRevenue = Math.max(0, Number(post?.revenueCfa) || 0)
    const extraOrders = Math.max(0, Number(post?.ordersCount) || 0)
    if (extraOrders > 0 && target.wonCount === 0) {
      target.wonCount += extraOrders
    }
    if (extraRevenue > 0 && target.revenueCfa === 0) {
      target.revenueCfa += extraRevenue
    }
  }

  const paid = channelMap.facebook_ads
  const effectivePaidCpaCfa =
    metaSpendCfa > 0 && paid.wonCount > 0
      ? Math.round(metaSpendCfa / paid.wonCount)
      : configuredMetaCpa

  let organicLeadsCount = 0
  let organicWonCount = 0
  let organicRevenueCfa = 0

  const channelBreakdown = channelDefs.map((ch) => {
    const item = channelMap[ch.key]
    if (organicSources.has(ch.key)) {
      organicLeadsCount += item.leadsCount
      organicWonCount += item.wonCount
      organicRevenueCfa += item.revenueCfa
    }
    const denom = Math.max(item.leadsCount, item.wonCount)
    const conversionRate = denom > 0 ? Math.min(100, Math.round((item.wonCount / denom) * 100)) : 0
    const cpaCfa = item.spendCfa > 0
      ? Math.round(item.spendCfa / Math.max(1, item.wonCount || item.leadsCount))
      : 0

    let recommendation = 'À alimenter'
    if (ch.type === 'payant') {
      const roas = item.spendCfa > 0 ? item.revenueCfa / item.spendCfa : 0
      recommendation = item.spendCfa === 0
        ? 'Budget non saisi'
        : roas >= 3
          ? 'Rentable · surveiller'
          : 'Coûteux · remplacer par l’organique'
    } else if (item.wonCount >= 2 || conversionRate >= 25) {
      recommendation = 'À doubler'
    } else if (item.leadsCount > 0) {
      recommendation = 'En progression'
    }

    return {
      ...item,
      conversionRate,
      cpaCfa,
      recommendation,
    }
  })

  const organicDenom = Math.max(organicLeadsCount, organicWonCount)
  const organicConversionRate =
    organicDenom > 0 ? Math.min(100, Math.round((organicWonCount / organicDenom) * 100)) : 0
  const paidDenom = Math.max(paid.leadsCount, paid.wonCount)
  const paidConversionRate =
    paidDenom > 0 ? Math.min(100, Math.round((paid.wonCount / paidDenom) * 100)) : 0

  // Ad savings: organic won customers (or minimum 1 per 3 organic leads if no won yet) * Meta CPA benchmark
  const acquisitionUnitsSaved = organicWonCount > 0 ? organicWonCount : Math.floor(organicLeadsCount / 2)
  const estimatedAdSavingsCfa = acquisitionUnitsSaved * effectivePaidCpaCfa

  const readyPostsCount = posts.filter((p) => p?.status === 'pret').length
  const publishedPostsCount = posts.filter((p) => p?.status === 'publie').length
  const verifiedTestimonialsCount = testimonials.filter((t) => t?.approvedForSocial !== false).length

  const organicChannelsOnly = channelBreakdown.filter((c) => c.type === 'organique')
  const topPlatform =
    [...organicChannelsOnly].sort((a, b) => (b.revenueCfa - a.revenueCfa) || (b.leadsCount - a.leadsCount))[0] ||
    organicChannelsOnly[0]

  return {
    organicLeadsCount,
    organicWonCount,
    organicRevenueCfa,
    organicConversionRate,
    paidLeadsCount: paid.leadsCount,
    paidWonCount: paid.wonCount,
    paidRevenueCfa: paid.revenueCfa,
    paidConversionRate,
    metaSpendCfa,
    effectivePaidCpaCfa,
    estimatedAdSavingsCfa,
    readyPostsCount,
    publishedPostsCount,
    verifiedTestimonialsCount,
    topPlatform,
    channelBreakdown,
  }
}

function normalizeMatchToken(str = '') {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export function buildWeeklyAdaptationBrief({
  posts = [],
  leads = [],
  orders = [],
  products = [],
  benchmark = {},
  nowMs = Date.now(),
  periodDays = 7,
} = {}) {
  const pausedChannels = new Set(
    Array.isArray(benchmark?.pausedChannels) ? benchmark.pausedChannels.map(String) : []
  )
  const cutoffMs = nowMs - Math.max(1, Number(periodDays) || 7) * 86400000

  const isWithinPeriod = (isoDate) => {
    if (!isoDate) return false
    const t = new Date(isoDate).getTime()
    return Number.isFinite(t) && t >= cutoffMs
  }

  const recentLeads = leads.filter((l) => isWithinPeriod(l?.dernier_contact || l?.date_creation))
  const recentOrders = orders.filter((o) => o?.status !== 'annulee' && isWithinPeriod(o?.created_at || o?.expected_date))
  const recentPosts = posts.filter((p) => isWithinPeriod(p?.updatedAt || p?.createdAt || p?.scheduledDate))

  const scopedLeads = recentLeads.length >= 2 ? recentLeads : leads
  const scopedOrders = recentOrders.length >= 1 ? recentOrders : orders.filter((o) => o?.status !== 'annulee')
  const scopedPosts = recentPosts.length >= 1 ? recentPosts : posts
  const periodLabel =
    recentLeads.length >= 2 || recentOrders.length >= 1
      ? `Semaine en cours (${periodDays} derniers jours)`
      : 'Activité récente consolidée'

  const impact = computeOrganicImpactMetrics({
    leads: scopedLeads,
    orders: scopedOrders,
    posts: scopedPosts,
    benchmark,
  })

  // 1. Rank Products (orders + won leads + organic post orders)
  const productMap = new Map()
  const ensureProductBucket = (prodId, prodName, fallbackPrice = 0) => {
    const key = prodId != null ? `id:${prodId}` : `name:${normalizeMatchToken(prodName)}`
    if (!productMap.has(key)) {
      const matchedCatalog = products.find(
        (p) => (prodId != null && String(p.id) === String(prodId)) || normalizeMatchToken(p.name) === normalizeMatchToken(prodName)
      )
      productMap.set(key, {
        productId: matchedCatalog?.id ?? prodId ?? null,
        productName: matchedCatalog?.name || prodName || 'Pièce atelier',
        price: matchedCatalog?.price ?? fallbackPrice,
        leadsCount: 0,
        ordersCount: 0,
        revenueCfa: 0,
        organicViews: 0,
        organicDms: 0,
      })
    }
    return productMap.get(key)
  }

  for (const lead of scopedLeads) {
    if (!lead?.produit) continue
    const bucket = ensureProductBucket(null, lead.produit, lead.montant_potentiel)
    bucket.leadsCount += 1
    if (lead.statut === 'gagne') {
      bucket.ordersCount += 1
      bucket.revenueCfa += Math.max(0, Number(lead.montant_potentiel) || 0)
    }
  }

  const countedWonLeadIds = new Set(scopedLeads.filter((l) => l?.statut === 'gagne').map((l) => String(l.id)))
  for (const order of scopedOrders) {
    if (order?.lead_id != null && countedWonLeadIds.has(String(order.lead_id))) continue
    const items = Array.isArray(order?.items) ? order.items : []
    for (const item of items) {
      if (!item?.name && !item?.product_id) continue
      const bucket = ensureProductBucket(item.product_id, item.name, item.unit_price)
      bucket.ordersCount += Math.max(1, Number(item.qty) || 1)
      bucket.revenueCfa += Math.max(0, Number(item.subtotal) || Number(item.unit_price) || 0)
    }
  }

  for (const post of scopedPosts) {
    if (!post?.productName && !post?.productId) continue
    const bucket = ensureProductBucket(post.productId, post.productName, post.productPrice)
    bucket.organicViews += Math.max(0, Number(post.viewsCount) || 0)
    bucket.organicDms += Math.max(0, Number(post.dmCount) || 0)
    if (Number(post.ordersCount) > 0 && bucket.ordersCount === 0) {
      bucket.ordersCount += Number(post.ordersCount)
      bucket.revenueCfa += Math.max(0, Number(post.revenueCfa) || Number(post.ordersCount) * (Number(post.productPrice) || 0))
    }
  }

  const rankedProducts = [...productMap.values()].sort(
    (a, b) => b.ordersCount - a.ordersCount || b.revenueCfa - a.revenueCfa || b.organicDms - a.organicDms
  )
  const topProduct = rankedProducts[0] || null
  const weakProduct = rankedProducts.find(
    (p) => p.ordersCount === 0 && (p.leadsCount >= 2 || p.organicViews >= 800)
  ) || null

  // 2. Rank Hook Styles / Angles across organic posts
  const angleStatsMap = new Map()
  for (const ang of ORGANIC_ANGLES) {
    angleStatsMap.set(ang.id, {
      angle: ang,
      postsCount: 0,
      viewsCount: 0,
      dmCount: 0,
      ordersCount: 0,
      revenueCfa: 0,
      bestPost: null,
    })
  }
  for (const post of posts) {
    if (post?.status === 'en_pause') continue
    const bucket = angleStatsMap.get(post?.angle) || angleStatsMap.get('testimonial_proof')
    bucket.postsCount += 1
    bucket.viewsCount += Math.max(0, Number(post.viewsCount) || 0)
    bucket.dmCount += Math.max(0, Number(post.dmCount) || 0)
    bucket.ordersCount += Math.max(0, Number(post.ordersCount) || 0)
    bucket.revenueCfa += Math.max(0, Number(post.revenueCfa) || 0)
    if (
      !bucket.bestPost ||
      (Number(post.ordersCount) || 0) > (Number(bucket.bestPost.ordersCount) || 0) ||
      (Number(post.dmCount) || 0) > (Number(bucket.bestPost.dmCount) || 0)
    ) {
      bucket.bestPost = post
    }
  }
  const rankedAngles = [...angleStatsMap.values()]
    .filter((item) => item.postsCount > 0)
    .sort((a, b) => b.ordersCount - a.ordersCount || b.dmCount - a.dmCount || b.viewsCount - a.viewsCount)

  const topAngleStat = rankedAngles[0] || null

  // 3. Rank Platforms (organique vs payant)
  const organicChannels = impact.channelBreakdown
    .filter((c) => c.type === 'organique')
    .sort((a, b) => b.wonCount - a.wonCount || b.revenueCfa - a.revenueCfa || b.leadsCount - a.leadsCount)
  const topOrganicChannel = organicChannels[0] || null
  const topPlatformId =
    ORGANIC_PLATFORMS.find((p) => p.leadSource === topOrganicChannel?.key)?.id || 'tiktok'

  // Build "Ce qui cartonne -> À cloner / refaire"
  const winners = []

  if (topProduct) {
    const matchedPostForProd = posts.find((p) => String(p.productId) === String(topProduct.productId))
    winners.push({
      id: 'win-product',
      kind: 'product',
      kindLabel: 'Produit star',
      title: topProduct.productName,
      metricSummary: `${topProduct.ordersCount} cmd · ${formatCfa(topProduct.revenueCfa)}`,
      reason:
        topProduct.organicDms > 0
          ? `Génère le plus de ventes et ${topProduct.organicDms} DM WhatsApp : faites 2 nouvelles vidéos courtes dessus cette semaine.`
          : `Meilleur chiffre d’affaires de la période : utilisez-le comme produit d’appel en vidéo courte.`,
      actionLabel: 'Cloner ce produit en vidéo',
      clonePreset: {
        productId: topProduct.productId,
        platformId: matchedPostForProd?.platform || topPlatformId,
        angleId: matchedPostForProd?.angle || topAngleStat?.angle?.id || 'testimonial_proof',
        hook: matchedPostForProd?.hook || '',
      },
    })
  }

  if (topAngleStat) {
    winners.push({
      id: 'win-angle',
      kind: 'angle',
      kindLabel: 'Style d’accroche gagnant',
      title: topAngleStat.angle.label,
      metricSummary: `${topAngleStat.ordersCount} ventes · ${topAngleStat.dmCount} DM (${topAngleStat.viewsCount.toLocaleString('fr-FR')} vues)`,
      reason: topAngleStat.bestPost?.hook
        ? `L’accroche « ${topAngleStat.bestPost.hook} » attire des messages qualifiés sans budget pub.`
        : `Ce format convertit mieux que les autres scripts de votre bibliothèque.`,
      actionLabel: 'Refaire avec cette accroche',
      clonePreset: {
        productId: topAngleStat.bestPost?.productId || topProduct?.productId || products[0]?.id || null,
        platformId: topAngleStat.bestPost?.platform || topPlatformId,
        angleId: topAngleStat.angle.id,
        hook: topAngleStat.bestPost?.hook || '',
      },
    })
  }

  if (topOrganicChannel) {
    winners.push({
      id: 'win-platform',
      kind: 'platform',
      kindLabel: 'Plateforme la plus rentable',
      title: topOrganicChannel.label,
      metricSummary: `${topOrganicChannel.wonCount} ventes · ${topOrganicChannel.conversionRate}% conv. · 0 CFA pub`,
      reason: `Coût d’acquisition nul contre ${formatCfa(impact.effectivePaidCpaCfa)} par vente sur Meta Ads : concentrez 70 % des tournages ici.`,
      actionLabel: `Créer un post ${getOrganicPlatformMeta(topPlatformId).shortLabel}`,
      clonePreset: {
        productId: topProduct?.productId || products[0]?.id || null,
        platformId: topPlatformId,
        angleId: topAngleStat?.angle?.id || 'testimonial_proof',
        hook: '',
      },
    })
  }

  // Build "Ce qui bloque -> À mettre en pause"
  const blockers = []
  const paidChannel = impact.channelBreakdown.find((c) => c.key === 'facebook_ads')
  if (
    paidChannel &&
    (paidChannel.spendCfa > 0 || paidChannel.leadsCount > 0) &&
    (paidChannel.conversionRate <= impact.organicConversionRate || paidChannel.wonCount <= 1 || paidChannel.cpaCfa >= 10000)
  ) {
    const isPaidPaused = pausedChannels.has('facebook_ads')
    blockers.push({
      id: 'block-meta-ads',
      kind: 'paid_ads',
      kindLabel: 'Pub coûteuse',
      title: 'Publicité Facebook (Meta Ads)',
      metricSummary: `${formatCfa(paidChannel.spendCfa)} dépensés · ${paidChannel.wonCount} vente(s) · CPA ${formatCfa(paidChannel.cpaCfa || impact.effectivePaidCpaCfa)}`,
      reason:
        paidChannel.wonCount === 0
          ? `Consomme ${formatCfa(paidChannel.spendCfa)} sans aucune commande finalisée. Basculez ce budget vers les Reels organiques.`
          : `Chaque vente Meta coûte ${formatCfa(paidChannel.cpaCfa || impact.effectivePaidCpaCfa)}, alors que l’organique convertit à ${impact.organicConversionRate}% sans budget.`,
      actionLabel: isPaidPaused ? 'Pub Meta en pause' : 'Mettre les pubs en pause',
      isPaused: isPaidPaused,
      pauseTarget: { type: 'channel', channelKey: 'facebook_ads' },
    })
  }

  const weakPosts = posts
    .filter((p) => {
      if (!p || p.status === 'brouillon' || p.status === 'pret') return false
      const views = Number(p.viewsCount) || 0
      const dms = Number(p.dmCount) || 0
      const ord = Number(p.ordersCount) || 0
      return (views >= 900 && ord === 0 && dms <= 2) || p.status === 'en_pause'
    })
    .sort((a, b) => (Number(b.viewsCount) || 0) - (Number(a.viewsCount) || 0))

  for (const wp of weakPosts.slice(0, 2)) {
    const plat = getOrganicPlatformMeta(wp.platform)
    const ang = getOrganicAngleMeta(wp.angle)
    const isPaused = wp.status === 'en_pause'
    blockers.push({
      id: `block-post-${wp.id}`,
      kind: 'post',
      kindLabel: `Format sans conversion · ${plat.shortLabel}`,
      title: wp.title,
      metricSummary: `${(Number(wp.viewsCount) || 0).toLocaleString('fr-FR')} vues · ${Number(wp.dmCount) || 0} DM · 0 vente`,
      reason: `Beaucoup de vues sur l’angle « ${ang.shortLabel} » mais aucun passage sur WhatsApp : évitez de refaire cette accroche telle quelle.`,
      actionLabel: isPaused ? 'Format en pause' : 'Mettre ce format en pause',
      isPaused,
      pauseTarget: { type: 'post', postId: wp.id },
    })
  }

  if (weakProduct && blockers.length < 3) {
    blockers.push({
      id: `block-prod-${weakProduct.productId || weakProduct.productName}`,
      kind: 'product_stall',
      kindLabel: 'Produit à retravailler',
      title: weakProduct.productName,
      metricSummary: `${weakProduct.leadsCount} demandes · ${weakProduct.organicViews} vues · 0 vente`,
      reason: `Intérêt initial sans conclusion : testez un avis client réel ou une preuve de coupe avant de repousser cet article.`,
      actionLabel: 'Corriger avec un témoignage',
      isPaused: false,
      pauseTarget: null,
      fixPreset: {
        productId: weakProduct.productId,
        platformId: topPlatformId,
        angleId: 'testimonial_proof',
      },
    })
  }

  const summarySentence =
    winners.length > 0
      ? `À doubler : ${winners[0].title}${winners[2] ? ` sur ${winners[2].title}` : ''}. ${
          blockers.length > 0
            ? `À freiner : ${blockers[0].title} (${blockers[0].metricSummary}).`
            : 'Aucun format bloquant détecté cette semaine.'
        }`
      : 'Enregistrez et suivez vos premières vidéos pour obtenir le bilan hebdomadaire automatique.'

  return {
    periodLabel,
    periodDays,
    impact,
    winners,
    blockers,
    summarySentence,
    metricsSnapshot: {
      topProductName: topProduct?.productName || null,
      topAngleLabel: topAngleStat?.angle?.label || null,
      topPlatformLabel: topOrganicChannel?.label || null,
      metaSpendCfa: impact.metaSpendCfa,
      organicRevenueCfa: impact.organicRevenueCfa,
      estimatedAdSavingsCfa: impact.estimatedAdSavingsCfa,
    },
  }
}
