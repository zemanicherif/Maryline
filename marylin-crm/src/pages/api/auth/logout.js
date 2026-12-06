import { clearSessionCookie } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` })
  }

  clearSessionCookie(res, req)
  return res.status(200).json({ authenticated: false })
}
