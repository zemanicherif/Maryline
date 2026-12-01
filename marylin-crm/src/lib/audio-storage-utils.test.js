import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getTeamAudioExtension,
  isExistingTeamAudioBucketResponse,
  parseTeamAudioDataUri,
} from './audio-storage-utils.js'

test('isExistingTeamAudioBucketResponse ignores duplicate bucket responses from Supabase', () => {
  assert.equal(isExistingTeamAudioBucketResponse(409), true)
  assert.equal(isExistingTeamAudioBucketResponse(400, JSON.stringify({
    statusCode: '409',
    error: 'Duplicate',
    message: 'The resource already exists',
    code: 'BucketAlreadyExists',
  })), true)
  assert.equal(isExistingTeamAudioBucketResponse(400, JSON.stringify({ code: 'InvalidBucketName' })), false)
  assert.equal(isExistingTeamAudioBucketResponse(500, 'not json'), false)
})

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
