import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { guess } from '../lib/import-fields'
import { csvData, detect, collect } from '../lib/import-files'
import { dateFrom, cents } from '../lib/import'
const opt = { payments: false, noPdf: false, mappings: [] }
test('CSV · BOM, Text in Anführungszeichen, Windows-1252 und Tabulator', () => {
  assert.deepEqual(csvData(Buffer.from('\ufeffA;B\r\n"Feld; 1";"Über\nzwei Zeilen"')), [
    ['A', 'B'],
    ['Feld; 1', 'Über\nzwei Zeilen'],
  ])
  assert.equal(csvData(Buffer.from('Id\tFirma\n1\tGroß & Söhne', 'latin1'))[1][1], 'Groß & Söhne')
  assert.deepEqual(csvData(Buffer.from('sep=;\na;b\n1;2')), [
    ['a', 'b'],
    ['1', '2'],
  ])
  assert.deepEqual(guess(['Rechnungs-Nr.', 'Brutto (EUR)', 'Kunden-Nr.'], 'invoices').columns, {
    number: 0,
    gross: 1,
    ref: 2,
  })
  assert.equal(detect('CSV/Rechnungspositionen.csv', ['Nummer']), 'skip')
  assert.equal(detect('CSV/Eingangsrechnungen.csv', ['Nummer']), 'receipts')
})
test('Importierte Daten und Centwerte sind eindeutig', () => {
  assert.equal(dateFrom('29.2.2024'), '2024-02-29')
  assert.throws(() => dateFrom('29.2.2025'))
  assert.equal(dateFrom('2023-02-03 15:43:55'), '2023-02-03')
  assert.equal(cents('1.234,56 €'), 123456)
  assert.equal(cents('1,234.56'), 123456)
  assert.equal(cents('0.29'), 29)
  for (const unsafe of ['0.000', '1.999', '-1', '1,234', '12 USD', '', '3e2', '€'])
    assert.throws(() => cents(unsafe))
})
test('Beschädigte, zu große und unsichere Archive werden verworfen', async () => {
  for (const data of [zipSync({ '../Kunden.csv': strToU8('Firma\nTest') }), Buffer.from('ungültig')]) {
    await assert.rejects(collect([new File([Buffer.from(data)], 'A.zip')], opt))
  }
  const bytes = Buffer.from(zipSync({ 'CSV/Kunden.csv': strToU8('Firma\nMuster') }, { level: 0 }))
  bytes[bytes.indexOf('Muster')] = 88
  await assert.rejects(collect([new File([bytes], 'a.zip')], opt), /Prüfsumme/)
  const zip = zipSync({
    'Belege/gross.pdf': new Uint8Array(12 * 1024 * 1024 + 1),
    'Angebote/alt.pdf': strToU8('abc'),
  })
  const result = await collect([new File([Buffer.from(zip)], 'b.zip')], opt)
  assert.equal(result.rows.length, 1)
  assert.equal(result.assets.length, 0)
})
test('Freie Spaltenzuordnung bei englischen und eigenen Namen', async () => {
  const files = [new File(['No.,Project\n42,"Laden, GmbH"'], 'Contacts.csv')]
  const res = await collect(files, {
    ...opt,
    mappings: [{ role: 'customers', columns: { ref: 0, name: 1 } }],
  })
  assert.deepEqual(res.records[0].data, { ref: '42', name: 'Laden, GmbH' })
  await assert.rejects(
    collect(files, { ...opt, mappings: [{ role: 'customers', columns: { ref: 0, name: 0 } }] }),
  )
})
