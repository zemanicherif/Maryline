import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildInvoiceWhatsAppShareText,
  computeInvoiceCalculations,
  formatInvoiceDate,
  generateOrderInvoiceHtml,
  getInvoiceNumber,
} from './invoice-pdf.js'

const SAMPLE_ORDER = {
  id: 101,
  order_number: 'CMD-101',
  customer_name: 'Aïcha Diallo',
  customer_phone: '+226 70 12 34 56',
  items: [
    { product_name: 'Robe Cérémonie Soie', qty: 1, unit_price: 65000, variant: 'Taille 40 / Émeraude' },
    { product_name: 'Foulard Mousseline', qty: 2, unit_price: 10000, variant: 'Doré' },
  ],
  total: 80000,
  discount_cfa: 5000,
  discount_reason: 'Geste VIP -10%',
  delivery_method: 'Coursier Ouaga 2000, Ouagadougou',
  delivery_zone: 'Ouaga 2000',
  courier_name: 'Moussa (Coursier)',
  payment_status: 'partial',
  payment_method: 'orange_money',
  amount_paid: 30000,
  expected_date: '2026-12-24',
  created_at: '2026-12-18T10:00:00.000Z',
  tracking_ref: 'LIV-OUAGA-44',
  notes: 'Livrer avant 17h.',
}

test('getInvoiceNumber standardizes invoice numbering', () => {
  assert.equal(getInvoiceNumber(SAMPLE_ORDER), 'FAC-CMD-101')
  assert.equal(getInvoiceNumber({ order_number: 'FAC-2024-05' }), 'FAC-2024-05')
  assert.equal(getInvoiceNumber({ id: 42 }), 'FAC-42')
  assert.equal(getInvoiceNumber(null), 'FAC-0000')
})

test('formatInvoiceDate formats date nicely in French', () => {
  const formatted = formatInvoiceDate('2026-12-18T10:00:00.000Z')
  assert.match(formatted, /18 décembre 2026/)
})

test('computeInvoiceCalculations accurately computes subtotal, discount, paid amount, and remaining COD', () => {
  const calc = computeInvoiceCalculations(SAMPLE_ORDER)
  // Subtotal = 1*65000 + 2*10000 = 85000
  assert.equal(calc.subtotal, 85000)
  assert.equal(calc.discountCfa, 5000)
  assert.equal(calc.total, 80000)
  assert.equal(calc.amountPaid, 30000)
  assert.equal(calc.remaining, 50000)
  assert.equal(calc.isFullyPaid, false)
  assert.equal(calc.isCod, true)
})

test('computeInvoiceCalculations handles fully paid or delivered orders', () => {
  const paidOrder = {
    ...SAMPLE_ORDER,
    payment_status: 'paid',
    total: 80000,
    amount_paid: 80000,
  }
  const calc = computeInvoiceCalculations(paidOrder)
  assert.equal(calc.remaining, 0)
  assert.equal(calc.isFullyPaid, true)
  assert.equal(calc.isCod, false)
})

test('generateOrderInvoiceHtml creates a complete, valid printable invoice document', () => {
  const html = generateOrderInvoiceHtml(SAMPLE_ORDER)

  assert.match(html, /<!DOCTYPE html>/)
  assert.match(html, /MARYLINE BOUTIQUE/)
  assert.match(html, /FAC-CMD-101/)
  assert.match(html, /Aïcha Diallo/)
  assert.match(html, /\+226 70 12 34 56/)
  assert.match(html, /Robe Cérémonie Soie/)
  assert.match(html, /Foulard Mousseline/)
  assert.match(html, /Taille 40 \/ Émeraude/)
  assert.match(html, /Ouaga 2000/)
  assert.match(html, /Moussa \(Coursier\)/)
  assert.match(html, /window\.print\(\)/)
  assert.match(html, /Solde dû à la livraison/)
  assert.match(html, /Bon pour accord & Réception Cliente/)
})

test('buildInvoiceWhatsAppShareText generates structured WhatsApp receipt', () => {
  const text = buildInvoiceWhatsAppShareText(SAMPLE_ORDER)

  assert.match(text, /MARYLINE BOUTIQUE OUAGADOUGOU/)
  assert.match(text, /FAC-CMD-101/)
  assert.match(text, /Aïcha Diallo/)
  assert.match(text, /Robe Cérémonie Soie/)
  assert.match(text, /Solde à payer à la livraison/)
})
