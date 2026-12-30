import Decimal from 'decimal.js'
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP })
export const defaults = {
  company: '',
  address: '',
  email: '',
  phone: '',
  taxNo: '',
  kuId: '',
  vatId: '',
  accountHolder: '',
  bank: '',
  iban: '',
  bic: '',
  showPayment: true,
  payment: '',
  onboardingStep: 0,
  logo: '',
  color: '#4847ce',
  layout: 'Klassisch',
  small: true,
  rates: '19, 7, 0',
  days: 14,
  valid: 30,
  invoicePrefix: 'RE-{JJJJ}-',
  offerPrefix: 'AN-{JJJJ}-',
  nextInvoice: 1,
  nextOffer: 1,
  invoiceIntro: 'Vielen Dank für Ihren Auftrag. Wir berechnen Ihnen folgende Leistungen.',
  invoiceClosing: 'Vielen Dank für die gute Zusammenarbeit.',
  offerIntro: 'Gerne bieten wir Ihnen folgende Leistungen an.',
  offerClosing: 'Wir freuen uns auf die Zusammenarbeit.',
}
export type Config = typeof defaults
export type Customer = {
  id: string
  number: number
  name: string
  address: string
  contact: string
  email: string
  phone: string
  notes: string
  vatId: string
  archived: boolean
  version: number
  created: string
}
export type Item = {
  name: string
  description: string
  unit: string
  price: number
  tax: number
  qty: number
  discount: number
}
export type Product = Pick<Item, 'name' | 'description' | 'unit' | 'price' | 'tax'> & {
  id: string
  archived: boolean
  version: number
}
export type Doc = {
  id: string
  kind: 'invoice' | 'offer'
  customerId: string
  number: string | null
  date: string
  service: string
  due: string
  intro: string
  closing: string
  items: Item[]
  net: number
  gross: number
  small: boolean
  snapshot: {
    company: Config
    customer: Customer
    papierkram?: {
      previous: number
      paidOn: string
      source: string
      netKnown: boolean
      assumeSmall: boolean
    }
  }
  finalized: string | null
  version: number
  sourceId: string | null
  cancellation: null | { date: string; reason: string }
}
export type Entry = {
  id: string
  kind: 'in' | 'out'
  amount: number
  vat: number
  tax: number | null
  date: string
  description: string
  category: string
  partner: string
  documentId: string | null
  receiptId: string | null
  version: number
}
export type Receipt = {
  name: string
  id: string
  category: string
  mime: string
  size: number
  created: string
}
export type Data = {
  today: string
  user: string
  config: Config
  version: number
  demo: boolean
  customers: Customer[]
  products: Product[]
  docs: Doc[]
  entries: Entry[]
  receipts: Receipt[]
  history: { at: string; action: string; ref: string; actor: string; details: string }[]
  backups: { name: string; size: number; created: string }[]
}
export const money = (n: number) =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n / 100)
export const fmt = (n: number, scale = 2) =>
  new Intl.NumberFormat('de-DE', { maximumFractionDigits: scale, useGrouping: false }).format(
    n / 10 ** scale,
  )
export function parse(s: string, scale = 2) {
  const v = s.trim().replace(',', '.')
  if (!new RegExp('^\\d{1,10}(?:\\.\\d{0,' + scale + '})?$').test(v)) return NaN
  return new Decimal(v).times(10 ** scale).toNumber()
}
export const dateDE = (s: string) => s?.slice(0, 10).split('-').reverse().join('.') || '–'
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date())
export const addDays = (s: string, n: number) =>
  s ? new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10) : ''
export const months =
  'Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.split(' ')
