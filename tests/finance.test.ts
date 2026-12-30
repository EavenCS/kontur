import test from 'node:test'
import assert from 'node:assert/strict'
import { balancesAfter, defaults, type Data, type Entry } from '../lib/model'
import { taxYear, annual, assignment, warning, bwa, annualProfile, percentage } from '../lib/finance'
import { csvReport } from '../lib/finance-pdf'
function makeEntry(
  id: string,
  kind: Entry['kind'],
  amount: number,
  date: string,
  category: string,
): Entry {
  return {
    id,
    kind,
    amount,
    vat: 0,
    tax: null,
    date,
    description: category,
    category,
    partner: '',
    documentId: null,
    receiptId: id,
    version: 1,
  }
}
const event = (action: string, ref: string, payload: unknown) => ({
  action,
  ref,
  at: 'test',
  actor: 'test',
  details: JSON.stringify(payload),
})
function testData(): Data {
  const data: Data = {
    today: '2026-07-26',
    user: 'Test',
    config: defaults,
    version: 1,
    demo: false,
    customers: [],
    products: [],
    docs: [],
    backups: [],
    history: [],
    receipts: [],
    entries: [
      makeEntry('a', 'in', 27000, '2026-02-01', 'Umsatz'),
      makeEntry('b', 'out', 12500, '2026-03-16', 'Bürobedarf'),
      makeEntry('c', 'out', 400, '2026-05-10', 'Software'),
      makeEntry('d', 'in', 3600, '2025-03-18', 'Umsatz'),
    ],
  }
  data.history.push(
    event(annual, '2026', { ...annualProfile(data, '2026'), account: 'private' }),
    event(assignment, 'b', {
      year: '2026',
      version: 1,
      parts: [
        { line: 34, amount: 9000, title: 'Drucker', acquired: '2026-03-12' },
        { line: 52, amount: 3500, title: 'Papier', acquired: '' },
      ],
      review: true,
    }),
    event(warning, 'b', { text: 'Prüfvermerk' }),
  )
  return data
}
test('Gewinn nach einer Ausgabe sinkt um den vollen Zahlbetrag, auch bei ausgewiesener USt.', () => {
  const payment = makeEntry('income', 'in', 34000, '2026-09-10', 'Test')
  const purchase = {
    ...makeEntry('purchase', 'out', 9900, '2026-09-12', 'Software'),
    tax: 1900,
    vat: 1581,
  }
  const d = testData()
  d.entries = [purchase, payment]
  const b = bwa(d, '2026-09').current
  assert.equal(b.profit, 24100)
  assert.deepEqual(balancesAfter(b.rows, b.profit), [24100, 34000])
  assert.equal(taxYear(d, '2026').profit, b.profit)
  purchase.tax = 0
  purchase.vat = 0
  assert.equal(bwa(d, '2026-09').current.profit, 24100)
  purchase.date = '2025-11-03'
  assert.equal(bwa(d, '2026-09').current.profit, 34000)
  assert.equal(bwa(d, '2025').current.profit, -9900)
})
test('EÜR · Aufteilung, AfA und Privatkonto verändern die Summe der Buchungen nicht', () => {
  const r = taxYear(testData(), '2026')
  assert.equal(r.assets.length, 1)
  assert.ok(r.issues.some((v) => v.includes('Prüfvermerk')))
  assert.deepEqual(r.values, {
    12: 27000,
    23: 27000,
    34: 9000,
    51: 400,
    52: 3500,
    76: 12900,
    93: 14100,
    96: 14100,
    98: 14100,
    107: 27000,
    108: 12900,
  })
})
test('Geänderte Buchung verlangt neue Zuordnung, manuelle Einlagen von null bleiben erhalten', () => {
  const d = testData()
  d.entries[1].version++
  d.entries[1].amount = 30000
  d.history.unshift(
    event(annual, '2026', {
      ...annualProfile(d, '2026'),
      account: 'separate',
      withdraw: 123,
      deposit: 0,
    }),
  )
  const t = taxYear(d, '2026')
  assert.equal(t.profit, -3400)
  assert.equal(t.values[107], 123)
  assert.equal(t.values[108], 0)
  assert.equal(t.values[52], 30000)
  assert.equal(t.assets.length, 0)
  assert.equal(t.entries[1].review, true)
})
test('BWA · Vorjahresmonat, laufendes Jahr und Monat mit Kosten ohne Erlöse', () => {
  const d = testData(),
    b = bwa(d, '2026-03')
  assert.deepEqual(b.rows.at(-1)?.amounts, [-12500, 3600, 14500])
  assert.equal(b.margins[0], '–')
  assert.equal(b.monthData.length, 12)
  const y = bwa(d, '2026')
  assert.equal(y.amounts(y.rows.at(-1)!)[2], percentage(14100, 27000))
  assert.equal(taxYear(d, '2026').profit, y.current.profit)
})
test('EÜR-CSV schützt Text vor Formelausführung und enthält Centbeträge', () => {
  const d = testData()
  d.entries[0].partner = '=1+1'
  const csv = csvReport(d, '2026', 'euer').toString()
  assert.ok(csv.includes("'=1+1"))
  assert.ok(csv.includes('"141,00"'))
})
