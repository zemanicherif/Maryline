import test from 'node:test'
import assert from 'node:assert/strict'
import { createWhatsAppDemoStore, isWhatsAppDemoMode } from './whatsapp-demo.js'

test('demo mode can be explicitly enabled in production without WhatsApp credentials', () => {
  assert.equal(isWhatsAppDemoMode({ NODE_ENV: 'development', WHATSAPP_DEMO_MODE: 'true' }), true)
  assert.equal(isWhatsAppDemoMode({ NODE_ENV: 'production', WHATSAPP_DEMO_MODE: 'true' }), true)
  assert.equal(isWhatsAppDemoMode({ NODE_ENV: 'development', WHATSAPP_DEMO_MODE: 'false' }), false)
  assert.equal(isWhatsAppDemoMode({ NODE_ENV: 'production' }), true)
  assert.equal(isWhatsAppDemoMode({ NODE_ENV: 'production', WHATSAPP_DEMO_MODE: 'false' }), false)
  assert.equal(isWhatsAppDemoMode({
    NODE_ENV: 'production',
    WHATSAPP_ACCESS_TOKEN: 'configured-token',
  }), false)
})

test('demo conversations simulate received and sent messages without a real WhatsApp transport', () => {
  const store = createWhatsAppDemoStore()
  const recent = store.getCustomers().find((customer) => customer.name.includes('Awa'))
  const expired = store.getCustomers().find((customer) => customer.name.includes('fenêtre fermée'))
  const received = store.receiveMessage({ customerId: expired.id, body: 'Nouveau message de test' })
  const result = store.sendMessage({ customerId: expired.id, memberId: 'demo-user', body: 'Réponse de test' })

  assert.equal(received.direction, 'inbound')
  assert.equal(result.message.direction, 'outbound')
  assert.equal(result.message.status, 'delivered')
  assert.equal(result.usage.sent, 799)
  assert.equal(store.getMessages(expired.id).length, 3)
  assert.equal(store.getCustomer(recent.id).id, recent.id)
})

test('demo blocks free-form sends after the 24-hour window and provides playable voice data', () => {
  const store = createWhatsAppDemoStore()
  const closedCustomer = store.getCustomers().find((customer) => customer.name.includes('fenêtre fermée'))
  assert.throws(
    () => store.sendMessage({ customerId: closedCustomer.id, body: 'Ne doit pas partir' }),
    { code: 'whatsapp_window_closed' }
  )
  const recentCustomer = store.getCustomers().find((customer) => customer.name.includes('Awa'))
  const voice = store.getMessages(recentCustomer.id).find((message) => message.type === 'audio')
  const media = store.getMedia(voice.id)
  assert.equal(media.mimeType, 'audio/wav')
  assert.equal(media.bytes.subarray(0, 4).toString(), 'RIFF')
})

test('demo orders and scheduled messages can be created, updated, cancelled, and simulated', () => {
  const now = Date.now()
  const store = createWhatsAppDemoStore(() => now)
  const customer = store.getCustomers().find((item) => item.name.includes('Awa'))
  const order = store.createOrder({ customerId: customer.id, totalAmount: 12500, notes: 'Robe' })
  assert.equal(store.updateOrderStatus(order.id, 'confirmed').status, 'confirmed')

  const scheduled = store.createScheduledMessage({
    customerId: customer.id,
    body: 'Relance de test',
    scheduledFor: new Date(now + 60 * 60 * 1000).toISOString(),
    memberId: 'demo-user',
  })
  assert.equal(store.getScheduledMessages(customer.id)[0].status, 'pending')
  const [processed] = store.processDueMessages({ force: true })
  assert.equal(processed.id, scheduled.id)
  assert.equal(processed.status, 'sent')
  assert.ok(store.getMessages(customer.id).some((message) => message.body === 'Relance de test'))

  const cancellable = store.createScheduledMessage({
    customerId: customer.id,
    body: 'À annuler',
    scheduledFor: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
    memberId: 'demo-user',
  })
  assert.equal(store.cancelScheduledMessage(cancellable.id).status, 'cancelled')
})

test('demo team reminders support a future date, appear in tasks, and can be completed', () => {
  const now = Date.now()
  const store = createWhatsAppDemoStore(() => now)
  const customer = store.getCustomers().find((item) => item.name.includes('Awa'))
  const reminder = store.createTeamReminder({
    customerId: customer.id,
    title: 'Rappeler pour confirmer la taille',
    remindAt: new Date(now + 60 * 60 * 1000).toISOString(),
    memberId: 'demo-user',
  })

  assert.equal(store.getTeamReminders()[0].customer_name, customer.name)
  assert.equal(store.updateTeamReminderStatus(reminder.id, 'done').status, 'done')
  assert.equal(store.updateTeamReminderStatus(reminder.id, 'cancelled'), null)
  assert.throws(
    () => store.createTeamReminder({
      customerId: customer.id,
      title: 'Date passée',
      remindAt: new Date(now - 1000).toISOString(),
    }),
    /date et une heure futures/
  )
})
