import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MARYLINE_BRAND_LOGO_URL,
  buildSocialCampaignCaption,
  buildVideoCampaignPlan,
  buildVideoMarketingPlan,
  generateFallbackFashionCampaignHooks,
  pickSupportedVideoMimeType,
  renderVideoFrame,
} from './video-studio.js'
import { formatCfa } from './crm-metrics.js'

const products = [
  {
    id: 1,
    name: 'Chemise en lin',
    category: 'Chemises',
    price: 25000,
    variants: 'S, M, L',
    photos: [{ url: '/chemise.jpg', colorName: 'Écru', colorHex: '#EFECE6' }],
  },
  {
    id: 2,
    name: 'Mocassins cuir',
    category: 'Chaussures',
    price: 40000,
    variants: '39, 40, 41',
    photos: [{ url: '/mocassins.jpg', colorName: 'Camel', colorHex: '#C19A6B' }],
  },
]

test('builds a short campaign plan with one main image and the catalog price per product', () => {
  const plan = buildVideoCampaignPlan(products, {
    boutiqueName: 'MARYLINE',
    boutiqueSubtitle: 'FP ONLINE STORE',
  })

  assert.equal(plan.isCampaign, true)
  assert.equal(plan.campaignCount, 2)
  assert.equal(plan.slides.length, 2)
  assert.deepEqual(plan.slides.map((slide) => slide.productName), ['Chemise en lin', 'Mocassins cuir'])
  assert.deepEqual(plan.slides.map((slide) => slide.url), ['/chemise.jpg', '/mocassins.jpg'])
  assert.deepEqual(plan.slides.map((slide) => slide.priceText), [formatCfa(25000), formatCfa(40000)])
  assert.equal(plan.priceText, `À partir de ${formatCfa(25000)}`)
  assert.equal(plan.brandLogoUrl, MARYLINE_BRAND_LOGO_URL)
  assert.ok(plan.totalDuration <= 10)
})

test('builds a campaign caption listing each product at its catalog price', () => {
  const caption = buildSocialCampaignCaption(products, {
    boutiqueName: 'MARYLINE',
    boutiqueSubtitle: 'FP ONLINE STORE',
    businessPhone: '+22670000000',
  }, 'Nos nouveautés')

  assert.ok(caption.includes(`Chemise en lin — ${formatCfa(25000)}`))
  assert.ok(caption.includes(`Mocassins cuir — ${formatCfa(40000)}`))
  assert.match(caption, /Nos nouveautés/)
  assert.match(caption, /\+22670000000/)
})

test('provides general fallback hooks for a multi-product campaign', () => {
  const hooks = generateFallbackFashionCampaignHooks(products)

  assert.equal(hooks.length, 3)
  assert.ok(hooks.every((hook) => hook.length > 0 && hook.length <= 52))
})

test('prefers audio-capable formats when the campaign includes music', () => {
  const supported = new Set(['video/webm;codecs=vp9,opus'])
  const recorder = { isTypeSupported: (mimeType) => supported.has(mimeType) }

  assert.deepEqual(pickSupportedVideoMimeType(recorder, true), {
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: 'webm',
  })
})

test('renders official MARYLINE green-on-white logo image in header and outro without starburst rays', () => {
  const plan = buildVideoMarketingPlan(products[0], {
    boutiqueName: 'MARYLINE',
    boutiqueSubtitle: 'FP ONLINE STORE',
  })
  assert.equal(plan.brandLogoUrl, MARYLINE_BRAND_LOGO_URL)

  const drawnImages = []
  const strokeColors = []
  let currentStroke = ''
  const fakeCtx = {
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    clip: () => {},
    fill: () => {},
    fillRect: () => {},
    fillText: () => {},
    setLineDash: () => {},
    measureText: (str) => ({ width: String(str).length * 14 }),
    drawImage: (img) => drawnImages.push(img),
    stroke: () => strokeColors.push(currentStroke),
    set strokeStyle(val) {
      currentStroke = val
    },
    get strokeStyle() {
      return currentStroke
    },
  }

  const mockLogoImg = { naturalWidth: 256, naturalHeight: 256, tagName: 'LOGO' }
  const mockProductImg = { naturalWidth: 800, naturalHeight: 1000, tagName: 'PRODUCT' }
  const outroTime = plan.introDuration + plan.slides.length * plan.perSlideDuration + 0.6

  renderVideoFrame(fakeCtx, 1080, 1920, plan, outroTime, {
    [MARYLINE_BRAND_LOGO_URL]: mockLogoImg,
    '/chemise.jpg': mockProductImg,
  })

  const logoDraws = drawnImages.filter((img) => img === mockLogoImg)
  assert.equal(logoDraws.length, 2) // 1 in top brand pill + 1 in outro overlay card
  assert.equal(strokeColors.includes('#EC4899'), false)
  assert.equal(strokeColors.includes('#6366F1'), false)
  assert.equal(strokeColors.includes('#F97316'), false)
})

test('renders client testimonial overlay and tracking code on organic video frames', () => {
  const plan = buildVideoMarketingPlan(products[0], {
    boutiqueName: 'MARYLINE',
    trackingCode: 'TK-CHM01',
    testimonial: {
      customerName: 'Aminata Diallo',
      city: 'Ouagadougou',
      rating: 5,
      quote: 'Coupe fraîche et élégante pour Ouaga',
    },
  })

  assert.equal(plan.trackingCode, 'TK-CHM01')
  assert.equal(plan.testimonial.customerName, 'Aminata Diallo')

  const texts = []
  const fakeCtx = {
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    clip: () => {},
    fill: () => {},
    fillRect: () => {},
    fillText: (str) => texts.push(String(str)),
    setLineDash: () => {},
    measureText: (str) => ({ width: String(str).length * 14 }),
    drawImage: () => {},
    stroke: () => {},
  }

  renderVideoFrame(fakeCtx, 1080, 1920, plan, 1.8, {})
  assert.ok(texts.some((t) => t.includes('CODE TK-CHM01')))
  assert.ok(texts.some((t) => t.includes('AVIS CLIENT VÉRIFIÉ')))
  assert.ok(texts.some((t) => t.includes('Aminata Diallo · Ouagadougou')))
})

