import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateLaunchReadiness } from './launch-checklist.js'

test('evaluateLaunchReadiness detects missing business phone, demo data, and agent phones', () => {
  const result = evaluateLaunchReadiness({
    settings: {
      initialized: true,
      boutique_name: 'MARYLINE',
      business_phone: '',
      demoMode: true,
    },
    workers: [
      { id: 'maryline', firstName: 'Maryline', phone: '+226 70 00 00 00', active: true },
      { id: 'fatou', firstName: 'Fatou', phone: '', active: true },
    ],
    counts: {
      productsCount: 7,
      demoLeadsCount: 16,
    },
    whatsappSetup: { ready: false },
  })

  assert.equal(result.readyForLaunch, false)
  assert.equal(result.isDemoWorkspace, true)
  assert.equal(result.agentsWithPhoneCount, 1)
  assert.equal(result.missingPhoneAgentsCount, 1)
  assert.equal(result.completedCount, 2) // catalog_ready + whatsapp_routing (direct free active)
  assert.equal(result.steps.find((s) => s.id === 'owner_space').partial, true)
  assert.equal(result.steps.find((s) => s.id === 'clean_data').done, false)
  assert.equal(result.steps.find((s) => s.id === 'team_whatsapp').partial, true)
})

test('evaluateLaunchReadiness reaches 100% when zero-code boutique steps are satisfied', () => {
  const result = evaluateLaunchReadiness({
    settings: {
      initialized: true,
      boutique_name: 'Maison Awa',
      business_phone: '+225 07 11 22 33 44',
      demoMode: false,
    },
    workers: [
      { id: 'awa', firstName: 'Awa', phone: '+225 07 11 22 33 44', active: true },
      { id: 'fatou', firstName: 'Fatou', phone: '+225 05 99 88 77 66', active: true },
    ],
    counts: {
      productsCount: 12,
      demoLeadsCount: 0,
    },
    whatsappSetup: { ready: false },
  })

  assert.equal(result.readyForLaunch, true)
  assert.equal(result.completedCount, 5)
  assert.equal(result.percent, 100)
  assert.match(result.modeLabel, /Relances directes gratuites/)
})
