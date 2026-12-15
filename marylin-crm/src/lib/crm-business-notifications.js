function list(items) {
  return Array.isArray(items) ? items : []
}

function itemMap(items) {
  return new Map(list(items).map((item) => [String(item.id), item]))
}

function createNotification(id, type, title, body, href, createdAt) {
  return { id, type, title, body, href, createdAt, read: false }
}

function localDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function normalizeText(value) {
  return String(value || '').trim().toLocaleLowerCase('fr')
}

function isAssignedToMember(item, member) {
  const assignee = normalizeText(item.assigned_to || item.owner)
  if (!assignee) return true
  const identities = [member?.id, member?.name, member?.shortName, member?.firstName]
    .map(normalizeText)
    .filter(Boolean)
  return identities.some((identity) => assignee === identity || assignee.includes(identity))
}

export function createCrmActivityNotifications(previous, current, now = new Date(), member = null) {
  if (!previous) return []

  const notifications = []
  const previousOrders = itemMap(previous.orders)
  const previousLeads = itemMap(previous.leads)
  const previousTasks = itemMap(previous.tasks)
  const previousMeetings = itemMap(previous.meetings)
  const previousThreads = itemMap(previous.threads)
  const previousProducts = itemMap(previous.products)

  for (const order of list(current.orders)) {
    const oldOrder = previousOrders.get(String(order.id))
    if (!oldOrder) {
      notifications.push(createNotification(
        `order-new-${order.id}`,
        'sale',
        'Nouvelle vente',
        `${order.customer_name || 'Une cliente'} · ${order.order_number || 'Commande'} · ${Number(order.total || 0).toLocaleString('fr-FR')} CFA`,
        '/orders',
        order.created_at || now.toISOString()
      ))
    } else if (oldOrder.status !== order.status) {
      notifications.push(createNotification(
        `order-status-${order.id}-${order.status}`,
        'order',
        'Commande mise à jour',
        `${order.order_number || 'Commande'} · ${order.customer_name || 'Cliente'} · ${order.status || 'Statut modifié'}`,
        '/orders',
        order.updated_at || now.toISOString()
      ))
    }
  }

  for (const lead of list(current.leads)) {
    if (previousLeads.has(String(lead.id))) continue
    notifications.push(createNotification(
      `lead-new-${lead.id}`,
      'lead',
      'Nouveau prospect',
      `${lead.nom || 'Nouveau contact'}${lead.source ? ` · ${lead.source}` : ''}`,
      '/leads',
      lead.date_creation || now.toISOString()
    ))
  }

  for (const task of list(current.tasks)) {
    if (previousTasks.has(String(task.id))) continue
    if (!isAssignedToMember(task, member)) continue
    notifications.push(createNotification(
      `task-new-${task.id}`,
      'task',
      'Nouvelle relance ou tâche',
      task.title || task.lead_name || 'Une tâche a été ajoutée',
      '/tasks',
      task.created_at || now.toISOString()
    ))
  }

  for (const meeting of list(current.meetings)) {
    if (previousMeetings.has(String(meeting.id))) continue
    if (!isAssignedToMember(meeting, member)) continue
    notifications.push(createNotification(
      `meeting-new-${meeting.id}`,
      'meeting',
      'Nouveau rendez-vous',
      `${meeting.title || meeting.lead_name || 'Rendez-vous'} · ${meeting.date || ''} ${meeting.start_time || ''}`.trim(),
      '/meetings',
      now.toISOString()
    ))
  }

  for (const thread of list(current.threads)) {
    const oldThread = previousThreads.get(String(thread.id))
    if (!thread.latest_incoming_id || (oldThread && String(oldThread.latest_incoming_id) === String(thread.latest_incoming_id))) {
      continue
    }
    notifications.push(createNotification(
      `message-${thread.id}-${thread.latest_incoming_id}`,
      'message',
      'Nouveau message reçu',
      `${thread.contact_name || 'Contact'} · ${thread.channel || 'Messagerie'}`,
      '/whatsapp',
      thread.latest_incoming_at || now.toISOString()
    ))
  }

  for (const product of list(current.products)) {
    const oldProduct = previousProducts.get(String(product.id))
    if (!oldProduct || Number(oldProduct.stock) <= 0 || Number(product.stock) > 0) continue
    notifications.push(createNotification(
      `stock-empty-${product.id}`,
      'stock',
      'Produit épuisé',
      `${product.name || 'Produit'} · ajoutez du stock ou consultez la liste d’attente`,
      '/products',
      product.updated_at || now.toISOString()
    ))
  }

  return notifications
}

