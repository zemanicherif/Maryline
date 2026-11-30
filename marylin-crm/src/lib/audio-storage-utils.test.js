import test from 'node:test'
import assert from 'node:assert/strict'
import { getTeamAudioExtension, parseTeamAudioDataUri } from './audio-storage-utils.js'

test('parseTeamAudioDataUri accepts recorder codec parameters and returns raw bytes', () => {
  const expected = Buffer.from('valid test audio bytes')
  const dataUri = `data:audio/webm;codecs=opus;base64,${expected.toString('base64')}`
  const parsed = parseTeamAudioDataUri(dataUri)

  assert.equal(parsed.mimeType, 'audio/webm')
  assert.deepEqual(parsed.bytes, expected)
  assert.equal(getTeamAudioExtension(parsed.mimeType), 'webm')

  const wavDataUri = `data:audio/wav;base64,${expected.toString('base64')}`
  const parsedWav = parseTeamAudioDataUri(wavDataUri)
  assert.equal(parsedWav.mimeType, 'audio/wav')
  assert.deepEqual(parsedWav.bytes, expected)
  assert.equal(getTeamAudioExtension(parsedWav.mimeType), 'wav')
})

test('parseTeamAudioDataUri rejects unsupported, empty, and malformed audio data', () => {
  assert.throws(() => parseTeamAudioDataUri('data:text/plain;base64,YQ=='), /format/)
  assert.throws(() => parseTeamAudioDataUri('data:audio/webm;base64,'), /format/)
  assert.throws(() => parseTeamAudioDataUri('data:audio/webm;base64,YQ==='), /format/)
})
