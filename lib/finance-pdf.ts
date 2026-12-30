import fs from 'node:fs'
import path from 'node:path'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { type Data, money, dateDE } from './model'
import { check } from './storage'
import { bwa, financeRows, taxYear, templateYear } from './finance'
import { paper } from './pdf'

const muted = '#535d72',
  primary = '#5147ce',
  ink = '#192239'
export async function bwaPDF(data: Data, period: string) {
  const b = bwa(data, period)
  const p = paper(data.config, 'Betriebswirtschaftliche Auswertung')
  p.block('Betriebswirtschaftliche Auswertung', 17, true)
  p.block(b.period + '   ·   Zahlungsbasis in EUR   ·   Stand ' + dateDE(data.today), 10, false, muted)
  const x = [48, 220, 329, 439],
    w = [167, 101, 102, 108]
  function row(values: string[], bold = false, header = false) {
    p.space(21)
    if (header || bold) p.p.rect(48, p.y, 499, 20).fill(header ? '#eef0f6' : '#f6f5ff')
    values.forEach((v, i) =>
      p.put(
        v,
        x[i] + (i === 0 ? 5 : 0),
        p.y + 3,
        w[i] - 6,
        header ? 8 : 9,
        bold || header,
        header ? muted : bold ? primary : ink,
        i !== 0,
      ),
    )
    p.y += 20
  }
  row(['Position', ...b.columns], true, true)
  for (const line of b.rows) row([line.title, ...b.amounts(line)], line.bold)
  row(['Umsatzrendite', ...b.margins], true)
  p.y += 16
  p.space(285)
  row(['Monat ' + b.year, 'Einnahmen', 'Ausgaben', 'Ergebnis'], true, true)
  for (const m of b.monthData) row([m.label, money(m.income), money(m.cost), money(m.profit)])
  p.y += 14
  p.block(
    'Die Auswertung berücksichtigt gebuchte Zahlungen nach Zahlungsdatum. Offene Rechnungen sind nicht enthalten. Die Jahrestabelle zeigt alle erfassten Monate. Leere Zeiträume bedeuten, dass keine Buchungen vorliegen.',
    8,
    false,
    muted,
  )
  return p.finish()
}
export function csvReport(data: Data, period: string, kind: 'bwa' | 'euer') {
  const quote = (s: string) => {
    let v = s
      .replace(/\s*€$/, '')
      .replace(/^(-?[\d.]+),(\d\d)$/, (s, a, b) => a.replaceAll('.', '') + ',' + b)
    if (/^\s*[=+@-]/.test(v) && !/^-\d+,\d\d$/.test(v)) v = "'" + v
    return '"' + v.replaceAll('"', '""') + '"'
  }
  return Buffer.from(
    '\ufeff' +
      financeRows(data, period, kind)
        .map((row) => row.map(quote).join(';'))
        .join('\r\n'),
  )
}
async function schedule(data: Data, t: ReturnType<typeof taxYear>) {
  const p = paper(data.config, 'Anlage EÜR ' + t.year + ' · Entwurf')
  p.block('Anlage EÜR ' + t.year + ' · Arbeitsstand', 17, true)
  p.block(
    'Kontur   /   ' + dateDE(data.today) + '   /   Kleinunternehmen   /   Keine Übermittlung an ELSTER',
    9,
    false,
    muted,
  )
  const totals = [
    ['Einnahmen', t.income],
    ['Ausgaben', t.cost],
    ['Vorläufiger Gewinn', t.profit],
  ] as const
  p.p.rect(48, p.y, 499, 53).fill('#f3f3fd')
  totals.forEach(([s, n], i) => {
    p.put(s, 59 + i * 165, p.y + 6, 150, 9, false, muted)
    p.put(money(n), 59 + i * 165, p.y + 20, 150, 14, true, primary)
  })
  p.y += 61
  p.block('Vor der Abgabe prüfen', 11, true)
  for (const msg of t.issues) {
    p.block('•  ' + msg, 8.5, false, muted)
    p.y -= 5
  }
  p.space(70)
  p.block('Buchungen und Zuordnung zum Vordruck', 11, true)
  function header() {
    p.put('Zahlung', 48, p.y, 57, 8, true, muted)
    p.put('Beleg', 111, p.y, 68, 8, true, muted)
    p.put('Posten', 188, p.y, 215, 8, true, muted)
    p.put('Zeile', 410, p.y, 40, 8, true, muted)
    p.put('EUR', 454, p.y, 93, 8, true, muted, true)
    p.y += 17
  }
  header()
  for (const { entry, parts } of t.entries)
    for (const part of parts) {
      if (p.space(21)) header()
      p.rule(p.y)
      p.put(dateDE(entry.date), 48, p.y + 4, 58, 8)
      p.put(
        data.receipts.find((r) => r.id === entry.receiptId)?.name.replace(/_1\.pdf$/i, '') || '–',
        111,
        p.y + 4,
        70,
        8,
      )
      p.put(part.title, 188, p.y + 4, 214, 8)
      p.put(String(part.line), 410, p.y + 4, 40, 8)
      p.put(money(part.amount), 454, p.y + 4, 93, 8, true, ink, true)
      p.y += 16
    }
  p.y += 8
  if (t.assets.length) {
    p.space(65)
    p.block('Büroausstattung · Anlage AVEÜR', 10, true)
    for (const a of t.assets) {
      p.block(
        [
          dateDE(a.part.acquired),
          a.part.title,
          'Zugang und AfA ' + money(a.part.amount),
          'Rest 0,00 €',
        ].join('   ·   '),
        8,
        false,
        muted,
      )
      p.y -= 5
    }
  }
  p.block(
    t.profile.account === 'private'
      ? 'Privatkonto · Einnahmen als Entnahmen (107), Ausgaben als Einlagen (108). Ohne erneute Gewinnwirkung.'
      : 'Privatentnahmen und Einlagen gemäß Jahresangaben prüfen.',
    8,
    false,
    muted,
  )
  p.block(
    'BMF-Vordrucke vom 01.09.2026. Vollständige betriebliche Nutzung angenommen. Daten vor Abgabe in Mein ELSTER prüfen.',
    8,
    false,
    muted,
  )
  return p.finish()
}

