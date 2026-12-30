import { z } from 'zod'
import { check, db, digest, now, saveFile, Problem, json, email, audit, type Tx } from './storage'
import { readConfig } from './company'
import { today, money, dateDE, type Customer } from './model'
import { normal, type Options, type Preview, type ReviewRow } from './import-fields'
import { collect, optionsSchema, uploadLimit, type Asset, type RecordRow } from './import-files'
import { createBackup } from '../scripts/backup.mjs'

const key = (s = '') => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
const leaf = (s: string) => s.replaceAll('\\', '/').split('/').pop()!
export function dateFrom(s = '') {
  if (!s) return ''
  const de = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?: \d{1,2}:\d\d(?::\d\d)?)?$/)
  const v = de
    ? [de[3], de[2].padStart(2, '0'), de[1].padStart(2, '0')].join('-')
    : s.replace(/^(\d{4}-\d\d-\d\d)[ T]\d\d:\d\d.*$/, '$1')
  check(z.iso.date().safeParse(v).success, 'Datum prüfen · ' + s.slice(0, 40))
  return v
}
export function cents(s = '') {
  const v = s.replace(/\s/g, '').replace(/^(EUR|€)|(EUR|€)$/gi, '')
  const simple = /^\d{1,9}([,.]\d{1,2})?$/.test(v)
  const de = /^\d{1,3}(\.\d{3}){1,2},\d\d?$/.test(v)
  const en = /^\d{1,3}(,\d{3}){1,2}\.\d\d?$/.test(v)
  check(simple || de || en, 'Betrag fehlt, ist negativ oder mehrdeutig · ' + s.slice(0, 40))
  const [whole, fraction = ''] = (de ? v.replaceAll('.', '') : en ? v.replaceAll(',', '') : v).split(
    /[.,]/,
  )
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}
function classify(v: Record<string, string>, total: number) {
  const status = normal(v.status || '')
  check(
    !/entwurf|draft|storno|storniert|cancell?ed|gutschrift|creditnote|abgebrochen|void|ausgebucht/.test(
      status,
    ),
    'Entwurf, Gutschrift oder Storno separat prüfen.',
  )
  const paid = [
    'ja',
    'paid',
    'bezahlt',
    'vollstandigbezahlt',
    'beglichen',
    'erledigt',
    'true',
    '1',
    'ausgeglichen',
    'vollstandigbeglichen',
  ].includes(status)
  const open = [
    'offen',
    'nichtbezahlt',
    'unbezahlt',
    'fallig',
    'uberfallig',
    'gemahnt',
    'versendet',
    'verschickt',
    'gestellt',
    'erstellt',
    'unpaid',
    'overdue',
    'open',
    'false',
    'nein',
    '0',
    'sent',
  ].includes(status)
  const partial = /teil|partial/.test(status)
  const rest = v.remaining ? cents(v.remaining) : null
  check(
    (rest == null || rest <= total) &&
      !(paid && rest) &&
      !(open && rest === 0) &&
      !(partial && (rest === null || rest === 0 || rest === total)),
    'Zahlungsstatus und Restbetrag prüfen.',
  )
  check(!status || paid || open || partial, 'Unbekannter Zahlungsstatus · ' + v.status.slice(0, 60))
  const paidOn = dateFrom(v.paid)
  const remain = rest ?? (paid ? 0 : open ? total : paidOn ? 0 : null)
  check(!paidOn || paidOn <= today(), 'Zahlungsdatum liegt in der Zukunft.')
  check(!paidOn || remain === 0, 'Zahlungsdatum bei nicht vollständig bezahlter Rechnung prüfen.')
  check(remain !== null, 'Zahlungsstatus oder offenen Betrag zuordnen.')
  return { remain, paidOn }
}
type SourceData = Awaited<ReturnType<typeof collect>>
type V = Record<string, string>
function matches(assets: Asset[], role: 'invoices' | 'receipts', v: V) {
  const list = assets.filter(
    (a) =>
      (a.role === role || a.role === 'skip') && (role !== 'invoices' || a.mime === 'application/pdf'),
  )
  if (v.file) {
    const file = key(v.file.replaceAll('\\', '/'))
    const paths = list.filter((a) => key(a.path) === file || key(a.path).endsWith('/' + file))
    return paths.length ? paths : list.filter((a) => key(a.name) === key(leaf(file)))
  }
  if (!v.number) return []
  const number = key(v.number).replaceAll('/', '-')
  const bare = (a: Asset) => key(a.name.replace(/\.[^.]+$/, ''))
  const exact = list.filter((a) => bare(a) === number)
  if (exact.length) return exact
  if (number.length < 3) return []
  const escaped = number.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/[-_ ]/g, '[-_ ]')
  const re = new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9])')
  return list.filter((a) => re.test(bare(a)))
}
const contactAction = 'Papierkram · Kunde'
const receiptAction = 'Papierkram · Beleg'
async function plan(
  tx: Tx,
  input: SourceData,
  options: Options,
  user: string,
  token: string,
  confirm?: string,
): Promise<Preview> {
  const { records, assets, tables, hashes, rows } = input
  const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
  const config = readConfig(settings.data)
  const customers = await tx.customer.findMany({ orderBy: { number: 'asc' } })
  const links = await tx.audit.findMany({
    where: { action: contactAction },
    select: { ref: true, details: true },
  })
  const docs = await tx.document.findMany({
    select: { number: true, pdf: true, date: true, customerId: true, gross: true },
  })
  const numbers = new Map(docs.filter((d) => d.number).map((d) => [key(d.number!), d]))
  const stored = await tx.receipt.findMany({
    select: { id: true, hash: true, entry: { select: { id: true } } },
  })
  const archiveByHash = new Map(stored.map((r) => [r.hash, r]))
  const used = new Set([...docs.map((d) => d.pdf), ...archiveByHash.keys()].filter(Boolean))
  const existing = options.receiptPayments
    ? await tx.entry.findMany({ select: { kind: true, amount: true, date: true } })
    : []
  const booked = new Set(existing.map((e) => [e.kind, e.date, e.amount].join('/')))
  const paymentsByRef = new Map<string, RecordRow[]>()
  const refCounts = new Map<string, number>()
  for (const r of records) {
    const ref = key(r.data.number)
    if (r.role === 'settlements') {
      if (!paymentsByRef.has(ref)) paymentsByRef.set(ref, [])
      paymentsByRef.get(ref)!.push(r)
    }
    if (r.role === 'receipts') refCounts.set(ref, (refCounts.get(ref) || 0) + 1)
  }
  const assigned = new Set<Asset>()
  const byId = new Map(customers.map((c) => [c.id, c]))
  const byRef = new Map<string, Customer>(),
    byName = new Map<string, Customer[]>()
  function index(c: Customer, ref = '') {
    if (ref) byRef.set(key(ref), c)
    const n = key(c.name)
    if (!byName.has(n)) byName.set(n, [])
    byName.get(n)!.push(c)
  }
  for (const c of customers) index(c)
  const refs = new Map<string, string>()
  for (const l of links) {
    const c = byId.get(l.ref),
      ref = JSON.parse(l.details).ref
    if (c && ref) {
      byRef.set(key(ref), c)
      refs.set(c.id, key(ref))
    }
  }
  const created = now(),
    newCustomers: { customer: Customer; ref: string }[] = []
  const invoices: {
    id: string
    customer: Customer
    number: string
    date: string
    due: string
    service: string
    gross: number
    net: number
    asset?: Asset
    paidOn: string
    previous: number
    book: boolean
    netKnown: boolean
  }[] = []
  const receipts: { asset: Asset; category: string; details: V }[] = []
  type Linked = {
    kind: 'in' | 'out'
    date: string
    category: string
    description: string
    partner: string
    amount: number
    vat: number
  }
  const linksToBook = new Map<string, { entry: Linked; number: string; source: string }>()
  let cost = 0,
    expenses = 0
  const attach: { id: string; ref: string }[] = []
  let nextCustomer = customers.at(-1)?.number ?? 1000
  let next = config.nextInvoice,
    income = 0,
    payments = 0,
    open = 0
  const prefix = key(config.invoicePrefix.replaceAll('{JJJJ}', today().slice(0, 4)))
  function row(r: RecordRow, state: ReviewRow['state'], label: string, detail: string) {
    rows.push({ kind: r.role, state, label: label.slice(0, 210), detail, source: r.source })
  }
  function contact(v: V, r: RecordRow, invoice = false) {
    const person = [v.first, v.last].filter(Boolean).join(' ')
    const name = v.name || person,
      ref = v.ref || ''
    const addr = [
      v.address || [v.street, v.house].filter(Boolean).join(' '),
      [v.zip, v.city].filter(Boolean).join(' '),
      v.country,
    ]
      .filter(Boolean)
      .join('\n')
    check(
      (name || ref) && (!name || name.length <= 120) && ref.length <= 120,
      'Name oder Kundennummer fehlt oder ist zu lang.',
    )
    let c = ref ? byRef.get(key(ref)) : undefined
    const named = byName.get(key(name)) || []
    if (c && name)
      check(key(c.name) === key(name), 'Kundennummer gehört bereits zu ' + c.name + '. Bitte prüfen.')
    if (!c && named.length) {
      const possible = named.filter(
        (x) =>
          (!ref || !refs.has(x.id) || refs.get(x.id) === key(ref)) &&
          (!v.email || !x.email || key(x.email) === key(v.email)) &&
          (!addr || !x.address || key(x.address) === key(addr)),
      )
      check(
        possible.length === 1,
        'Gleichnamige Kunden oder abweichende Kontaktdaten. Zuordnung prüfen.',
      )
      c = possible[0]
    }
    if (c) {
      if (ref && !refs.has(c.id)) {
        refs.set(c.id, key(ref))
        byRef.set(key(ref), c)
        attach.push({ id: c.id, ref })
      }
      if (!invoice) row(r, 'skip', c.name, 'Kunde vorhanden · Stammdaten bleiben unverändert.')
      return c
    }
    check(name, 'Kunde nicht gefunden. Bitte Namen oder passende Kundentabelle ergänzen.')
    const notes = [ref ? 'Papierkram · ' + ref : '', v.notes].filter(Boolean).join('\n')
    const contact = v.contact || (v.name ? person : '')
    check(
      email.safeParse(v.email || '').success &&
        addr.length <= 360 &&
        notes.length <= 3000 &&
        [contact, v.phone, v.vatId].every((s) => !s || s.length <= 120),
      'E-Mail oder Länge der Kontaktdaten prüfen.',
    )
    const number = ++nextCustomer
    c = {
      id: 'pk' + digest(json([number, name, ref])).slice(0, 30),
      number,
      name,
      address: addr,
      contact,
      phone: v.phone || '',
      email: v.email || '',
      vatId: v.vatId || '',
      notes,
      archived: false,
      version: 1,
      created,
    }
    index(c, ref)
    if (ref) refs.set(c.id, key(ref))
    newCustomers.push({ customer: c, ref })
    row(
      { ...r, role: 'customers' },
      'ready',
      name,
      [ref, invoice ? 'Aus Rechnung ergänzt' : v.email || addr || 'Kundenstamm']
        .filter(Boolean)
        .join(' · '),
    )
    return c
  }
  function linkPayment(asset: Asset, v: V, source: string) {
    const ref = key(v.number)
    const match = paymentsByRef.get(ref)
    check(
      config.small &&
        ref &&
        refCounts.get(ref) === 1 &&
        match?.length === 1 &&
        !match[0].invalid &&
        !match[0].data.invoiceRef,
      'Für diesen Beleg fehlt eine eindeutige eigene Zahlung.',
    )
    const link = match[0].data
    const signed = (s = '') => (s.startsWith('-') ? -cents(s.slice(1)) : cents(s))
    const date = dateFrom(v.paid),
      value = signed(v.gross)
    check(
      date && date <= today() && date === dateFrom(link.date) && value && value === signed(link.gross),
      'Datum oder Betrag stimmen nicht mit der Zahlung überein.',
    )
    check(
      v.share && cents(v.share) === 0 && (!v.currency || /^(eur|€|euro)$/i.test(v.currency)),
      'Privatanteil oder Währung prüfen.',
    )
    const kind = value > 0 ? 'in' : 'out'
    const amount = Math.abs(value),
      vat = v.vat ? Math.abs(signed(v.vat)) : 0
    check(vat <= amount && (kind === 'out' || (v.vat && vat === 0)), 'Umsatzsteuer prüfen.')
    check(
      !booked.has([kind, date, amount].join('/')) &&
        !linksToBook.has(asset.hash) &&
        (!used.has(asset.hash) || archiveByHash.has(asset.hash)) &&
        !docs.some((d) => d.pdf === asset.hash),
      'Mögliche Doppelbuchung. Original und Zahlungen abgleichen.',
    )
    if (kind === 'in') {
      check(
        !numbers.has(key(v.title)) &&
          ![...numbers.values()].some(
            (d) => Number(d.gross) === amount && d.date === dateFrom(v.date),
          ) &&
          !invoices.some((i) => i.paidOn === date && i.gross === amount),
        'Mögliche Überschneidung mit einer Rechnung.',
      )
    }
    const category = v.category || 'Papierkram',
      description = v.title || v.number
    const partner = kind === 'out' ? v.partner || '' : ''
    check(description.length <= 120 && partner.length <= 120, 'Bezeichnung oder Partner zu lang.')
    linksToBook.set(asset.hash, {
      entry: { kind, amount, vat, date, description, partner, category },
      number: v.number,
      source: match[0].source,
    })
    if (kind === 'in') {
      payments++
      income += amount
    } else {
      expenses++
      cost += amount
    }
    if (!archiveByHash.has(asset.hash)) {
      used.add(asset.hash)
      receipts.push({ asset, category, details: v })
    }
    rows.push({
      kind: 'receipts',
      state: 'ready',
      label: asset.name,
      source,
      detail: [
        kind === 'in' ? 'Einnahme' : 'Ausgabe',
        money(amount),
        dateDE(date),
        description,
        category,
        archiveByHash.has(asset.hash) ? 'Archiv verknüpfen' : 'Original archivieren',
      ].join(' · '),
    })
  }
  function archive(asset: Asset, v: V = {}, source = asset.path) {
    const category = v.category || 'Papierkram'
    assigned.add(asset)
    const duplicate = used.has(asset.hash)
    rows.push({
      kind: 'receipts',
      state: duplicate ? 'skip' : 'ready',
      label: asset.name,
      source,
      detail: duplicate
        ? 'Datei bereits vorhanden.'
        : [category, v.partner, v.gross, 'Ohne Buchung'].filter(Boolean).join(' · '),
    })
    if (!duplicate) {
      used.add(asset.hash)
      receipts.push({ asset, category, details: v })
    }
  }
  const blockedRefs = new Set<string>()
  for (const role of ['customers', 'invoices', 'receipts']) {
    for (const r of records.filter((r) => r.role === role)) {
      const v = r.data
      try {
        check(!r.invalid, 'Spaltenzahl weicht von der Kopfzeile ab.')
        check(
          Object.values(v).every((s) => s.length <= 3000),
          'Ein Feld enthält zu viele Zeichen.',
        )
        if (role === 'customers') {
          contact(v, r)
          continue
        }
        const found = matches(assets, role === 'invoices' ? 'invoices' : 'receipts', v)
        if (role === 'receipts') {
          check(
            found.length === 1,
            found.length
              ? 'Mehrere passende Belege. Dateinamen zuordnen.'
              : 'Original fehlt. Dateiname oder Belegnummer prüfen.',
          )
          check((v.category || '').length <= 120, 'Kategorie zu lang.')
          const asset = found[0],
            status = normal(v.status || '')
          assigned.add(asset)
          if (/^(cancell?ed|storno|storniert|void)$/.test(status)) {
            row(r, 'check', v.number || asset.name, 'Stornierter Beleg bleibt außen vor.')
            continue
          }
          if (
            options.receiptPayments &&
            ['paid', 'bezahlt'].includes(status) &&
            !archiveByHash.get(asset.hash)?.entry
          )
            linkPayment(asset, v, r.source)
          else archive(asset, v, r.source)
          continue
        }
        check(
          v.number && v.number.length <= 100 && !/[\x00-\x1f]/.test(v.number),
          'Eindeutige Rechnungsnummer fehlt oder ist ungültig.',
        )
        const number = v.number,
          numberKey = key(number)
        const existing = numbers.get(numberKey)
        if (existing) {
          const differs =
            (v.date && dateFrom(v.date) !== existing.date) ||
            (v.gross && BigInt(cents(v.gross)) !== existing.gross) ||
            (existing.pdf && found.length === 1 && found[0].hash !== existing.pdf)
          row(
            r,
            differs ? 'check' : 'skip',
            number,
            differs
              ? 'Nummer vorhanden, abweichende Daten. Kein Überschreiben.'
              : 'Rechnungsnummer bereits vorhanden.',
          )
          if (found.length === 1 && existing.pdf === found[0].hash) assigned.add(found[0])
          continue
        }
        check(
          !v.currency || ['EUR', '€', 'EURO'].includes(v.currency.toUpperCase()),
          'Nur EUR-Rechnungen möglich.',
        )
        const date = dateFrom(v.date),
          due = dateFrom(v.due),
          service = dateFrom(v.service)
        check(date && date <= today() && (!due || due >= date), 'Rechnungsdatum oder Fälligkeit prüfen.')
        const gross = cents(v.gross),
          net = v.net ? cents(v.net) : gross
        check(net > 0 && net <= gross, 'Netto- und Gesamtbetrag prüfen.')
        const { remain, paidOn } = classify(v, gross)
        check(!remain || v.net || config.small, 'Für offene Rechnungen bitte den Nettobetrag zuordnen.')
        check(found.length <= 1, 'Mehrere passende PDFs. Bitte Dateiname eindeutig zuordnen.')
        const asset = found[0]
        check(
          asset || options.noPdf,
          'Original-PDF fehlt. Dateiname prüfen oder Übernahme ohne PDF erlauben.',
        )
        check(!asset || !used.has(asset.hash), 'PDF ist bereits einem anderen Vorgang zugeordnet.')
        check(!v.ref || !blockedRefs.has(key(v.ref)), 'Bitte zuerst den zugehörigen Kundensatz prüfen.')
        const customer = contact({ ref: v.ref, name: v.name }, r, true)
        const book = !!(options.payments && paidOn && !remain && (v.net || config.small))
        if (book) {
          payments++
          income += gross
        }
        open += remain
        const previous = book ? 0 : gross - remain
        invoices.push({
          id: 'pk' + digest(numberKey).slice(0, 32),
          customer,
          number,
          date,
          due,
          service,
          gross,
          net,
          asset,
          previous,
          paidOn,
          book,
          netKnown: !!v.net,
        })
        numbers.set(numberKey, {
          number,
          date,
          customerId: customer.id,
          gross: BigInt(gross),
          pdf: asset?.hash || null,
        })
        if (asset) {
          used.add(asset.hash)
          assigned.add(asset)
        }
        const seq = numberKey.slice(prefix.length)
        if (numberKey.startsWith(prefix) && /^\d{1,8}$/.test(seq)) next = Math.max(next, Number(seq) + 1)
        const note = book
          ? 'Einnahme am ' + dateDE(paidOn)
          : !remain
            ? 'Bezahlt · keine Buchung'
            : (remain !== gross ? 'Rest ' + money(remain) : 'Offen') + (!due ? ' · ohne Frist' : '')
        row(
          r,
          'ready',
          number + ' · ' + customer.name,
          [
            dateDE(date),
            money(gross),
            note,
            asset?.name || 'Ohne PDF',
            !v.net ? (config.small ? 'Netto = Gesamt angenommen' : 'Nettobetrag fehlt') : '',
          ]
            .filter(Boolean)
            .join(' · '),
        )
      } catch (e) {
        if (!(e instanceof Problem)) throw e
        if (role === 'customers' && v.ref) blockedRefs.add(key(v.ref))
        row(r, 'check', v.number || v.name || v.file || v.ref || 'Datensatz', e.message)
      }
    }
  }
  for (const a of assets) {
    if (assigned.has(a)) continue
    if (
      a.role === 'receipts' ||
      (a.role === 'skip' &&
        !tables.some((t) => t.role === 'invoices') &&
        !hashes.some(([path]) => /\.zip$/i.test(path)))
    ) {
      if (options.archiveLoose !== false) archive(a)
      else
        rows.push({
          kind: 'receipts',
          state: 'check',
          source: a.path,
          label: a.name,
          detail: 'Ohne Zuordnung ausgelassen.',
        })
    } else
      rows.push({
        kind: a.role,
        state: 'check',
        source: a.path,
        label: a.name,
        detail: 'Keine eindeutige Zuordnung. Datei bleibt außen vor.',
      })
  }
  const fingerprint = digest(
    json([
      token,
      hashes,
      tables,
      options.payments,
      options.receiptPayments,
      Array.from(linksToBook.entries()),
      options.noPdf,
      options.archiveLoose,
      settings.version,
      rows,
      attach,
      next,
      invoices.map((i) => [i.customer.id, i.previous, i.asset?.hash]),
      newCustomers.map((n) => n.customer.id),
    ]),
  )
  const preview: Preview = {
    tables,
    rows,
    token: fingerprint,
    next,
    payments,
    income,
    open,
    expenses,
    cost,
  }
  if (!confirm) return preview
  check(fingerprint === confirm, 'Die Daten haben sich geändert. Bitte die Vorschau neu erstellen.')
  check(
    newCustomers.length + invoices.length + receipts.length + linksToBook.size,
    'Keine neuen Daten zur Übernahme.',
  )
  try {
    preview.backup = createBackup('manuell')
    check(preview.backup, 'Sicherung fehlgeschlagen.')
  } catch {
    throw new Problem(
      'Die Sicherung vor dem Import ist fehlgeschlagen. Speicherplatz und Dateien prüfen.',
    )
  }
  for (const { customer, ref } of newCustomers) {
    await tx.customer.create({ data: customer })
    await audit(tx, user, contactAction, customer.id, { ref, name: customer.name })
  }
  for (const link of attach) await audit(tx, user, contactAction, link.id, { ref: link.ref })
  for (const i of invoices) {
    const {
      id,
      customer,
      number,
      gross,
      net,
      date,
      due,
      service,
      asset,
      book,
      previous,
      paidOn,
      netKnown,
    } = i
    const pdf = asset ? saveFile(asset.bytes) : null
    const papierkram = {
      previous,
      paidOn,
      source: asset?.name || '',
      netKnown,
      assumeSmall: !netKnown && config.small,
    }
    await tx.document.create({
      data: {
        id,
        kind: 'invoice',
        customerId: customer.id,
        number,
        date,
        due,
        service,
        net,
        gross,
        intro: '',
        closing: '',
        items: '[]',
        small: config.small && net === gross,
        pdf,
        finalized: created,
        created,
        snapshot: json({ company: config, customer, papierkram }),
      },
    })
    if (book)
      await tx.entry.create({
        data: {
          kind: 'in',
          date: paidOn,
          category: 'Rechnungen',
          description: 'Rechnung ' + number,
          partner: customer.name,
          amount: gross,
          vat: gross - net,
          documentId: id,
          created,
        },
      })
    await audit(tx, user, 'Papierkram · Rechnung · ' + number, id, {
      pdf,
      date,
      gross,
      previous,
      book,
      paidOn,
    })
  }
  const ids = new Map(stored.map((r) => [r.hash, r.id]))
  for (const { asset, category, details } of receipts) {
    const receipt = await tx.receipt.create({
      data: {
        hash: saveFile(asset.bytes),
        mime: asset.mime,
        category,
        name: asset.name.slice(0, 200),
        size: asset.bytes.length,
        created,
      },
    })
    ids.set(asset.hash, receipt.id)
    await audit(tx, user, receiptAction, receipt.id, { ...details, original: asset.name })
  }
  for (const [hash, { entry, source, number }] of linksToBook) {
    const receiptId = ids.get(hash)
    check(receiptId, 'Original fehlt.')
    const payment = await tx.entry.create({ data: { ...entry, receiptId, created } })
    await audit(tx, user, 'Papierkram · Belegzahlung', payment.id, {
      ...entry,
      receiptId,
      source,
      number,
    })
  }
  if (next !== config.nextInvoice)
    await tx.settings.update({
      where: { id: 1, version: settings.version },
      data: { data: json({ ...config, nextInvoice: next }), version: { increment: 1 } },
    })
  await audit(tx, user, 'Papierkram · Import abgeschlossen', '', {
    kunden: newCustomers.length,
    rechnungen: invoices.length,
    belege: receipts.length,
    zahlungen: payments + expenses,
    sicherung: preview.backup,
  })
  return preview
}
let active = false
export async function paperImport(req: Request, key: string, user: string, token: string) {
  check(key === 'preview' || key === 'commit', 'Ungültiger Importvorgang.')
  const length = Number(req.headers.get('content-length'))
  check(
    length > 0 && length <= uploadLimit + 1024 * 1024,
    'Bitte in Paketen von höchstens 128 MB importieren.',
  )
  check(!active, 'Ein Import läuft bereits. Bitte kurz warten.')
  active = true
  try {
    const form = await req.formData()
    const files = form.getAll('files').filter((f): f is File => f instanceof File)
    const raw = String(form.get('options') || '{}')
    check(raw.length < 100000, 'Spaltenzuordnung zu groß.')
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Problem('Ungültige Spaltenzuordnung.')
    }
    const opts = optionsSchema.parse(parsed)
    const commit = key === 'commit'
    check(!commit || opts.token, 'Erst die Vorschau prüfen.')
    const input = await collect(files, opts)
    return await db.$transaction(
      async (tx) => {
        const session = await tx.session.findUnique({ where: { token } })
        check(session && session.expires > now(), 'Bitte erneut anmelden.')
        return plan(tx, input, opts, user, token, commit ? opts.token : undefined)
      },
      { timeout: 120000 },
    )
  } finally {
    active = false
  }
}
