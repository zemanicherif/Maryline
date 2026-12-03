import crypto from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createWhatsAppRealtimeToken } from './whatsapp-jwt.js'

test('creates a short-lived Supabase JWT restricted to the CRM workspace role', () => {
  const previousSecret = process.env.SUPABASE_JWT_SECRET
  process.env.SUPABASE_JWT_SECRET = 'test-only-secret'
  try {
    const token = createWhatsAppRealtimeToken('member-1', Date.parse('2026-12-03T12:00:00.000Z'))
    const [encodedHeader, encodedPayload, signature] = token.split('.')
    const expectedSignature = crypto
      .createHmac('sha256', 'test-only-secret')
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest('base64url')
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'))

    assert.equal(signature, expectedSignature)
    assert.equal(payload.role, 'authenticated')
    assert.equal(payload.aud, 'authenticated')
    assert.equal(payload.app_metadata.maryline_workspace, 'true')
    assert.equal(payload.app_metadata.crm_member_id, 'member-1')
    assert.equal(payload.exp - payload.iat, 3600)
  } finally {
    if (previousSecret === undefined) delete process.env.SUPABASE_JWT_SECRET
    else process.env.SUPABASE_JWT_SECRET = previousSecret
  }
})
