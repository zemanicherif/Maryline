import {
  createCashClosing,
  getCashClosings,
  getOrders,
  getWorkerPublicById,
} from '../../lib/database'
import { getSessionMemberIdFromRequest } from '../../lib/server-auth'
import {
  computeExpectedPaymentBreakdown,
  filterOrdersForClosingDate,
} from '../../lib/crm-metrics'

export default async function handler(req, res) {
  const memberId = getSessionMemberIdFromRequest(req)
  const member = memberId ? await getWorkerPublicById(memberId) : null
  if (!member) {
    return res.status(401).json({ error: 'Session non authentifiée' })
  }

  if (req.method === 'GET') {
    try {
      const allOrders = await getOrders()
      const targetDate = String(req.query.date || new Date().toISOString().slice(0, 10))
      const todayOrders = filterOrdersForClosingDate(allOrders, targetDate)
      const expectedBreakdown = computeExpectedPaymentBreakdown(todayOrders)
      const crmExpectedTotal = expectedBreakdown.total
      const closings = await getCashClosings()

      return res.status(200).json({
        closings,
        todayOrders,
        crmExpectedTotal,
        expectedBreakdown,
        targetDate,
      })
    } catch (err) {
      console.error('API cash-register GET error:', err)
      return res.status(500).json({ error: 'Impossible de charger les données de caisse' })
    }
  }

  if (req.method === 'POST') {
    try {
      const closing = await createCashClosing(req.body, member)
      const closings = await getCashClosings()
      return res.status(201).json({
        success: true,
        closing,
        closings,
      })
    } catch (err) {
      console.error('API cash-register POST error:', err)
      return res.status(400).json({ error: err?.message || 'Erreur lors de l’enregistrement de la clôture' })
    }
  }

  res.setHeader('Allow', ['GET', 'POST'])
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
}
