import {
  getCashClosings,
  getCrmTasks,
  getLeads,
  getMeetings,
  getMessageThreads,
  getOrders,
  getProducts,
  getWorkerPublicById,
} from '../../lib/database'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const memberId = getSessionMemberIdFromRequest(req)
  if (!memberId) {
    return res.status(401).json({ error: 'Veuillez vous connecter pour consulter les notifications.' })
  }

  try {
    const member = await getWorkerPublicById(memberId)
    if (!member) {
      return res.status(401).json({ error: 'Votre session a expiré. Veuillez vous reconnecter.' })
    }

    const [orders, leads, tasks, meetings, threads, products, cashClosings] = await Promise.all([
      getOrders(),
      getLeads(),
      getCrmTasks(),
      getMeetings(),
      getMessageThreads(),
      getProducts({ includeCosts: false }),
      getCashClosings(),
    ])

    return res.status(200).json({
      snapshot: {
        orders: orders.slice(0, 60).map(({ id, order_number, customer_name, total, status, created_at, updated_at }) => ({
          id, order_number, customer_name, total, status, created_at, updated_at,
        })),
        leads: leads.slice(0, 60).map(({ id, nom, source, date_creation }) => ({ id, nom, source, date_creation })),
        tasks: tasks.slice(0, 100).map(({ id, title, due_at, created_at, assigned_to, lead_name }) => ({
          id, title, due_at, created_at, assigned_to, lead_name,
        })),
        meetings: meetings.slice(0, 60).map(({ id, title, lead_name, date, start_time, status, owner }) => ({
          id, title, lead_name, date, start_time, status, owner,
        })),
        threads: threads.slice(0, 60).map((thread) => {
          const incoming = [...(Array.isArray(thread.messages) ? thread.messages : [])]
            .reverse()
            .find((message) => message.sender !== 'team')
          return {
            id: thread.id,
            contact_name: thread.contact_name,
            channel: thread.channel,
            latest_incoming_id: incoming?.id || null,
            latest_incoming_at: incoming?.created_at || null,
          }
        }),
        products: products.slice(0, 100).map(({ id, name, stock, updated_at }) => ({ id, name, stock, updated_at })),
        cashClosings: cashClosings.slice(0, 60).map(({ date, agent_id, agent_name }) => ({ date, agent_id, agent_name })),
      },
    })
  } catch (error) {
    console.error('API Notifications Error:', error)
    return res.status(500).json({ error: 'Impossible de charger les alertes du CRM.' })
  }
}
