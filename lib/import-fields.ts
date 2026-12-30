export const roles = {
  skip: 'Auslassen',
  customers: 'Kunden',
  invoices: 'Rechnungen',
  receipts: 'Belege',
  settlements: 'Belegzahlungen zum Abgleich',
}
export type Role = keyof typeof roles
export type Mapping = { role: Role; columns: Record<string, number> }
export type Source = Mapping & { path: string; headers: string[]; count: number }
export type ReviewRow = {
  kind: Role
  state: 'ready' | 'skip' | 'check'
  label: string
  detail: string
  source: string
}
export type Options = {
  receiptPayments?: boolean
  archiveLoose?: boolean
  payments: boolean
  noPdf: boolean
  mappings: Mapping[]
}
export type Preview = {
  tables: Source[]
  rows: ReviewRow[]
  token: string
  next: number
  payments: number
  expenses: number
  cost: number
  income: number
  open: number
  backup?: string
}
export const columnLabels: Record<string, string> = {
  ref: 'Kundennummer',
  name: 'Firma oder Name',
  first: 'Vorname',
  last: 'Nachname',
  contact: 'Ansprechpartner',
  address: 'Anschrift',
  street: 'Straße',
  house: 'Hausnummer',
  zip: 'PLZ',
  city: 'Ort',
  country: 'Land',
  email: 'E-Mail',
  phone: 'Telefon',
  vatId: 'USt-IdNr.',
  notes: 'Notizen',
  number: 'Nummer',
  date: 'Datum',
  due: 'Fällig am',
  service: 'Leistungsdatum',
  gross: 'Gesamtbetrag',
  net: 'Nettobetrag',
  currency: 'Währung',
  status: 'Status',
  paid: 'Bezahlt am',
  remaining: 'Restbetrag',
  file: 'Dateiname',
  category: 'Kategorie',
  partner: 'Lieferant',
  title: 'Bezeichnung',
  share: 'Privatanteil',
  invoiceRef: 'Rechnungsnummer',
  vat: 'Umsatzsteuer',
}
export const fields: Record<Role, string[]> = {
  skip: [],
  customers:
    'ref name first last contact email phone address street house zip city country vatId notes'.split(
      ' ',
    ),
  invoices: 'number ref name date gross net currency status remaining due paid file service'.split(' '),
  receipts: 'number file category date partner title gross currency paid status share vat'.split(' '),
  settlements: 'number invoiceRef date gross'.split(' '),
}
const aliases: Record<string, string> = {
  ref: 'kundennummer|kundennr|kd nr|kunden nr|debitorennummer|customer number|customer no|contact number|kunden id|customer id|contact id|kontakt id',
  name: 'firma|firmenname|unternehmen|organisation|kundenname|kunde|empfänger|rechnungsempfänger|company name|company|customer name|customer|contact name|name',
  first: 'vorname|first name',
  last: 'nachname|familienname|last name|surname',
  contact: 'ansprechpartner|ansprechperson|kontaktperson|contact person',
  address: 'anschrift|rechnungsanschrift|rechnungsadresse|adresse|address|billing address',
  street:
    'straße|strasse|straße nr|straße und hausnummer|rechnungsadresse straße|street|address line 1|billing street',
  house: 'hausnummer|hausnr|house number',
  zip: 'plz|postleitzahl|rechnungsadresse plz|zip|postal code|zip code',
  city: 'ort|stadt|rechnungsadresse ort|city',
  country: 'land|country',
  email: 'email|e mail|email adresse|email address|rechnungs email|mail',
  phone: 'telefon|telefonnummer|tel|telefon geschäftlich|phone|phone number|mobil',
  vatId: 'ust idnr|ust id|umsatzsteuer id|umsatzsteuer identifikationsnummer|vat id|vat number',
  notes: 'notiz|notizen|bemerkungen|bemerkung|notes|comment',
  number:
    'rechnungsnummer|rechnungsnr|rechnung nr|belegnummer|belegnr|invoice number|invoice no|receipt number|nummer|nr|number',
  date: 'rechnungsdatum|belegdatum|ausstellungsdatum|invoice date|issued at|issue date|document date|datum|date',
  due: 'fällig am|fälligkeitsdatum|zahlbar bis|fälligkeit|due date|due at',
  service: 'leistungsdatum|lieferdatum|service date',
  gross:
    'gesamtbetrag brutto|bruttobetrag|bruttowert|rechnungsbetrag brutto|betrag brutto|summe brutto|gesamt brutto|brutto gesamt|bruttosumme|brutto|rechnungsbetrag|gesamtbetrag|endbetrag|gross total|total gross|gross amount|total amount|gross|gesamt|betrag|amount|total|summe',
  net: 'nettobetrag|nettowert|rechnungsbetrag netto|betrag netto|gesamtbetrag netto|summe netto|gesamt netto|netto gesamt|nettosumme|netto|net total|total net|net amount|net',
  currency: 'währung|währungscode|currency|currency code',
  status: 'zahlungsstatus|bezahlstatus|rechnungsstatus|payment status|status|state|bezahlt|paid',
  paid: 'zahlung am|bezahlt am|bezahldatum|zahlungsdatum|zahlungseingang am|paid at|paid on|payment date',
  remaining:
    'offener betrag|betrag offen|restbetrag|offen|open amount|outstanding|amount due|balance due',
  file: 'dateiname|dateinamen|datei|dateipfad|anhang|belegdatei|pdf datei|pdf|pdf name|filename|file|file path|attachment|pdf filename',
  share: 'privatanteil',
  vat: 'ust|umsatzsteuer',
  invoiceRef: 'rechnungsnummer',
  category: 'kategorien|kategorie|belegkategorie|kostenart|category|account name',
  partner: 'lieferant|lieferantenname|geschäftspartner|vendor|supplier|partner',
  title: 'gegenstand|bezeichnung|beschreibung|titel|betreff|subject|description|title',
}
export const normal = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')
export function guess(headers: string[], role: Role): Mapping {
  const columns: Record<string, number> = {}
  for (const field of fields[role]) {
    let list = aliases[field]
    if (field === 'ref' && role === 'customers') list += '|nummer|nr|number|id'
    if (field === 'name' && role === 'invoices')
      list =
        'kundenname|kunde|rechnungsempfänger|customer name|customer|contact name|empfänger|firma|firmenname'
    if (field === 'number' && role === 'settlements') list = 'belegnummer|belegnr'
    if (field === 'number' && role === 'receipts') list = 'belegnummer|belegnr|receipt number|' + list
    for (const alias of list.split('|')) {
      const matches = headers
        .map((s, i) => (normal(s).replace(/(?:ineur|euro|eur)$/, '') === normal(alias) ? i : -1))
        .filter((i) => i >= 0)
      if (matches.length) {
        if (matches.length === 1) columns[field] = matches[0]
        break
      }
    }
  }
  return { role, columns }
}
