import test from 'node:test'
import assert from 'node:assert/strict'
import { getWhatsAppSetupStatus } from './whatsapp-config.js'

test('WhatsApp setup status requires Meta, storage, and realtime configuration', () => {
  const status = getWhatsAppSetupStatus({
    WHATSAPP_ACCESS_TOKEN: 'token',
    WHATSAPP_PHONE_NUMBER_ID: 'phone',
    WHATSAPP_VERIFY_TOKEN: 'verify',
    WHATSAPP_APP_SECRET: 'app-secret',
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_JWT_SECRET: 'jwt-secret',
    NODE_ENV: 'production',
  })

  assert.deepEqual(status, {
    demo: false,
    meta: { api: true, webhook: true },
    supabase: { storage: true, realtime: true },
    scheduler: false,
    ready: true,
  })
})

test('WhatsApp scheduler is optional and missing values do not count as configured', () => {
  const status = getWhatsAppSetupStatus({
    WHATSAPP_ACCESS_TOKEN: ' ',
    WHATSAPP_CRON_SECRET: 'cron-secret',
  })

  assert.equal(status.meta.api, false)
  assert.equal(status.scheduler, true)
  assert.equal(status.ready, false)
})

test('demo mode is available in production before Meta is configured and can be disabled', () => {
  const localDemo = getWhatsAppSetupStatus({ WHATSAPP_DEMO_MODE: 'true', NODE_ENV: 'development' })
  const productionDemo = getWhatsAppSetupStatus({ NODE_ENV: 'production' })
  const disabledProductionDemo = getWhatsAppSetupStatus({
    WHATSAPP_DEMO_MODE: 'false',
    NODE_ENV: 'production',
  })

  assert.equal(localDemo.demo, true)
  assert.equal(localDemo.ready, true)
  assert.equal(productionDemo.demo, true)
  assert.equal(productionDemo.ready, true)
  assert.equal(disabledProductionDemo.demo, false)
  assert.equal(disabledProductionDemo.ready, false)
})
