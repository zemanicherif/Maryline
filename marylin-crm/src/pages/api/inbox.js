import { getInboxItems, getWorkspaceCounts, updateInboxItem } from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [items, counts] = await Promise.all([getInboxItems(), getWorkspaceCounts()])
      return res.status(200).json({ items, counts })
    }

    if (req.method === 'PATCH') {
      const { id, unread, archived, markAllRead } = req.body || {}
      await updateInboxItem(markAllRead ? 'all' : id, { unread, archived, markAllRead })
      const [items, counts] = await Promise.all([getInboxItems(), getWorkspaceCounts()])
      return res.status(200).json({ items, counts })
    }

    res.setHeader('Allow', ['GET', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Inbox Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur boîte de réception' })
  }
}
