import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSupportWhatsAppUrl, normalizeSupportWhatsAppNumber } from './support-whatsapp.js'

test('normalizes an international WhatsApp number', () => {
  assert.equal(normalizeSupportWhatsAppNumber('+221 77 123 45 67'), '221771234567')
  assert.equal(normalizeSupportWhatsAppNumber(''), '')
})

test('rejects a number without a valid international length', () => {
  assert.throws(
    () => normalizeSupportWhatsAppNumber('12345'),
    /numéro WhatsApp international/
  )
})

test('creates a prefilled WhatsApp message with the support request details', () => {
  const url = buildSupportWhatsAppUrl({
    id: 8,
    subject: 'Problème de commande',
    category: 'Boutique',
    priority: 'haute',
    description: 'La commande #42 est bloquée.',
    author: 'Aïcha Diallo',
  }, '+221 77 123 45 67')

  assert.match(url, /^https:\/\/wa\.me\/221771234567\?text=/)
  const message = new URL(url).searchParams.get('text')
  assert.match(message, /Sujet : Problème de commande/)
  assert.match(message, /Priorité : haute/)
  assert.match(message, /La commande #42 est bloquée\./)
  assert.match(message, /Demandée par : Aïcha Diallo/)
  assert.match(message, /Référence : #8/)
})
