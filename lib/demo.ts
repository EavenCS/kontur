import type { Tx } from './storage'
import { apply } from './actions'
import { addDays, periodOffset, today, defaults } from './model'
import { json } from './storage'
export const demoConfig = {
  ...defaults,
  taxNo: 'Musterbetrieb',
  company: 'Studio Linden',
  email: 'hallo@studio-linden.example',
  address: 'Lindenstraße 8\n10115 Berlin',
  payment: 'Bitte geben Sie bei der Überweisung die Rechnungsnummer an.',
}
export async function seed(tx: Tx, user: string) {
  const customers = []
  for (const [name, contact, city] of [
    ['Nordlicht Studio GmbH', 'Nora Dietz', 'Hamburg'],
    ['Formwerk Design', 'Paul Simon', 'Berlin'],
    ['Kern & Partner', 'Lara Kern', 'Leipzig'],
    ['Küstenbüro', 'Nils Hansen', 'Lübeck'],
    ['Atelier Morgen', 'Eva Winter', 'Bremen'],
    ['Westend Verlag', 'Felix Stein', 'Köln'],
  ]) {
    customers.push(
      await apply(tx, user, {
        action: 'customer',
        name,
        contact,
        address: 'Musterweg 14\n' + (city === 'Hamburg' ? '20354' : '10115') + ' ' + city,
        email: 'kontakt@beispiel.example',
        phone: '',
        vatId: '',
        notes: 'Beispielkunde',
      }),
    )
  }
  const base = { name: 'Konzeption', description: '', unit: 'Std.', tax: 0, price: 9500 }
  for (const [name, price] of [
    ['Konzeption', 9500],
    ['Webentwicklung', 11000],
    ['Gestaltung', 8500],
  ]) {
    await apply(tx, user, { ...base, name, price, action: 'product' })
  }
  const end = today()
  for (let n = 11; n >= 0; n--) {
    const p = periodOffset(end.slice(0, 7), -n),
      date = (day: number) =>
        p + '-' + String(n ? day : Math.max(1, +end.slice(8) + day - 27)).padStart(2, '0')
    for (const [i, name] of ['Markenauftritt', 'Webentwicklung', 'Redaktionsdesign'].entries()) {
      const amount = [3700, 5350, 4280, 6950, 5740, 7520, 6300, 8830, 6810, 7280, 8240, 10400][11 - n]
      const gross = Math.round((amount * [43, 32, 25][i]) / 5)
      await apply(tx, user, {
        action: 'entry',
        kind: 'in',
        description: name,
        partner: ['Atelier Morgen', 'Küstenbüro', 'Formwerk Design'][i],
        amount: gross,
        category: 'Dienstleistungen',
        date: date([5, 12, 24][i]),
        tax: 0,
      })
    }
    for (const [i, description] of ['Büromiete', 'Softwarelizenzen', 'Druckkosten'].entries()) {
      await apply(tx, user, {
        action: 'entry',
        kind: 'out',
        description,
        partner: ['Hofkontor Berlin', 'Pixelbüro', 'Druckhaus Mitte'][i],
        amount: Math.round([98000, 16990, ((n * 31979) % 94000) + 44200][i] / 5),
        category: ['Miete', 'Software', 'Material'][i],
        date: date([2, 16, 25][i]),
        tax: i === 0 ? 0 : 1900,
      })
    }
  }
  for (let i = 0; i < 6; i++) {
    const date = addDays(end, [-25, -18, -12, -8, -4, -1][i])
    const id = await apply(tx, user, {
      action: 'document',
      kind: i === 5 ? 'offer' : 'invoice',
      customerId: customers[i],
      date,
      due: addDays(date, i === 5 ? 30 : 14),
      service: date,
      intro: i === 5 ? defaults.offerIntro : defaults.invoiceIntro,
      closing: defaults.invoiceClosing,
      small: true,
      items: [{ ...base, qty: [16, 12, 22, 10, 20, 36][i] * 1000, discount: 0 }],
      finalize: true,
    })
    if (i === 4) await apply(tx, user, { action: 'payment', id, date: end, amount: 190000 })
  }
}
