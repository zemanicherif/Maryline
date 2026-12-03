export const WHATSAPP_FREE_SERVICE_MESSAGE_LIMIT = 1000
export const WHATSAPP_QUOTA_WARNING_THRESHOLD = 800
export const WHATSAPP_CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000

export function getWhatsAppCustomerServiceWindow(lastInboundAt, now = Date.now()) {
  const inboundTime = new Date(lastInboundAt || '').getTime()
  if (!Number.isFinite(inboundTime) || inboundTime > now) {
    return { open: false, closesAt: null, remainingMs: 0 }
  }
  const closesAt = inboundTime + WHATSAPP_CUSTOMER_SERVICE_WINDOW_MS
  const remainingMs = Math.max(0, closesAt - now)
  return {
    open: remainingMs > 0,
    closesAt: new Date(closesAt).toISOString(),
    remainingMs,
  }
}

export function getWhatsAppMonthStart(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`
}

export function getWhatsAppQuotaState(messageCount) {
  const sent = Math.max(0, Math.floor(Number(messageCount) || 0))
  const limit = WHATSAPP_FREE_SERVICE_MESSAGE_LIMIT
  return {
    sent,
    limit,
    remaining: Math.max(0, limit - sent),
    warning: sent >= WHATSAPP_QUOTA_WARNING_THRESHOLD && sent < limit,
    blocked: sent >= limit,
  }
}

export function isScheduledWhatsAppMessageInsideWindow(scheduledFor, lastInboundAt, now = Date.now()) {
  const sendTime = new Date(scheduledFor || '').getTime()
  const inboundTime = new Date(lastInboundAt || '').getTime()
  return Number.isFinite(sendTime)
    && Number.isFinite(inboundTime)
    && sendTime >= now
    && sendTime < inboundTime + WHATSAPP_CUSTOMER_SERVICE_WINDOW_MS
    && inboundTime <= now
    && now < inboundTime + WHATSAPP_CUSTOMER_SERVICE_WINDOW_MS
}
