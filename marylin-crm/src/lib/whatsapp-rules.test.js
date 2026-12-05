import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getWhatsAppCustomerServiceWindow,
  getWhatsAppMonthStart,
  getWhatsAppQuotaState,
  isScheduledWhatsAppMessageInsideWindow,
  WHATSAPP_CUSTOMER_SERVICE_WINDOW_MS,
} from './whatsapp-rules.js'

test('opens the free-form response window only for 24 hours after an inbound message', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z')
  const open = getWhatsAppCustomerServiceWindow('2026-12-02T13:00:00.000Z', now)
  const closed = getWhatsAppCustomerServiceWindow('2026-12-02T11:59:59.000Z', now)

  assert.equal(open.open, true)
  assert.equal(open.closesAt, '2026-12-03T13:00:00.000Z')
  assert.equal(closed.open, false)
  assert.equal(getWhatsAppCustomerServiceWindow(null, now).open, false)
})

test('uses UTC month boundaries for the per-number monthly service-message counter', () => {
  assert.equal(getWhatsAppMonthStart(new Date('2026-12-31T23:59:59.000Z')), '2026-12-01')
  assert.equal(getWhatsAppMonthStart(new Date('2027-01-01T00:00:00.000Z')), '2027-01-01')
})

test('warns near the monthly free limit and blocks at 1,000 messages', () => {
  assert.equal(getWhatsAppQuotaState(799).warning, false)
  assert.equal(getWhatsAppQuotaState(800).warning, true)
  assert.equal(getWhatsAppQuotaState(999).blocked, false)
  assert.equal(getWhatsAppQuotaState(1000).blocked, true)
  assert.equal(getWhatsAppQuotaState(1001).remaining, 0)
})

test('schedules a free-form message only before the customer service window closes', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z')
  assert.equal(
    isScheduledWhatsAppMessageInsideWindow(
      '2026-12-03T12:30:00.000Z',
      new Date(now - 23 * 60 * 60 * 1000).toISOString(),
      now
    ),
    true
  )
  assert.equal(
    isScheduledWhatsAppMessageInsideWindow(
      '2026-12-03T13:00:00.000Z',
      new Date(now - 23 * 60 * 60 * 1000).toISOString(),
      now
    ),
    false
  )
  assert.equal(
    isScheduledWhatsAppMessageInsideWindow(
      '2026-12-03T12:30:00.000Z',
      new Date(now - WHATSAPP_CUSTOMER_SERVICE_WINDOW_MS).toISOString(),
      now
    ),
    false
  )
})
