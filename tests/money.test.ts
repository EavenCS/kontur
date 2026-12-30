import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parse,
  fmt,
  totals,
  line,
  splitTax,
  containedTax,
  periodOffset,
  addDays,
  numberFor,
  defaults,
} from '../lib/model'
const base = {
  name: 'Zeit',
  description: '',
  unit: 'Std.',
  price: 1001,
  tax: 1900,
  qty: 1500,
  discount: 1000,
}
test('Deutsche Beträge und Wertebereiche', () => {
  assert.equal(parse('0,29'), 29)
  assert.equal(parse('0.035', 3), 35)
  assert.ok(Number.isNaN(parse('1,001')))
  assert.ok(Number.isNaN(parse('-1')))
  assert.equal(fmt(12345), '123,45')
})
test('Positionsrabatt, gemischte Sätze und Kleinunternehmer', () => {
  assert.equal(line(base), 1351)
  const items = [base, { ...base, tax: 700, price: 2000, qty: 1000, discount: 0 }]
  assert.deepEqual(totals(items), {
    net: 3351,
    gross: 3748,
    taxes: [
      { rate: 1900, vat: 257 },
      { rate: 700, vat: 140 },
    ],
  })
  assert.equal(totals(items, true).gross, 3351)
  assert.equal(totals([{ ...base, qty: 1000, price: 5, discount: 5000 }]).net, 3)
})
test('Teilzahlungen ergeben zusammen auf den Cent genau die Umsatzsteuer', () => {
  let vat = 0
  for (let paid = 0; paid < 119; paid++) vat += splitTax(paid, 1, 119, 100)
  assert.equal(vat, 19)
  assert.equal(containedTax(11900, 1900), 1900)
})
test('Monats- und Jahreswechsel', () => {
  assert.equal(periodOffset('2026-01', -1), '2025-12')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(numberFor(defaults, 'invoice', '2026-05-01'), 'RE-2026-0001')
})
