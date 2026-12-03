import { isWhatsAppDemoMode } from './whatsapp-demo.js'

function isSet(env, name) {
  return Boolean(String(env[name] || '').trim())
}

export function getWhatsAppSetupStatus(env = process.env) {
  const demo = isWhatsAppDemoMode(env)
  const meta = {
    api: isSet(env, 'WHATSAPP_ACCESS_TOKEN') && isSet(env, 'WHATSAPP_PHONE_NUMBER_ID'),
    webhook: isSet(env, 'WHATSAPP_VERIFY_TOKEN') && isSet(env, 'WHATSAPP_APP_SECRET'),
  }
  const supabase = {
    storage: isSet(env, 'SUPABASE_URL') && isSet(env, 'SUPABASE_SERVICE_ROLE_KEY'),
    realtime: isSet(env, 'SUPABASE_URL')
      && isSet(env, 'SUPABASE_ANON_KEY')
      && isSet(env, 'SUPABASE_JWT_SECRET'),
  }

  return {
    demo,
    meta,
    supabase,
    scheduler: isSet(env, 'WHATSAPP_CRON_SECRET'),
    ready: demo || (meta.api && meta.webhook && supabase.storage && supabase.realtime),
  }
}
