import { type Data, type Entry, dateDE, months, money, monthLabel, summarize } from './model'
export const templateYear = '2026'
export const formSource =
  'https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Einkommensteuer/2026-09-01-anlage-EUER-2026.pdf?__blob=publicationFile&v=3'
export const assignment = 'EÜR · Zuordnung',
  annual = 'EÜR · Jahresangaben',
  warning = 'Beleg · Prüfhinweis'
export type Profile = {
  ownerLast: string
  ownerFirst: string
  business: string
  form: string
  account: '' | 'private' | 'separate'
  withdraw: number | null
  deposit: number | null
  incomeType: string
  ownerType: string
  taxNo: string
  wid: string
  ended: string
  property: string
}
export type Part = { line: number; amount: number; title: string; acquired: string }
export const lines: Record<number, [string, string]> = {
  12: ['111', 'Betriebseinnahmen als Kleinunternehmer'],
  19: ['102', 'Verkauf oder Entnahme von Anlagevermögen'],
  23: ['159', 'Summe der Betriebseinnahmen'],
  29: ['100', 'Waren und Material'],
  30: ['110', 'Fremdleistungen'],
  31: ['120', 'Personal'],
  34: ['130', 'AfA für bewegliche Wirtschaftsgüter'],
  37: ['132', 'Geringwertige Wirtschaftsgüter'],
  40: ['150', 'Miete und Pacht'],
  42: ['151', 'Sonstige Aufwendungen für Betriebsgrundstücke'],
  44: ['280', 'Telefon und Internet'],
  45: ['221', 'Übernachtung und Reisenebenkosten'],
  46: ['281', 'Fortbildung'],
  47: ['194', 'Beratung und Buchführung'],
  48: ['222', 'Miete und Leasing von Geräten'],
  49: ['225', 'Instandhaltung'],
  50: ['223', 'Versicherungen, Beiträge und Gebühren'],
  51: ['228', 'Laufende EDV-Kosten'],
  52: ['229', 'Arbeitsmittel und Bürobedarf'],
  53: ['226', 'Abfall und Entsorgung'],
  54: ['227', 'Verpackung und Transport'],
  55: ['224', 'Werbung'],
  61: ['183', 'Sonstige abziehbare Betriebsausgaben'],
  76: ['199', 'Summe der Betriebsausgaben'],
  93: ['290', 'Korrigierter Gewinn oder Verlust'],
  96: ['293', 'Ergebnis vor § 4 Abs. 4a EStG'],
  98: ['219', 'Steuerpflichtiger Gewinn oder Verlust'],
  107: ['122', 'Entnahmen'],
  108: ['123', 'Einlagen'],
}
export const costLines = Object.keys(lines)
  .map(Number)
  .filter((x) => x >= 29 && x <= 61)
