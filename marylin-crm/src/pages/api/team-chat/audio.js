import { getTeamMessageAudioPath, readTeamAudio } from '../../../lib/database'
import { getSessionMemberIdFromRequest } from '../../../lib/server-auth'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end(`Method ${req.method} Not Allowed`)
  }

  const memberId = getSessionMemberIdFromRequest(req)
  if (!memberId) {
    return res.status(401).json({ error: 'Connexion requise pour écouter ce vocal.' })
  }

  try {
    const messageId = String(req.query.id || '')
    const audioPath = await getTeamMessageAudioPath(messageId, memberId)
    if (!audioPath) {
      return res.status(404).json({ error: 'Ce vocal n’existe pas ou ne vous est pas accessible.' })
    }

    const audio = await readTeamAudio(audioPath)
    res.setHeader('Content-Type', audio.mimeType)
    res.setHeader('Content-Length', audio.bytes.length)
    res.setHeader('Cache-Control', 'private, max-age=300')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    return res.status(200).send(audio.bytes)
  } catch (error) {
    console.error('API Team Chat Audio Error:', error)
    return res.status(error.status === 404 ? 404 : 500).json({
      error: 'Impossible de récupérer ce vocal depuis le stockage.',
    })
  }
}
