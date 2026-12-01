export const MAX_TEAM_AUDIO_BYTES = 3 * 1024 * 1024

export function isExistingTeamAudioBucketResponse(status, responseBody = '') {
  if (status === 409) return true

  try {
    const body = JSON.parse(responseBody)
    return body?.code === 'BucketAlreadyExists' ||
      (Number(body?.statusCode) === 409 && body?.error === 'Duplicate')
  } catch {
    return false
  }
}

export function parseTeamAudioDataUri(audioDataUri) {
  const match = /^data:(audio\/(?:webm|mp4|ogg|mpeg|wav|x-wav))(?:;[^,]*)?;base64,([A-Za-z0-9+/]+={0,2})$/i.exec(
    String(audioDataUri || '')
  )
  if (!match) {
    throw new Error('Le format du vocal est invalide. Réenregistre le message puis réessaie.')
  }

  const bytes = Buffer.from(match[2], 'base64')
  if (!bytes.length || bytes.length > MAX_TEAM_AUDIO_BYTES) {
    throw new Error('Le vocal est vide ou dépasse la limite de 3 Mo.')
  }

  const canonicalBase64 = bytes.toString('base64').replace(/=+$/, '')
  if (canonicalBase64 !== match[2].replace(/=+$/, '')) {
    throw new Error('Le fichier vocal reçu est incomplet. Réenregistre le message puis réessaie.')
  }

  return { mimeType: match[1].toLowerCase(), bytes }
}

export function getTeamAudioExtension(mimeType) {
  return {
    'audio/webm': 'webm',
    'audio/mp4': 'mp4',
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
  }[mimeType]
}
