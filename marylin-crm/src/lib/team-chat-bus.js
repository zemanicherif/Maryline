import { EventEmitter } from 'node:events'

function getBus() {
  if (!globalThis.__marylinTeamChatBus) {
    const emitter = new EventEmitter()
    emitter.setMaxListeners(100)
    globalThis.__marylinTeamChatBus = emitter
  }
  return globalThis.__marylinTeamChatBus
}

export function emitTeamChatEvent(eventName, payload) {
  const bus = getBus()
  bus.emit('team-chat', { eventName, payload })
}

export function subscribeTeamChat(listener) {
  const bus = getBus()
  const handler = (event) => listener(event.eventName, event.payload)
  bus.on('team-chat', handler)
  return () => {
    bus.off('team-chat', handler)
  }
}