export const monthLabel = (s: string) => months[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4)
export function periodOffset(s: string, n: number) {
  if (s.length === 4) return String(+s + n)
  const d = new Date(s + '-01T12:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}
export function line(i: Item) {
  return new Decimal(i.price || 0)
    .mul(i.qty || 0)
    .mul(10000 - (i.discount || 0))
    .div(10000000)
    .round()
    .toNumber()
}
export function totals(items: Item[], small = false) {
  const byRate = new Map<number, Decimal>()
  for (const i of items) {
    const rate = small ? 0 : i.tax || 0
    byRate.set(rate, (byRate.get(rate) || new Decimal(0)).plus(line(i)))
  }
  let net = new Decimal(0),
    gross = new Decimal(0)
  const taxes = Array.from(byRate, ([rate, base]) => {
    const vat = base.mul(rate).div(10000).round()
    net = net.add(base)
    gross = gross.add(base).add(vat)
    return { rate, vat: vat.toNumber() }
  })
  return { net: net.toNumber(), gross: gross.toNumber(), taxes }
}
export const containedTax = (amount: number, tax: number) =>
  new Decimal(amount)
    .times(tax)
    .div(10000 + tax)
    .round()
    .toNumber()
export function splitTax(paid: number, amount: number, gross: number, net: number) {
  const prorate = (n: number) =>
    new Decimal(n)
      .mul(gross - net)
      .div(gross)
      .round()
  return prorate(paid + amount)
    .minus(prorate(paid))
    .toNumber()
}
export const amountSum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0)
export function balance(doc: Doc, entries: Entry[]) {
  return doc.cancellation
    ? 0
    : doc.gross -
        (doc.snapshot?.papierkram?.previous || 0) -
        amountSum(entries.filter((e) => e.documentId === doc.id))
}
export function status(doc: Doc, data: Data) {
  if (doc.kind === 'offer')
    return data.docs.some((d) => d.sourceId === doc.id)
      ? 'Umgewandelt'
      : doc.due && doc.due < data.today
        ? 'Abgelaufen'
        : 'Gültig'
  if (doc.cancellation) return 'Storniert'
  if (!doc.finalized) return 'Entwurf'
  const rest = balance(doc, data.entries)
  return !rest
    ? 'Bezahlt'
    : doc.due && doc.due < data.today
      ? 'Überfällig'
      : rest < doc.gross
        ? 'Teilweise bezahlt'
        : 'Offen'
}
export function outstanding(data: Data) {
  return data.docs
    .filter(
      (d) => d.kind === 'invoice' && d.finalized && !d.cancellation && balance(d, data.entries) > 0,
    )
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
}
// The ledger arrives newest first. Work back from the period total, including
// payments outside the dashboard's visible six rows.
export function balancesAfter(rows: Entry[], profit: number) {
  let total = profit
  return rows.map((e) => {
    const after = total
    total -= e.kind === 'in' ? e.amount : -e.amount
    return after
  })
}
export const summarize = (entries: Entry[], period: string) => {
  const rows = entries.filter((e) => e.date.startsWith(period))
  const income = amountSum(rows.filter((e) => e.kind === 'in')),
    cost = amountSum(rows.filter((e) => e.kind === 'out'))
  return { income, cost, profit: income - cost, rows }
}
export function report(data: Data, period: string) {
  const summary = summarize(data.entries, period)
  const byCustomer = new Map<string, number>(),
    byCategory = new Map<string, number>()
  for (const e of summary.rows) {
    const map = e.kind === 'in' ? byCustomer : byCategory
    const key =
      e.kind === 'in'
        ? data.customers.find((c) => c.id === data.docs.find((d) => d.id === e.documentId)?.customerId)
            ?.name ||
          e.partner ||
          'Ohne Zuordnung'
        : e.category
    map.set(key, (map.get(key) || 0) + e.amount)
  }
  const sorted = (m: Map<string, number>) => Array.from(m).sort((a, b) => b[1] - a[1])
  const series = months.map((label, i) => ({
    label,
    ...summarize(data.entries, period.slice(0, 4) + '-' + String(i + 1).padStart(2, '0')),
  }))
  return {
    ...summary,
    byCustomer: sorted(byCustomer),
    byCategory: sorted(byCategory),
    series,
    open: outstanding(data),
  }
}
export const numberFor = (c: Config, kind: string, date: string) =>
  (kind === 'invoice' ? c.invoicePrefix : c.offerPrefix).replaceAll('{JJJJ}', date.slice(0, 4)) +
  String(kind === 'invoice' ? c.nextInvoice : c.nextOffer).padStart(4, '0')
export const rates = (c: Config) =>
  c.rates
    .split(/[,;]+/)
    .map((x) => parse(x))
    .filter((v) => Number.isFinite(v) && v <= 10000)
export const customerNumber = (n: number) => 'KD-' + String(n).padStart(4, '0')
export const noteSmall =
  'Für diese Leistungen gilt die Steuerbefreiung für Kleinunternehmer gemäß § 19 Abs. 1 UStG.'
