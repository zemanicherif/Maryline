import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildTrackingCode,
  buildOrganicScriptAndPack,
  buildWeeklyAdaptationBrief,
  computeOrganicImpactMetrics,
  extractAvailableProductStock,
  normalizeTestimonial,
} from './organic-studio.js'

const SAMPLE_PRODUCT = {
  id: 1,
  sku: 'ML-CHM-01',
  name: 'Chemise en lin col Mao',
  category: 'Chemises',
  price: 38000,
  stock: 8,
  reserved_stock: 1,
  size_stocks: { S: 2, M: 3, L: 3, XL: 1 },
  variants: 'S, M, L, XL · Écru, Bleu glacier',
  photos: [
    { id: 'p1', url: '/assets/chemise-1.jpg', colorName: 'Écru', colorHex: '#F3EFE6' },
  ],
}

const SAMPLE_TESTIMONIAL = {
  id: 10,
  customerName: 'Aminata Diallo',
  city: 'Ouagadougou',
  productId: 1,
  productName: 'Chemise en lin col Mao',
  rating: 5,
  quote: 'Le lin est super frais même sous la chaleur de Ouaga, coupe impeccable !',
}

test('builds deterministic tracking codes and calculates available stock minus reserved', () => {
  assert.equal(buildTrackingCode('tiktok', 'ML-CHM-01'), 'TK-CHM01')
  assert.equal(buildTrackingCode('instagram_reels', 'ML-CHM-01'), 'IG-CHM01')
  assert.equal(buildTrackingCode('facebook_reels', 'ML-CHM-01', 'v2'), 'FB-CHM01-V2')
  assert.equal(extractAvailableProductStock(SAMPLE_PRODUCT), 8)
})

test('generates conversion-focused short content pack with client testimonial and trackable WhatsApp link', () => {
  const pack = buildOrganicScriptAndPack({
    product: SAMPLE_PRODUCT,
    platformId: 'tiktok',
    angleId: 'testimonial_proof',
    testimonial: SAMPLE_TESTIMONIAL,
    brand: {
      boutiqueName: 'MARYLINE',
      boutiqueSubtitle: 'FP ONLINE STORE',
      businessPhone: '+226 70 10 00 00',
    },
  })

  assert.equal(pack.platform.id, 'tiktok')
  assert.equal(pack.trackingCode, 'TK-CHM01')
  assert.equal(pack.scriptBeats.length, 4)
  assert.match(pack.scriptBeats[1].voiceover, /Aminata/)
  assert.match(pack.caption, /38\s?000 CFA/)
  assert.match(pack.caption, /TK-CHM01/)
  assert.match(pack.whatsappUrl, /^https:\/\/wa\.me\/22670100000\?text=/)
  assert.match(decodeURIComponent(pack.whatsappUrl), /TK-CHM01/)
})

test('normalizes testimonial rating bounds and computes Meta Ads savings vs organic channels', () => {
  const clean = normalizeTestimonial({ customerName: 'Khady Ndiaye', rating: 9, quote: 'Parfait' })
  assert.equal(clean.rating, 5)

  const metrics = computeOrganicImpactMetrics({
    leads: [
      { id: 1, source: 'tiktok_reels', statut: 'gagne', montant_potentiel: 74000 },
      { id: 2, source: 'instagram_reels', statut: 'gagne', montant_potentiel: 142000 },
      { id: 3, source: 'instagram_reels', statut: 'discussion', montant_potentiel: 38000 },
      { id: 4, source: 'facebook_ads', statut: 'gagne', montant_potentiel: 62000 },
      { id: 5, source: 'facebook_ads', statut: 'perdu', montant_potentiel: 34000 },
    ],
    posts: [
      { id: 1, platform: 'tiktok', status: 'publie' },
      { id: 2, platform: 'instagram_reels', status: 'pret' },
    ],
    testimonials: [SAMPLE_TESTIMONIAL],
    benchmark: { metaSpendCfa: 45000, metaAvgCpaCfa: 15000 },
  })

  assert.equal(metrics.organicLeadsCount, 3)
  assert.equal(metrics.organicWonCount, 2)
  assert.equal(metrics.organicRevenueCfa, 216000)
  assert.equal(metrics.effectivePaidCpaCfa, 45000)
  assert.equal(metrics.estimatedAdSavingsCfa, 90000)
  assert.equal(metrics.readyPostsCount, 1)
  assert.equal(metrics.publishedPostsCount, 1)
  assert.equal(metrics.topPlatform.key, 'instagram_reels')
})

test('buildWeeklyAdaptationBrief surfaces winners to clone and blockers to pause', () => {
  const nowMs = Date.UTC(2026, 11, 15, 12, 0, 0)
  const recentIso = new Date(nowMs - 2 * 86400000).toISOString()

  const brief = buildWeeklyAdaptationBrief({
    nowMs,
    products: [
      SAMPLE_PRODUCT,
      { id: 2, name: 'Veste Saharienne', price: 65000 },
    ],
    leads: [
      { id: 1, source: 'tiktok_reels', statut: 'gagne', produit: 'Chemise en lin col Mao', montant_potentiel: 38000, dernier_contact: recentIso },
      { id: 2, source: 'tiktok_reels', statut: 'gagne', produit: 'Chemise en lin col Mao', montant_potentiel: 38000, dernier_contact: recentIso },
      { id: 3, source: 'facebook_ads', statut: 'perdu', produit: 'Veste Saharienne', montant_potentiel: 65000, dernier_contact: recentIso },
    ],
    orders: [],
    posts: [
      {
        id: 10,
        title: 'TikTok Preuve Client',
        platform: 'tiktok',
        angle: 'testimonial_proof',
        productId: 1,
        productName: 'Chemise en lin col Mao',
        hook: 'Pourquoi tout Ouaga demande cette chemise',
        status: 'publie',
        viewsCount: 4200,
        dmCount: 18,
        ordersCount: 2,
        revenueCfa: 76000,
        createdAt: recentIso,
      },
      {
        id: 11,
        title: 'Reels FB Défilé Sans Accroche',
        platform: 'facebook_reels',
        angle: 'look_outfit',
        productId: 2,
        productName: 'Veste Saharienne',
        hook: 'Nouvelle veste disponible',
        status: 'publie',
        viewsCount: 2100,
        dmCount: 1,
        ordersCount: 0,
        revenueCfa: 0,
        createdAt: recentIso,
      },
    ],
    benchmark: {
      metaSpendCfa: 45000,
      metaAvgCpaCfa: 15000,
      pausedChannels: [],
    },
  })

  assert.equal(brief.winners.length, 3)
  assert.equal(brief.winners[0].title, 'Chemise en lin col Mao')
  assert.equal(brief.winners[1].clonePreset.angleId, 'testimonial_proof')
  assert.equal(brief.winners[2].title, 'Reels TikTok')

  assert.ok(brief.blockers.some((b) => b.kind === 'paid_ads' && b.pauseTarget?.channelKey === 'facebook_ads'))
  assert.ok(brief.blockers.some((b) => b.kind === 'post' && b.pauseTarget?.postId === 11))
})