export async function taxPDF(data: Data, year: string) {
  check(
    year === templateYear && data.config.small,
    'Dieser Vordruck ist für Kleinunternehmer im Jahr 2026 verfügbar.',
  )
  const t = taxYear(data, year)
  check(
    !t.entries.some((r) => r.entry.kind === 'in' && r.entry.vat),
    'Umsatzsteuerpflichtige Einnahmen bitte separat prüfen.',
  )
  const doc = await PDFDocument.load(fs.readFileSync(path.resolve('forms/2026.pdf')))
  const pages = doc.getPages()
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const blue = rgb(0.13, 0.19, 0.5)
  function print(page: number, text: string, x: number, top: number, size = 10, centered = true) {
    if (!text) return
    let value = text.normalize('NFC').replace(/[^\x20-\x7E\u00a0-\u00ff]/g, '?')
    const width = font.widthOfTextAtSize(value, size)
    pages[page].drawText(value, {
      x: x - (centered ? width / 2 : 0),
      y: pages[page].getHeight() - top - size * 0.34,
      size,
      font,
      color: blue,
    })
  }
  function boxes(page: number, v: string, x: number, y: number, n: number) {
    const chars = Array.from(v || '')
    check(
      chars.length <= n,
      'Ein Text ist für den amtlichen Vordruck zu lang. Bitte Jahresangaben prüfen.',
    )
    chars.forEach((c, j) => print(page, c, x + j * 14.25, y))
  }
  function amount(page: number, y: number, v: number | undefined) {
    if (v == null) return
    const digits = String(Math.abs(v)).padStart(3, '0')
    const values = (v < 0 ? '-' : '') + digits
    check(values.length <= 11, 'Betrag passt nicht in den Vordruck.')
    const xx = [405, 419.25, 433.5, 450, 464.25, 478.5, 495, 509.25, 523.5, 537.75, 552].slice(
      -values.length,
    )
    Array.from(values).forEach((ch, j) => print(page, ch, xx[j] - (page % 2 ? 22.5 : 0), y))
  }
  pages.forEach((_, i) => print(i, 'ENTWURF   /   KONTUR', 297, 833, 7))
  const p = t.profile,
    num = (p.taxNo || data.config.taxNo).replace(/[\s/-]/g, '')
  check(!num || /^\d{1,13}$/.test(num), 'Betriebssteuernummer im Jahresformular prüfen.')
  boxes(0, p.ownerLast, 67.5, 62.6, 25)
  boxes(0, p.ownerFirst, 67.5, 88.8, 25)
  boxes(0, num, 195.75, 109.1, 13)
  for (const i of [1, 2, 3]) print(i, p.taxNo || data.config.taxNo, i % 2 ? 171 : 195, 21, 9, false)
  const wid = p.wid?.replace(/^DE/, '') || ''
  boxes(0, wid.slice(0, 9), 352.5, 207.3, 9)
  boxes(0, wid.slice(10), 495, 207.3, 5)
  boxes(0, p.business, 224.25, 227.6, 24)
  boxes(0, p.form, 224.25, 247.8, 24)
  print(0, p.incomeType, 225.75, 272.6)
  print(0, p.ownerType, 225, 297.3)
  if (p.ended === '1' || p.ended === '2') print(0, p.ended, 377.25, 319.1)
  print(0, p.property, 509.25, 339.3)
  const v = t.values
  amount(0, 397.8, v[12])
  amount(0, 572.6, v[19])
  amount(0, 655.1, v[23])
  const expensePositions: Record<number, number> = {
    29: 61.8,
    30: 82.1,
    31: 102.3,
    34: 180.3,
    37: 242.6,
    40: 333.3,
    42: 374.6,
    44: 432.3,
    45: 452.6,
    46: 472.8,
    47: 493.1,
    48: 513.3,
    49: 534.3,
    50: 555.3,
    51: 575.6,
    52: 595.8,
    53: 616.1,
    54: 636.3,
    55: 656.6,
    61: 780.3,
  }
  for (const [code, y] of Object.entries(expensePositions)) amount(1, y, v[+code])
  amount(1, 802.1, t.cost)
  amount(2, 40.1, t.cost)
  amount(2, 392.6, t.cost)
  amount(2, 448.8, t.income)
  amount(2, 469.1, t.cost)
  amount(2, 738.3, t.profit)
  amount(3, 47.6, t.profit)
  amount(3, 94.8, v[93])
  amount(3, 215.6, v[96])
  amount(3, 260.6, v[98])
  amount(3, 623.6, v[107])
  amount(3, 643.8, v[108])
  boxes(4, p.ownerLast, 67.5, 62.6, 25)
  boxes(4, num, 181.5, 82.8, 13)
  boxes(4, wid.slice(0, 9), 210, 103.8, 9)
  boxes(4, wid.slice(10), 352.5, 103.8, 5)
  if (t.assets.length) {
    amount(6, 103.1, v[34])
    amount(6, 143.6, v[34])
    amount(6, 184.1, 0)
    amount(6, 409.1, v[34])
  }
  const cover = await PDFDocument.load(await schedule(data, t))
  const first = await doc.copyPages(cover, cover.getPageIndices())
  first.forEach((page, i) => doc.insertPage(i, page))
  doc.setTitle('Anlage EÜR und AVEÜR 2026 · Entwurf für ' + data.config.company)
  doc.setAuthor('Kontur · Vordrucke des Bundesministeriums der Finanzen')
  return Buffer.from(await doc.save())
}