export function createCrmScheduledNotifications(snapshot, member, now = new Date()) {
  const notifications = []
  const today = localDateKey(now)
  const nowMs = now.getTime()
  const assignedTasks = list(snapshot?.tasks).filter((task) => isAssignedToMember(task, member))

  const overdueTasks = assignedTasks.filter((task) => {
    const dueAt = new Date(task.due_at).getTime()
    return Number.isFinite(dueAt) && dueAt < nowMs
  })

  if (overdueTasks.length > 0) {
    notifications.push(createNotification(
      `overdue-tasks-${today}`,
      'task',
      'Relances en retard',
      `${overdueTasks.length} relance${overdueTasks.length === 1 ? '' : 's'} à traiter`,
      '/tasks',
      now.toISOString()
    ))
  }

  for (const task of assignedTasks) {
    const dueAt = new Date(task.due_at).getTime()
    const minutesUntilDue = Math.ceil((dueAt - nowMs) / 60000)
    if (!Number.isFinite(dueAt) || minutesUntilDue < 0 || minutesUntilDue > 15) continue
    notifications.push(createNotification(
      `task-due-${task.id}-${today}`,
      'task',
      'Relance bientôt due',
      `${task.title || task.lead_name || 'Tâche'} · dans ${minutesUntilDue} min`,
      '/tasks',
      now.toISOString()
    ))
  }

  for (const meeting of list(snapshot?.meetings)) {
    if (meeting.status && !['planifié', 'planifie', 'confirmé', 'confirme'].includes(normalizeText(meeting.status))) continue
    if (!isAssignedToMember(meeting, member) || meeting.date !== today || !meeting.start_time) continue
    const [hours, minutes] = String(meeting.start_time).split(':').map(Number)
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) continue
    const meetingAt = new Date(now)
    meetingAt.setHours(hours, minutes, 0, 0)
    const minutesUntilMeeting = Math.ceil((meetingAt.getTime() - nowMs) / 60000)
    if (minutesUntilMeeting < 0 || minutesUntilMeeting > 15) continue
    notifications.push(createNotification(
      `meeting-soon-${meeting.id}-${today}`,
      'meeting',
      'Rendez-vous bientôt',
      `${meeting.title || meeting.lead_name || 'Rendez-vous'} · dans ${minutesUntilMeeting} min`,
      '/meetings',
      now.toISOString()
    ))
  }

  const currentMinute = now.getHours() * 60 + now.getMinutes()
  const hasClosedToday = list(snapshot?.cashClosings).some((closing) =>
    closing.date === today &&
    (String(closing.agent_id || '').toLowerCase() === String(member?.id || '').toLowerCase() ||
      normalizeText(closing.agent_name) === normalizeText(member?.name))
  )

  if (currentMinute >= 17 * 60 + 50 && !hasClosedToday) {
    notifications.push(createNotification(
      `cash-closing-${today}-${member?.id || 'member'}`,
      'cash',
      'Rappel de clôture',
      'Pensez à faire la clôture de caisse avant de terminer la journée.',
      '/caisse',
      now.toISOString()
    ))
  }

  return notifications
}

export function mergeCrmNotifications(existing, incoming, limit = 50) {
  const byId = new Map(list(existing).map((item) => [item.id, item]))
  for (const item of list(incoming)) {
    if (!byId.has(item.id)) byId.set(item.id, item)
  }
  return [...byId.values()]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, limit)
}
