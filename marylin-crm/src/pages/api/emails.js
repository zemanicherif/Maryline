import { createOrSendEmail, getEmails, getWorkspaceCounts, updateEmailItem } from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [emails, counts] = await Promise.all([getEmails(), getWorkspaceCounts()])
      return res.status(200).json({ emails, counts })
    }

    if (req.method === 'POST') {
      const email = await createOrSendEmail(req.body || {})
      const [emails, counts] = await Promise.all([getEmails(), getWorkspaceCounts()])
      return res.status(201).json({ email, emails, counts })
    }

    if (req.method === 'PATCH') {
      const { id, ...updates } = req.body || {}
      const email = await updateEmailItem(id, updates)
      const [emails, counts] = await Promise.all([getEmails(), getWorkspaceCounts()])
      return res.status(200).json({ email, emails, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Emails Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur e-mails' })
  }
}