export function notice(data: Data, id: string | null) {
  const mark = id && data.history.find((a) => a.ref === id && a.action === warning)
  return mark ? String(JSON.parse(mark.details).text || '') : ''
}
export function annualProfile(data: Data, year: string): Profile {
  const log = data.history.find((a) => a.action === annual && a.ref === year)
  if (log) return JSON.parse(log.details)
  return {
    ownerLast: '',
    ownerFirst: '',
    business: '',
    form: '',
    account: '',
    withdraw: null,
    deposit: null,
    incomeType: '',
    ownerType: '',
    taxNo: '',
    wid: '',
    ended: '',
    property: '',
  }
}
function autoLine(e: Entry) {
  if (e.kind === 'in') return 12
  const c = e.category.toLowerCase()
  if (/bürobedarf|büroartikel|arbeitsmittel|büromaterial/.test(c)) return 52
  if (/software|edv|hosting/.test(c)) return 51
  if (/versicherung/.test(c)) return 50
  if (/internet|telefon/.test(c)) return 44
  if (/werbung|marketing/.test(c)) return 55
  if (/beratung|buchführung/.test(c)) return 47
  if (/fremdleistung/.test(c)) return 30
  if (/material|wareneinkauf/.test(c)) return 29
  return 61
}
export function allocations(data: Data, year: string) {
  const map = new Map<string, (typeof data.history)[number]>()
  for (const h of data.history) if (h.action === assignment && !map.has(h.ref)) map.set(h.ref, h)
  return data.entries
    .filter((e) => e.date.startsWith(year))
    .map((entry) => {
      const log = map.get(entry.id)
      const saved = log ? JSON.parse(log.details) : null
      const valid = saved && saved.year === year && saved.version === entry.version
      const parts: Part[] = valid
        ? saved.parts
        : [{ amount: entry.amount, line: autoLine(entry), title: entry.description, acquired: '' }]
      const review: boolean = valid ? !!saved.review : !!saved || entry.kind === 'out' || !!entry.vat
      return { entry, parts, review, warning: notice(data, entry.receiptId), revision: log?.at || '' }
    })
}
export function taxYear(data: Data, year: string) {
  const profile = annualProfile(data, year)
  const entries = allocations(data, year)
  const values: Record<number, number> = {}
  const assets: { entry: Entry; part: Part }[] = []
  const issues: string[] = []
  const sum = (codes: number[]) => codes.reduce((acc, k) => acc + (values[k] || 0), 0)
  for (const { entry, parts, warning } of entries) {
    if (warning)
      issues.push(
        (data.receipts.find((r) => r.id === entry.receiptId)?.name || entry.description) +
          ' · ' +
          warning,
      )
    for (const part of parts) {
      values[part.line] = (values[part.line] || 0) + part.amount
      if (part.line === 34) assets.push({ entry, part })
    }
  }
  if (
    !profile.ownerFirst ||
    !profile.ownerLast ||
    !profile.business ||
    !profile.form ||
    !profile.incomeType ||
    !profile.ownerType ||
    !profile.ended ||
    !profile.property
  )
    issues.push(
      'Allgemeine Angaben in den Zeilen 1 bis 11 ergänzen, insbesondere Tätigkeit und Betriebsinhaber.',
    )
  if (!profile.taxNo && !data.config.taxNo)
    issues.push('Betriebssteuernummer ergänzen. Eine USt-IdNr. ersetzt dieses Feld nicht.')
  if (['1', '2'].includes(profile.ended) || profile.property === '1' || profile.ownerType === '3')
    issues.push('Sonderfall beim Betrieb. Die zusätzlichen steuerlichen Angaben sind separat zu prüfen.')
  if (!data.config.small || entries.some((r) => r.entry.kind === 'in' && r.entry.vat))
    issues.push('Regelbesteuerte Umsätze liegen außerhalb dieser Kleinunternehmer-Vorlage.')
  const count = entries.filter((a) => a.review).length
  if (count)
    issues.push(
      count +
        ' ' +
        (count === 1 ? 'Zeilenzuordnung prüfen.' : 'Zeilenzuordnungen prüfen.') +
        (assets.length
          ? ' Für Bürohardware ist die volle Abschreibung im Anschaffungsjahr vorgeschlagen. Betriebliche Nutzung und Anschaffungsdaten prüfen.'
          : ''),
    )
  const income = (values[23] = sum([12, 19])),
    cost = (values[76] = sum(costLines)),
    profit = income - cost
  values[93] = values[96] = values[98] = profit
  if (profile.account === 'private') {
    values[107] = income
    values[108] = cost
  } else if (profile.account === 'separate') {
    if (profile.withdraw !== null) values[107] = profile.withdraw
    if (profile.deposit !== null) values[108] = profile.deposit
  }
  if (values[107] == null || values[108] == null)
    issues.push('Privatentnahmen und Einlagen für Zeilen 107 und 108 prüfen.')
  if (year !== templateYear) issues.push('Der amtliche Vordruck ist nur für 2026 hinterlegt.')
  return {
    profile,
    entries,
    assets,
    issues,
    values,
    year,
    income,
    cost,
    profit,
    revision: data.history.find((h) => h.ref === year && h.action === annual)?.at || '',
  }
}
export const percentage = (v: number, base: number) =>
  base > 0
    ? (v / base).toLocaleString('de-DE', {
        style: 'percent',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
    : '–'
export function bwa(data: Data, period: string) {
  const year = period.slice(0, 4)
  const prev = String(+year - 1) + period.slice(4)
  const current = summarize(data.entries, period),
    prior = summarize(data.entries, prev)
  const yearly = summarize(
    data.entries.filter((e) => period.length === 4 || e.date.slice(0, 7) <= period),
    year,
  )
  const groups = [
    ...new Set([...yearly.rows, ...prior.rows].map((e) => e.kind + '|' + e.category)),
  ].sort((a, b) => a.localeCompare(b, 'de'))
  const totals = [current, prior, yearly]
  const make = (title: string, fn: (x: typeof current) => number, bold = false) => ({
    title,
    amounts: totals.map(fn),
    bold,
  })
  const items = (kind: string) =>
    groups
      .filter((s) => s.startsWith(kind + '|'))
      .map((s) =>
        make(s.slice(kind.length + 1), (t) =>
          t.rows.filter((e) => e.kind + '|' + e.category === s).reduce((a, e) => a + e.amount, 0),
        ),
      )
  const rows = [
    ...items('in'),
    make('Betriebseinnahmen', (s) => s.income, true),
    ...items('out'),
    make('Betriebsausgaben', (s) => s.cost, true),
    make('Vorläufiges Ergebnis', (s) => s.profit, true),
  ]
  const monthData = months.map((label, i) => ({
    label,
    ...summarize(data.entries, year + '-' + String(i + 1).padStart(2, '0')),
  }))
  const periodText = (p: string) => (p.length === 4 ? p : monthLabel(p))
  const columns = [
    periodText(period),
    periodText(prev),
    period.length === 4 ? 'Anteil am Umsatz' : 'Jan. bis ' + periodText(period),
  ]
  const amounts = (row: (typeof rows)[number]) => [
    money(row.amounts[0]),
    prior.rows.length ? money(row.amounts[1]) : '–',
    period.length === 4 ? percentage(row.amounts[0], current.income) : money(row.amounts[2]),
  ]
  const margins = totals.map((s) => percentage(s.profit, s.income))
  if (period.length === 4) margins[2] = '–'
  return {
    year,
    rows,
    amounts,
    monthData,
    current,
    prior,
    yearly,
    columns,
    margins,
    period: periodText(period),
  }
}
export function financeRows(data: Data, period: string, kind: 'bwa' | 'euer') {
  if (kind === 'bwa') {
    const b = bwa(data, period)
    return [
      ['Position', ...b.columns],
      ...b.rows.map((r) => [r.title, ...b.amounts(r)]),
      ['Umsatzrendite', ...b.margins],
      ['Monat ' + b.year, 'Einnahmen', 'Ausgaben', 'Ergebnis'],
      ...b.monthData.map((m) => [m.label, money(m.income), money(m.cost), money(m.profit)]),
    ]
  }
  const t = taxYear(data, period)
  return [
    ['Zeile', 'Kennzahl', 'Position', 'Betrag'],
    ...Object.entries(t.values).map(([k, v]) => [k, ...lines[+k], money(v)]),
    ['Datum', 'Beleg', 'Zuordnung', 'Betrag'],
    ...t.entries.flatMap((r) =>
      r.parts.map((a) => [
        dateDE(r.entry.date),
        data.receipts.find((f) => f.id === r.entry.receiptId)?.name || r.entry.partner,
        'Z. ' + a.line + ' · ' + a.title,
        money(a.amount),
      ]),
    ),
    ['Prüfpunkte'],
    ...t.issues.map((i) => [i]),
  ]
}
