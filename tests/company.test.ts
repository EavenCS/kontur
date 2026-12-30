import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../lib/model'
import { bankError, bankLines, missingCompanyFields, paymentText, readConfig } from '../lib/company'

const account = {
  accountHolder: 'Firma Beispiel',
  bank: 'Musterbank',
  iban: 'DE00000000000000000000',
  bic: 'MUSTERXX',
}
const saved = {
  company: 'Kontur Test',
  small: false,
  payment:
    'Bank: Musterbank\r\nIBAN: de00 0000 0000 0000 0000 00\r\nBIC: musterxx\r\nKto.-Inh.: Firma Beispiel\r\nDanke!',
}

test('Bisherige Beschriftungen werden genau einmal aufgeteilt und die Besteuerung bleibt erhalten', () => {
  const c = readConfig(JSON.stringify(saved))
  assert.deepEqual(c, { ...defaults, ...saved, ...account, payment: 'Danke!' })
  assert.equal(c.onboardingStep, 0)
  assert.deepEqual(readConfig(JSON.stringify(c)), c)
  assert.equal(
    paymentText(c),
    'Kontoinhaber: Firma Beispiel\nBank: Musterbank\nIBAN: DE00 0000 0000 0000 0000 00\nBIC: MUSTERXX\nDanke!',
  )
})

test('Unklare, wiederholte oder ungültige Zeilen bleiben als Hinweis erhalten', () => {
  const note = 'Bank: Zweite Bank\nIBAN: unvollständig\nBIC: ?\nBank: A, BIC: B\nFreie Zeile'
  const c = readConfig(JSON.stringify({ payment: 'Bank: Erste Bank\n' + note }))
  assert.equal(c.bank, 'Erste Bank')
  assert.equal(c.iban, '')
  assert.equal(c.bic, '')
  assert.equal(c.payment, note)
  assert.equal(
    readConfig(JSON.stringify({ ...defaults, payment: 'Bank: Freitext' })).payment,
    'Bank: Freitext',
  )
})

test('Leere Angaben und ausgeblendete Überweisungen hinterlassen keinen Block', () => {
  const c = { ...defaults, ...account, payment: 'Zusatz', showPayment: false }
  assert.equal(paymentText(c), '')
  assert.equal(paymentText(defaults), '')
  assert.equal(bankLines({ ...defaults, bank: 'Musterbank' }), 'Bank: Musterbank')
  assert.equal(paymentText({ ...c, showPayment: true }), bankLines(c) + '\nZusatz')
  assert.equal(bankError(defaults), '')
  assert.match(bankError({ ...account, iban: 'DE00 12345' }), /IBAN/)
  assert.match(bankError({ ...account, bic: '123' }), /BIC/)
  assert.equal(bankError(account), '')
})

test('Die Checkliste berücksichtigt den Steuermodus und alternative Kennungen', () => {
  const c = { ...defaults, company: 'Büro', address: 'Musterort' }
  assert.deepEqual(missingCompanyFields(c), ['steuerliche Kennung'])
  for (const field of ['kuId', 'vatId', 'taxNo'])
    assert.deepEqual(missingCompanyFields({ ...c, [field]: 'Test' }), [])
  assert.deepEqual(missingCompanyFields({ ...c, small: false }), [])
  assert.deepEqual(missingCompanyFields({ ...c, address: '  ', vatId: 'Test' }), ['Anschrift'])
})
