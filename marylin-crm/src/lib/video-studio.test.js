import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildSocialCampaignCaption,
  buildVideoCampaignPlan,
  generateFallbackFashionCampaignHooks,
  pickSupportedVideoMimeType,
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
