import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createCrmActivityNotifications,
  createCrmScheduledNotifications,
  mergeCrmNotifications,
} from './crm-business-notifications.js'

test('creates notifications for new sales, prospects, tasks, appointments, messages, and stockouts', () => {
  const previous = {
    orders: [],
    leads: [],
    tasks: [],
    meetings: [],
    threads: [{ id: 2, latest_incoming_id: 8 }],
    products: [{ id: 4, name: 'Robe', stock: 1 }],
  }
  const current = {
    orders: [{ id: 10, customer_name: 'Aïcha', order_number: 'CMD-10', total: 25000 }],
    leads: [{ id: 11, nom: 'Mariam', source: 'WhatsApp' }],
    tasks: [{ id: 12, title: 'Rappeler Mariam' }],
    meetings: [{ id: 13, title: 'Essayage', date: '2026-12-15', start_time: '10:00' }],
    threads: [{ id: 2, latest_incoming_id: 9, contact_name: 'Aïcha', channel: 'WhatsApp' }],
    products: [{ id: 4, name: 'Robe', stock: 0 }],
  }

  const notifications = createCrmActivityNotifications(previous, current, new Date('2026-12-15T10:00:00'))
  assert.deepEqual(
    notifications.map((item) => item.type).sort(),
    ['lead', 'meeting', 'message', 'sale', 'stock', 'task']
  )
})

test('does not create event notifications from an initial snapshot', () => {
  const notifications = createCrmActivityNotifications(null, {
    orders: [{ id: 1 }],
    leads: [{ id: 2 }],
  })
  assert.deepEqual(notifications, [])
})

test('notifies about incoming messages in newly created conversations', () => {
  const notifications = createCrmActivityNotifications(
    { threads: [] },
    { threads: [{ id: 3, latest_incoming_id: 12, contact_name: 'Mariam', channel: 'WhatsApp' }] },
    new Date('2026-12-15T10:00:00')
  )

  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].type, 'message')
  assert.match(notifications[0].body, /Mariam/)
})

test('sends new task and appointment alerts only to the assigned member', () => {
  const previous = { tasks: [], meetings: [] }
  const current = {
    tasks: [{ id: 1, title: 'Rappeler Mariam', assigned_to: 'Aïcha' }],
    meetings: [{ id: 2, title: 'Essayage', owner: 'Aïcha' }],
  }
  const notifications = createCrmActivityNotifications(
    previous,
    current,
    new Date('2026-12-15T10:00:00'),
    { id: 'maryline', name: 'Maryline', shortName: 'Maryline' }
  )

  assert.deepEqual(notifications, [])
})

test('alerts the assigned member about overdue tasks and the daily cash closing', () => {
  const now = new Date(2026, 11, 15, 17, 50)
  const snapshot = {
    tasks: [{ id: 1, title: 'Rappeler une cliente', assigned_to: 'Awa', due_at: '2026-12-15T16:00:00.000Z' }],
    meetings: [],
    cashClosings: [],
  }

  const notifications = createCrmScheduledNotifications(snapshot, {
    id: 'awa',
    name: 'Awa',
  }, now)
  assert.ok(notifications.some((item) => item.id.startsWith('overdue-tasks-')))
  assert.ok(notifications.some((item) => item.id.startsWith('cash-closing-')))
})

test('does not repeat a cash closing reminder after the member has closed today', () => {
  const now = new Date(2026, 11, 15, 17, 55)
  const notifications = createCrmScheduledNotifications({
    tasks: [],
    meetings: [],
    cashClosings: [{ date: '2026-12-15', agent_id: 'awa', agent_name: 'Awa' }],
  }, { id: 'awa', name: 'Awa' }, now)

  assert.ok(!notifications.some((item) => item.type === 'cash'))
})

test('reminds the assigned member shortly before a meeting', () => {
  const now = new Date(2026, 11, 15, 17, 40)
  const notifications = createCrmScheduledNotifications({
    tasks: [],
    meetings: [{
      id: 21,
      title: 'Rendez-vous showroom',
      date: '2026-12-15',
      start_time: '17:50',
      owner: 'Awa',
      status: 'planifié',
    }],
    cashClosings: [],
  }, { id: 'awa', name: 'Awa' }, now)

  assert.ok(notifications.some((item) => item.id === 'meeting-soon-21-2026-12-15'))
})

test('merges notifications by id and keeps the newest items within the limit', () => {
  const merged = mergeCrmNotifications(
    [{ id: 'old', createdAt: '2026-12-14T10:00:00.000Z', read: true }],
    [
      { id: 'old', createdAt: '2026-12-14T10:00:00.000Z', read: true },
      { id: 'new', createdAt: '2026-12-15T10:00:00.000Z', read: false },
    ],
    1
  )

  assert.deepEqual(merged.map((item) => item.id), ['new'])
})
