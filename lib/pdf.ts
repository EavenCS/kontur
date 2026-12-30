import PDFDocument from 'pdfkit'
import path from 'node:path'
import {
  type Doc,
  type Data,
  type Config,
  report,
  balance,
  customerNumber,
  monthLabel,
  money,
  dateDE,
  fmt,
  line,
  totals,
  noteSmall,
} from './model'
import { readFile } from './storage'
import { bankLines } from './company'

const ink = '#1c253b',
  muted = '#505d73'
export function paper(c: Config, title: string, transfer = '', note = '') {
  const p = new PDFDocument({
    size: 'A4',
    margin: 0,
    autoFirstPage: false,
    info: { Title: title, Author: c.company || 'Kontur' },
  })
  const parts: Buffer[] = []
  const result = new Promise<Buffer>((resolve, reject) => {
    p.on('data', (v) => parts.push(v))
    p.on('end', () => resolve(Buffer.concat(parts)))
    p.on('error', reject)
  })
  for (const weight of [400, 700])
    p.registerFont(
      'f' + weight,
      path.join(
        process.cwd(),
        'node_modules/@fontsource/noto-sans/files/noto-sans-latin-' + weight + '-normal.woff',
      ),
    )
  let y = 0,
    page = 0
  function font(size: number, bold = false) {
    return p.font(bold ? 'f700' : 'f400').fontSize(size)
  }
  function put(
    value: string,
    x: number,
    top: number,
    w: number,
    size = 10,
    bold = false,
    color = ink,
    right = false,
  ) {
    const f = font(size, bold).fillColor(color)
    while (f.widthOfString(value) > w && size > 6) f.fontSize((size -= 0.25))
    f.text(value, x, top, {
      lineBreak: false,
      width: w,
      align: right ? 'right' : 'left',
      ellipsis: true,
      height: size * 1.55,
    })
  }
  function lines(value: string, w: number, size = 10, bold = false) {
    const f = font(size, bold),
      rows: string[] = []
    for (const raw of value.replace(/\r/g, '').split('\n')) {
      let s = ''
      for (const word of raw.split(/\s+/)) {
        if (s && f.widthOfString(s + ' ' + word) > w) {
          rows.push(s)
          s = ''
        }
        if (s) s += ' '
        for (const ch of word) {
          if (f.widthOfString(s + ch) > w) {
            rows.push(s)
            s = ''
          }
          s += ch
        }
      }
      rows.push(s)
    }
    return rows
  }
  function rule(top: number, color = '#dfe3e9') {
    p.rect(48, top, 499, 0.7).fill(color)
  }
  // Reserve the same space on every invoice page. Very long legacy notes stay in the body.
  const accountLines = transfer ? lines(transfer, 239, 8.5) : []
  const noteLines = note ? lines(note, 239, 8.5) : []
  const overflow = accountLines.length + noteLines.length > 12
  const paymentLines = overflow ? accountLines : [...accountLines, ...noteLines]
  const inFooter = paymentLines.length > 0
  const contactLines = inFooter
    ? [
        ...lines(c.company, 234, 8.5, true),
        ...[
          c.address,
          [c.email, c.phone].filter(Boolean).join('   ·   '),
          [
            c.taxNo && 'Steuernr. ' + c.taxNo,
            c.vatId && 'USt-IdNr. ' + c.vatId,
            c.small && c.kuId && 'KU-IdNr. ' + c.kuId,
          ]
            .filter(Boolean)
            .join('   ·   '),
        ]
          .filter(Boolean)
          .flatMap((s) => lines(s.replace(/\s*\n\s*/g, ', '), 234, 8.5)),
      ]
    : []
  const footerTop = inFooter ? 796 - 12 * Math.max(paymentLines.length + 1, contactLines.length) : 763
  function next() {
    p.addPage()
    page++
    if (c.layout === 'Klassisch') p.rect(48, 35, 499, 3).fill(c.color)
    const logo = c.logo
    if (logo && page === 1) p.image(readFile(logo), 48, 48, { fit: [120, 48] })
    put(
      c.company || 'Kontur',
      logo && page === 1 ? 184 : 48,
      52,
      logo && page === 1 ? 363 : 499,
      16,
      true,
      c.color,
      !!logo && page === 1,
    )
    rule(footerTop)
    if (inFooter) {
      const top = footerTop + 9
      contactLines.forEach((s, i) => put(s, 48, top + i * 12, 234, 8.5, i === 0, i === 0 ? ink : muted))
      put('Überweisung', 308, top, 175, 8.5, true, c.color)
      paymentLines.forEach((s, i) => put(s, 308, top + (i + 1) * 12, 239, 8.5, false, muted))
      put('Seite ' + page, 490, top, 57, 8, false, muted, true)
    } else {
      put(
        [c.company, c.address.replace(/\s*\n/g, ', ')].filter(Boolean).join('   ·   '),
        48,
        774,
        445,
        8,
        true,
        muted,
      )
      put([c.email, c.phone].filter(Boolean).join('   ·   '), 48, 787, 445, 8, false, muted)
      put(
        [
          c.taxNo && 'Steuernr. ' + c.taxNo,
          c.vatId && 'USt-IdNr. ' + c.vatId,
          c.small && c.kuId && 'KU-IdNr. ' + c.kuId,
        ]
          .filter(Boolean)
          .join('   ·   '),
        48,
        800,
        445,
        8,
        false,
        muted,
      )
      put('Seite ' + page, 490, 774, 57, 8, false, muted, true)
    }
    y = page === 1 ? 112 : 88
    if (page > 1) {
      put(title + '   /   Fortsetzung', 48, y, 499, 11, true)
      y += 32
    }
  }
  function space(h: number) {
    if (y + h > footerTop - 19) {
      next()
      return true
    }
    return false
  }
  function block(value: string, size = 10, bold = false, color = ink, w = 499) {
    if (!value) return
    for (const s of lines(value, w, size, bold)) {
      space(size * 1.6)
      put(s, 48, y, w, size, bold, color)
      y += size * 1.6
    }
    y += 9
  }
  next()
  return {
    p,
    paymentNote: overflow ? note : '',
    put,
    block,
    rule,
    lines,
    space,
    get y() {
      return y
    },
    set y(v: number) {
      y = v
    },
    finish() {
      p.end()
      return result
    },
  }
}
export async function renderDocument(d: Doc, cancel?: { date: string; reason: string }) {
  const c = d.snapshot.company,
    client = d.snapshot.customer,
    isOffer = d.kind === 'offer'
  const title = cancel
    ? 'Stornorechnung ST-' + d.number
    : (isOffer ? 'Angebot ' : 'Rechnung ') + (d.number || '· Entwurf')
  const withPayment = !isOffer && !cancel && c.showPayment !== false
  const t = paper(c, title, withPayment ? bankLines(c) : '', withPayment ? c.payment.trim() : ''),
    { put, block, lines, space, rule } = t
  const meta = [
    ['Kundennummer', customerNumber(client.number)],
    [
      isOffer ? 'Angebotsdatum' : cancel ? 'Stornodatum' : 'Rechnungsdatum',
      dateDE(cancel?.date || d.date),
    ],
  ]
  if (!isOffer) meta.push(['Leistungsdatum', dateDE(d.service)])
  if (!cancel) meta.push([isOffer ? 'Gültig bis' : 'Zahlbar bis', dateDE(d.due)])
  meta.forEach(([k, v], i) => {
    put(k, 355, 112 + i * 17, 100, 9, false, muted)
    put(v, 454, 112 + i * 17, 93, 9, true, ink, true)
  })
  block(client.name, 11, true, ink, 280)
  block(
    [client.contact, client.address, client.vatId && 'USt-IdNr. ' + client.vatId]
      .filter(Boolean)
      .join('\n'),
    10,
    false,
    ink,
    280,
  )
  t.y = Math.max(t.y + 18, 222)
  block(title, 19, true, c.color)
  block(
    cancel
      ? 'Storno zu Rechnung ' + d.number + ' vom ' + dateDE(d.date) + '. ' + cancel.reason
      : d.intro,
  )
  t.y += 9
  const sign = cancel ? -1 : 1
  function header() {
    space(64)
    t.p.rect(48, t.y, 499, 25).fill('#eff2f7')
    const cols = ['Leistung', 'Menge', 'Einzelpreis', 'Rabatt', d.small ? 'Betrag' : 'Netto']
    const xs = [55, 244, 326, 407, 460, 540]
    cols.forEach((v, i) =>
      put(v, xs[i], t.y + 6, xs[i + 1] - xs[i] - (i === 4 ? 0 : 6), 8.5, true, muted, i > 0),
    )
    t.y += 33
  }
  header()
  for (const item of d.items) {
    const desc = [
      ...(item.description ? lines(item.description, 181, 9) : []),
      ...(!d.small ? ['USt. ' + fmt(item.tax) + ' %'] : []),
    ]
    const name = lines(item.name, 181, 10, true)
    if (space(26 + Math.min(510, 15 * name.length + 14 * desc.length))) header()
    put(fmt(item.qty, 3) + ' ' + item.unit, 244, t.y, 76, 9, false, ink, true)
    put(money(item.price), 326, t.y, 75, 9, false, ink, true)
    put(fmt(item.discount) + ' %', 407, t.y, 47, 9, false, ink, true)
    put(money(sign * line(item)), 460, t.y, 80, 9, true, ink, true)
    for (const [i, s] of [...name, ...desc].entries()) {
      if (space(20)) header()
      const strong = i < name.length
      put(s, 55, t.y, 181, strong ? 10 : 9, strong, strong ? ink : muted)
      t.y += strong ? 15 : 14
    }
    t.y += 7
    rule(t.y)
    t.y += 9
  }
  const taxes = totals(d.items, d.small).taxes
  space(Math.min(520, 84 + taxes.length * 20))
  function row(label: string, n: number, bold = false) {
    space(23)
    put(label, 280, t.y, 135, bold ? 11 : 10, bold, bold ? c.color : muted)
    put(money(n * sign), 412, t.y, 128, bold ? 12 : 10, bold, bold ? c.color : ink, true)
    t.y += 21
  }
  if (!d.small) row('Nettobetrag', d.net)
  if (!d.small) for (const tax of taxes) row('Umsatzsteuer ' + fmt(tax.rate) + ' %', tax.vat)
  row('Gesamtbetrag', d.gross, true)
  t.y += 18
  if (d.small) block(noteSmall, 9, false, muted)
  if (!cancel) {
    block(d.closing)
    if (t.paymentNote) block(t.paymentNote, 10, false, muted)
  }
  return t.finish()
}
export function reportRows(data: Data, period: string) {
  const r = report(data, period)
  const name = period.length === 4 ? period : monthLabel(period)
  const euro = (n: number) =>
    fmt(n).includes(',') ? fmt(n).padEnd(fmt(n).indexOf(',') + 3, '0') : fmt(n) + ',00'
  return [
    ['Zeitraum', 'Einnahmen EUR', 'Ausgaben EUR', 'Gewinn EUR'],
    [name, euro(r.income), euro(r.cost), euro(r.profit)],
    ['Monatswerte ' + period.slice(0, 4), 'Einnahmen EUR', 'Ausgaben EUR', 'Gewinn EUR'],
    ...r.series.map((v) => [v.label, euro(v.income), euro(v.cost), euro(v.profit)]),
    ['Umsatz nach Kunden', 'EUR'],
    ...r.byCustomer.map(([k, v]) => [k, euro(v)]),
    ['Ausgaben nach Kategorien', 'EUR'],
    ...r.byCategory.map(([k, v]) => [k, euro(v)]),
    ['Offene Forderungen am ' + dateDE(data.today), 'Fällig am', 'Rest EUR'],
    ...r.open.map((d) => [
      d.number + ' · ' + d.snapshot.customer.name,
      dateDE(d.due),
      euro(balance(d, data.entries)),
    ]),
    ['Buchungen', 'Datum', 'Kategorie', 'EUR'],
    ...r.rows.map((e) => [
      e.description,
      dateDE(e.date),
      e.category,
      euro(e.kind === 'in' ? e.amount : -e.amount),
    ]),
  ]
}
export function reportPDF(data: Data, period: string) {
  const t = paper(data.config, 'Auswertung ' + period)
  t.block(
    'Auswertung · ' + (period.length === 4 ? period : monthLabel(period)),
    18,
    true,
    data.config.color,
  )
  t.block(
    data.config.small
      ? 'Vereinfachte Übersicht nach Zahlungsdatum. Ausgaben einschließlich gezahlter Umsatzsteuer, ohne Vorsteuerabzug.'
      : 'Vereinfachte Übersicht nach Zahlungsdatum, alle Beträge brutto.',
    9,
    false,
    muted,
  )
  let heading: string[] = []
  function draw(row: string[], repeat = false) {
    const head =
      /^(Zeitraum|Monatswerte |Umsatz nach Kunden|Ausgaben nach Kategorien|Offene Forderungen am |Buchungen)/.test(
        row[0],
      ) && row.at(-1)?.includes('EUR')
    const starts =
      row.length === 4
        ? [48, 239, 338, 445, 547]
        : row.length === 3
          ? [48, 326, 435, 547]
          : [48, 425, 547]
    const cells = row.map((v, i) => t.lines(v, starts[i + 1] - starts[i] - 6, 9, !!head))
    const height = Math.max(...cells.map((v) => v.length)) * 14 + 5
    if (head) heading = row
    if (!repeat && t.space(height + (head ? 36 : 0)) && !head && heading.length) draw(heading, true)
    if (head) t.y += 9
    cells.forEach((lines, i) =>
      lines.forEach((s, j) =>
        t.put(
          s,
          starts[i],
          t.y + 14 * j,
          starts[i + 1] - starts[i] - 6,
          9,
          !!head,
          head ? data.config.color : ink,
          i > 0,
        ),
      ),
    )
    t.y += height
    t.rule(t.y - 3)
  }
  for (const row of reportRows(data, period)) draw(row)
  return t.finish()
}
