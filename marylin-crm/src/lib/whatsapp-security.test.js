import crypto from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  extractWhatsAppMessages,
  extractWhatsAppStatuses,
  getWhatsAppWebhookChallenge,
  verifyWhatsAppWebhookSignature,
} from './whatsapp-security.js'

test('verifies Meta webhook signatures against the exact raw payload', () => {
  const body = Buffer.from('{"object":"whatsapp_business_account"}')
  const signature = `sha256=${crypto.createHmac('sha256', 'app-secret').update(body).digest('hex')}`

  assert.equal(verifyWhatsAppWebhookSignature(body, signature, 'app-secret'), true)
  assert.equal(verifyWhatsAppWebhookSignature(Buffer.from(`${body} `), signature, 'app-secret'), false)
  assert.equal(verifyWhatsAppWebhookSignature(body, signature, ''), false)
  assert.equal(verifyWhatsAppWebhookSignature(body, 'sha256=invalid', 'app-secret'), false)
})

test('validates the webhook challenge and rejects a wrong verify token', () => {
  const query = {
    'hub.mode': 'subscribe',
    'hub.verify_token': 'local-test-token',
    'hub.challenge': 'challenge-123',
  }

  assert.equal(getWhatsAppWebhookChallenge(query, 'local-test-token'), 'challenge-123')
  assert.equal(getWhatsAppWebhookChallenge(query, 'wrong-token'), null)
  assert.equal(getWhatsAppWebhookChallenge({ ...query, 'hub.mode': 'unsubscribe' }, 'local-test-token'), null)
})

test('extracts inbound messages and delivery statuses from Meta webhook payloads', () => {
  const payload = {
    entry: [{
      changes: [{
        field: 'messages',
        value: {
          metadata: { phone_number_id: 'phone-1' },
          contacts: [{ wa_id: '22501020304', profile: { name: 'Awa' } }],
          messages: [{
            from: '22501020304',
            id: 'wamid.inbound',
            timestamp: '1760000000',
            type: 'text',
            text: { body: 'Bonjour' },
          }],
          statuses: [{ id: 'wamid.outbound', status: 'delivered' }],
        },
      }],
    }],
  }

  const messages = extractWhatsAppMessages(payload)
  assert.equal(messages.length, 1)
  assert.equal(messages[0].senderId, '22501020304')
  assert.equal(messages[0].contact.profile.name, 'Awa')
  assert.equal(messages[0].phoneNumberId, 'phone-1')
  assert.deepEqual(extractWhatsAppStatuses(payload), [{
    id: 'wamid.outbound',
    status: 'delivered',
    phoneNumberId: 'phone-1',
  }])
})

test('supports newer webhook payloads where the user ID replaces the phone number', () => {
  const [message] = extractWhatsAppMessages({
    entry: [{
      changes: [{
        field: 'messages',
        value: {
          contacts: [{ user_id: 'user.abc', profile: { name: 'Client' } }],
          messages: [{ from_user_id: 'user.abc', id: 'wamid.user', timestamp: '1760000000', type: 'text' }],
        },
      }],
    }],
  })

  assert.equal(message.senderId, 'user.abc')
  assert.equal(message.contact.profile.name, 'Client')
})
