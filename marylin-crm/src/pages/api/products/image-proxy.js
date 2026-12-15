function isDisallowedHostname(hostname = '') {
  const host = String(hostname || '').toLowerCase()
  if (!host) return true
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return true
  }
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
    return true
  }
  return false
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET'])
    return res.status(405).end('Method Not Allowed')
  }

  const rawUrl = String(req.query?.url || '').trim()
  if (!rawUrl) {
    return res.status(400).json({ error: 'URL manquante' })
  }

  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return res.status(400).json({ error: 'URL invalide' })
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return res.status(400).json({ error: 'Protocole non autorisé' })
  }
  if (isDisallowedHostname(parsed.hostname)) {
    return res.status(403).json({ error: 'Hôte non autorisé' })
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: { Accept: 'image/*' },
    })
    if (!upstream.ok) {
      return res.status(502).json({ error: 'Impossible de récupérer cette image' })
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg'
    if (!contentType.startsWith('image/')) {
      return res.status(415).json({ error: 'Le fichier distant n’est pas une image' })
    }

    const buffer = Buffer.from(await upstream.arrayBuffer())
    if (buffer.length > 10 * 1024 * 1024) {
      return res.status(413).json({ error: 'Image trop volumineuse' })
    }

    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'public, max-age=3600')
    return res.status(200).send(buffer)
  } catch (error) {
    console.error('Image Proxy Error:', error)
    return res.status(502).json({ error: 'Erreur lors du chargement de l’image' })
  }
}
