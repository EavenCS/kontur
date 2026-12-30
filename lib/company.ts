import { defaults, type Config } from './model'

export const compactCode = (s: string) => s.replace(/\s+/g, '').toUpperCase()
const ibanFormat = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/
const bicFormat = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/

export function bankError(c: Pick<Config, 'iban' | 'bic'>) {
  const iban = compactCode(c.iban)
  const bic = compactCode(c.bic)
  if (iban && (!ibanFormat.test(iban) || (iban.startsWith('DE') && !/^DE\d{20}$/.test(iban))))
    return 'Bitte prüfe das Format der IBAN. Eine deutsche IBAN enthält DE und 20 Ziffern.'
  if (bic && !bicFormat.test(bic)) return 'Bitte prüfe die BIC. Sie hat 8 oder 11 Zeichen.'
  return ''
}

const oldLabels = {
  accountHolder:
    /^(kontoinhaber(?:in)?|kto\.?\s*-?\s*inh\.?|inhaber(?:in)?|zahlungsempfänger|empfänger)$/i,
  bank: /^(bank|bankname|bankinstitut|kreditinstitut)$/i,
  iban: /^iban$/i,
  bic: /^(bic|swift|bic\s*\/\s*swift)$/i,
}

// Read older settings without touching stored invoice snapshots or the database.
// Only move unambiguous, labelled lines. Unrecognised text survives as a note.
export function readConfig(data: string): Config {
  const saved: Partial<Config> = JSON.parse(data)
  const c = { ...defaults, ...saved }
  if ('showPayment' in saved || !c.payment) return c
  const rest: string[] = []
  for (const line of c.payment.split(/\r?\n/)) {
    const colon = line.indexOf(':')
    const label = line.slice(0, colon).trim()
    const value = line.slice(colon + 1).trim()
    const key = (Object.keys(oldLabels) as (keyof typeof oldLabels)[]).find((k) =>
      oldLabels[k].test(label),
    )
    if (
      colon < 1 ||
      !key ||
      c[key] ||
      !value ||
      value.length > 120 ||
      value.includes(':') ||
      bankError({ ...c, [key]: value })
    ) {
      rest.push(line)
      continue
    }
    c[key] = key === 'iban' || key === 'bic' ? compactCode(value) : value
  }
  c.payment = rest.join('\n').trim()
  return c
}

export function bankLines(c: Config) {
  const iban = compactCode(c.iban || '')
    .match(/.{1,4}/g)
    ?.join(' ')
  return [
    c.accountHolder?.trim() && 'Kontoinhaber: ' + c.accountHolder.trim(),
    c.bank?.trim() && 'Bank: ' + c.bank.trim(),
    iban && 'IBAN: ' + iban,
    c.bic?.trim() && 'BIC: ' + compactCode(c.bic),
  ]
    .filter(Boolean)
    .join('\n')
}

export function paymentText(c: Config) {
  if (c.showPayment === false) return ''
  return [bankLines(c), c.payment.trim()].filter(Boolean).join('\n')
}

export function missingCompanyFields(c: Config) {
  const missing = []
  if (!c.company.trim()) missing.push('Firma oder Name')
  if (!c.address.trim()) missing.push('Anschrift')
  if (c.small && ![c.taxNo, c.vatId, c.kuId].some((s) => s.trim())) missing.push('steuerliche Kennung')
  return missing
}
