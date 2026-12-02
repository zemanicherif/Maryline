import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isOwnerSetupCodeConfigured,
  verifyOwnerSetupCode,
} from './owner-setup-authorization.js'

test('owner setup requires a long configured code and matches it safely', () => {
  const code = 'a-private-owner-setup-code-2026'

  assert.equal(isOwnerSetupCodeConfigured(code), true)
  assert.equal(isOwnerSetupCodeConfigured('short'), false)
  assert.equal(verifyOwnerSetupCode(code, code), true)
  assert.equal(verifyOwnerSetupCode('wrong-code', code), false)
  assert.equal(verifyOwnerSetupCode(code), false)
})
