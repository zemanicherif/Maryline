import { timingSafeEqual } from 'node:crypto'

export function isOwnerSetupCodeConfigured(value = process.env.MARYLINE_SETUP_CODE) {
  return typeof value === 'string' && value.trim().length >= 24
}

export function verifyOwnerSetupCode(provided, expected = process.env.MARYLINE_SETUP_CODE) {
  if (!isOwnerSetupCodeConfigured(expected) || typeof provided !== 'string') return false
  const providedBuffer = Buffer.from(provided.trim())
  const expectedBuffer = Buffer.from(expected.trim())
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer)
}
