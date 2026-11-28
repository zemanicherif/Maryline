import {
  createMessageThread,
  getMessageThreads,
  getWorkspaceCounts,
  markThreadRead,
  sendMessageToThread,
} from '../../lib/database'

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [threads, counts] = await Promise.all([getMessageThreads(), getWorkspaceCounts()])
      return res.status(200).json({ threads, counts })
    }

    if (req.method === 'POST') {
      const { action, threadId, text, author, contact_name, lead_id, channel, context, initial_text } = req.body || {}
      if (action === 'create_thread') {
        const created = await createMessageThread({ contact_name, lead_id, channel, context, initial_text })
        const [threads, counts] = await Promise.all([getMessageThreads(), getWorkspaceCounts()])
        return res.status(201).json({ thread: created, threads, counts })
      }
      const updated = await sendMessageToThread(threadId, { text, author })
      const [threads, counts] = await Promise.all([getMessageThreads(), getWorkspaceCounts()])
      return res.status(200).json({ thread: updated, threads, counts })
    }

    if (req.method === 'PATCH') {
      const { threadId } = req.body || {}
      const updated = await markThreadRead(threadId)
      const [threads, counts] = await Promise.all([getMessageThreads(), getWorkspaceCounts()])
      return res.status(200).json({ thread: updated, threads, counts })
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  } catch (error) {
    console.error('API Messages Error:', error)
    return res.status(400).json({ error: error.message || 'Erreur messagerie' })
  }
}
