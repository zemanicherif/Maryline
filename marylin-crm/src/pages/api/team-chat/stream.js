import { TEAM_GENERAL_CHANNEL_ID, isDirectChannelForMember } from '../../../lib/crm-metrics'
import { subscribeTeamChat } from '../../../lib/team-chat-bus'

export const config = {
  api: {
    bodyParser: false,
  },
}

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const memberId = String(req.query.memberId || 'maryline').trim().toLowerCase()

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders()
  }

  const writeEvent = (eventName, data) => {
    if (res.writableEnded) return
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  writeEvent('connected', { memberId, connectedAt: new Date().toISOString() })

  const unsubscribe = subscribeTeamChat((eventName, payload) => {
    if (eventName === 'message:created' && payload?.message) {
      const msg = payload.message
      const canSeeMessage =
        msg.channelId === TEAM_GENERAL_CHANNEL_ID ||
        isDirectChannelForMember(msg.channelId, memberId)
      if (!canSeeMessage) return

      const memberNotifications = (payload.notifications || []).filter(
        (n) => String(n.recipientId || '').toLowerCase() === memberId
      )
      writeEvent('message:created', {
        message: msg,
        notifications: memberNotifications,
      })
      return
    }

    if (eventName === 'notifications:read' && payload) {
      if (String(payload.memberId || '').toLowerCase() === memberId) {
        writeEvent('notifications:read', payload)
      }
    }
  })

  const keepAlive = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keep-alive\n\n')
    }
  }, 25000)

  req.on('close', () => {
    clearInterval(keepAlive)
    unsubscribe()
    if (!res.writableEnded) {
      res.end()
    }
  })
}
