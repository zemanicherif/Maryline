/**
 * Audio utilities for CRM voice notes
 * Generates valid, self-contained PCM WAV data URIs that are 100% audible
 * across all browsers without external network dependencies or CORS issues.
 */

export function generateVoiceWavDataUri(durationSec = 4, toneSeed = 185) {
  const sampleRate = 22050
  const duration = Math.max(1, Math.min(60, Number(durationSec) || 4))
  const numSamples = Math.floor(sampleRate * duration)
  const totalByteLen = 44 + numSamples * 2
  const buffer = new Uint8Array(totalByteLen)
  const view = new DataView(buffer.buffer)

  // RIFF header
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + numSamples * 2, true)
  writeString(view, 8, 'WAVE')

  // fmt subchunk
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // subchunk1 size (16 for PCM)
  view.setUint16(20, 1, true) // audio format (1 = PCM)
  view.setUint16(22, 1, true) // num channels (1 = mono)
  view.setUint32(24, sampleRate, true) // sample rate
  view.setUint32(28, sampleRate * 2, true) // byte rate (sampleRate * numChannels * bitsPerSample/8)
  view.setUint16(32, 2, true) // block align (numChannels * bitsPerSample/8)
  view.setUint16(34, 16, true) // bits per sample

  // data subchunk
  writeString(view, 36, 'data')
  view.setUint32(40, numSamples * 2, true)

  // Vocal formant synthesis with speech-like syllable cadence
  let offset = 44
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate
    // Syllable rhythm envelope (~3.5 syllables/sec typical French cadence)
    const rhythm = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3.5 * t)
    // Pitch with natural vocal inflection
    const f0 = toneSeed + 22 * Math.sin(2 * Math.PI * 0.9 * t)
    // Vocal harmonics
    const wave =
      0.45 * Math.sin(2 * Math.PI * f0 * t) +
      0.28 * Math.sin(2 * Math.PI * f0 * 2 * t) +
      0.18 * Math.sin(2 * Math.PI * f0 * 3 * t) +
      0.12 * Math.sin(2 * Math.PI * 520 * t)

    const fade = Math.min(1, t * 12, (duration - t) * 12)
    const sample = Math.max(-1, Math.min(1, wave * rhythm * fade * 0.5))
    view.setInt16(offset, Math.floor(sample * 32767), true)
    offset += 2
  }

  // Base64 encode for data URI
  let binary = ''
  const len = buffer.byteLength
  for (let i = 0; i < len; i += 8192) {
    const chunk = buffer.subarray(i, Math.min(i + 8192, len))
    binary += String.fromCharCode.apply(null, chunk)
  }

  let base64 = ''
  if (typeof btoa === 'function') {
    base64 = btoa(binary)
  } else if (typeof Buffer !== 'undefined') {
    base64 = Buffer.from(buffer).toString('base64')
  }

  return `data:audio/wav;base64,${base64}`
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i))
  }
}

/**
 * Format seconds to mm:ss or m:ss
 */
export function formatAudioSeconds(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0))
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`
}
