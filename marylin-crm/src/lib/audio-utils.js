export function formatAudioSeconds(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0))
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`
}

export function encodePcmWav(chunks, sourceSampleRate, targetSampleRate = 16000) {
  const sourceLength = chunks.reduce((total, chunk) => total + chunk.length, 0)
  if (!sourceLength || !Number.isFinite(sourceSampleRate) || sourceSampleRate <= 0) {
    throw new Error('Aucun audio du micro n’a été capturé.')
  }

  const source = new Float32Array(sourceLength)
  let sourceOffset = 0
  for (const chunk of chunks) {
    source.set(chunk, sourceOffset)
    sourceOffset += chunk.length
  }

  const sampleCount = Math.floor(sourceLength * targetSampleRate / sourceSampleRate)
  const wav = new ArrayBuffer(44 + sampleCount * 2)
  const view = new DataView(wav)
  const writeText = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }

  writeText(0, 'RIFF')
  view.setUint32(4, 36 + sampleCount * 2, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, targetSampleRate, true)
  view.setUint32(28, targetSampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeText(36, 'data')
  view.setUint32(40, sampleCount * 2, true)

  for (let index = 0; index < sampleCount; index += 1) {
    const position = index * sourceSampleRate / targetSampleRate
    const leftIndex = Math.floor(position)
    const rightIndex = Math.min(leftIndex + 1, sourceLength - 1)
    const fraction = position - leftIndex
    const sample = Math.max(-1, Math.min(1, source[leftIndex] * (1 - fraction) + source[rightIndex] * fraction))
    view.setInt16(44 + index * 2, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true)
  }

  return new Blob([wav], { type: 'audio/wav' })
}
