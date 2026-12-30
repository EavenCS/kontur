import { z } from 'zod'
import sharp from 'sharp'
import {
  type Tx,
  check,
  now,
  id,
  day,
  required,
  short,
  price,
  tax,
  version,
  text,
  email,
  json,
  audit,
  saveFile,
  Problem,
  digest,
} from './storage'
import {
  type Config,
  type Doc,
  numberFor,
  totals,
  splitTax,
  today,
  containedTax,
  addDays,
  rates,
} from './model'
import { financeSave } from './finance-save'
import { assignment } from './finance'
import { renderDocument } from './pdf'
import { readConfig, compactCode, bankError } from './company'
const item = z.object({
  name: required,
  description: text,
  price,
  tax,
  unit: required.max(18),
  qty: z.int().min(1).max(999999999),
  discount: tax,
})
const docFields = z
  .object({
    kind: z.enum(['offer', 'invoice']),
    customerId: id,
    date: day,
    service: day,
    due: day,
    intro: text,
    closing: text,
    items: z.array(item).min(1),
    small: z.boolean(),
  })
  .refine((v) => v.due >= v.date, 'Das Fälligkeitsdatum liegt vor dem Dokumentdatum.')
const contact = {
  name: required,
  address: text.max(360),
  email,
  phone: short,
  vatId: short,
  contact: short,
  notes: text,
}
const prefix = z.string().regex(/^[A-Za-z0-9._/-]{0,16}(?:\{JJJJ\})?[A-Za-z0-9._/-]{0,16}$/)
const configFields = z.object({
  company: required,
  address: text.max(360),
  email,
  phone: short,
  taxNo: short,
  kuId: short.max(40).default(''),
  vatId: short,
  accountHolder: short.regex(/^[^\r\n]*$/),
  bank: short.regex(/^[^\r\n]*$/),
  iban: short.transform(compactCode),
  bic: short.transform(compactCode),
  showPayment: z.boolean(),
  onboardingStep: z.int().min(0).max(3),
  payment: text,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  layout: z.enum(['Klassisch', 'Minimal']),
  small: z.boolean(),
  rates: required,
  days: z.int().min(0).max(365),
  valid: z.int().min(0).max(365),
  invoicePrefix: prefix,
  offerPrefix: prefix,
  nextInvoice: z.int().min(1).max(999999999),
  nextOffer: z.int().min(1).max(999999999),
  invoiceIntro: text,
  invoiceClosing: text,
  offerIntro: text,
  offerClosing: text,
})
export async function upload(file: File, logo = false) {
  check(file.size > 0 && file.size <= (logo ? 3 : 12) * 1024 * 1024, 'Die Datei ist leer oder zu groß.')
  const b = Buffer.from(await file.arrayBuffer())
  const pdf = b.subarray(0, 5).toString() === '%PDF-' && b.subarray(-4096).includes('%%EOF')
  const png = b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
  const jpg = b.subarray(0, 3).toString('hex') === 'ffd8ff'
  check(
    png || jpg || (!logo && pdf),
    logo ? 'Bitte PNG oder JPG wählen.' : 'Bitte PDF, PNG oder JPG wählen.',
  )
  let bytes: Buffer = b
  if (!pdf) {
    try {
      const img = sharp(b, { limitInputPixels: 40000000 })
      await img.metadata()
      if (logo)
        bytes = await img
          .rotate()
          .resize(800, 400, { fit: 'inside', withoutEnlargement: true })
          .png()
          .toBuffer()
    } catch {
      throw new Problem('Dieses Bild lässt sich nicht lesen.')
    }
  }
  return {
    name: file.name.replace(/[\x00-\x1f/\\]/g, '_').slice(0, 200),
    mime: pdf ? 'application/pdf' : png ? 'image/png' : 'image/jpeg',
    hash: saveFile(bytes),
    size: bytes.length,
  }
}
export async function apply(tx: Tx, user: string, raw: unknown, file?: File): Promise<string> {
  const x = z.record(z.string(), z.unknown()).parse(raw)
  const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
  const config = readConfig(settings.data)
  const log = (action: string, ref: string, body: unknown = '') => audit(tx, user, action, ref, body)
  const key = x.id ? id.parse(x.id) : undefined
  const where = () => ({ id: id.parse(x.id), version: version.parse(x.version) })
  const saveConfig = (c: Config) =>
    tx.settings.update({
      where: { id: 1, version: settings.version },
      data: { data: json(c), version: { increment: 1 } },
    })
  async function number(kind: string, date: string) {
    const num = numberFor(config, kind, date)
    check(
      !(await tx.document.findUnique({ where: { number: num } })),
      'Dokumentnummer bereits vergeben. Bitte den Nummernkreis prüfen.',
    )
    if (kind === 'invoice') config.nextInvoice++
    else config.nextOffer++
    await saveConfig(config)
    return num
  }
  async function receipt(category: string) {
    check(file, 'Bitte eine Datei auswählen.')
    const data = await upload(file)
    check(
      !(await tx.receipt.findUnique({ where: { hash: data.hash } })),
      'Dieser Beleg ist bereits im Archiv. Bitte vorhandenen Beleg auswählen.',
    )
    const r = await tx.receipt.create({ data: { ...data, category, created: now() } })
    await log('Beleg hochgeladen', r.id, r.name)
    return r.id
  }
  switch (x.action) {
    case 'taxParts':
    case 'taxYear':
      return financeSave(tx, user, x)
    case 'config': {
      check(settings.version === x.version, 'Einstellungen wurden geändert. Bitte neu laden.')
      check(
        'showPayment' in x || !('showPayment' in JSON.parse(settings.data)),
        'Bitte Kontur neu laden und die Bankverbindung erneut prüfen.',
      )
      const data = configFields.parse('showPayment' in x ? x : readConfig(json(x)))
      const problem = bankError(data)
      check(!problem, problem)
      check(data.invoicePrefix !== data.offerPrefix, 'Bitte unterschiedliche Nummernkreise wählen.')
      check(
        rates({ ...data, logo: '' }).length === data.rates.split(/[,;]+/).length,
        'Steuersätze mit Komma trennen, z. B. 19, 7, 0. Für Nachkommastellen einen Punkt verwenden.',
      )
      const c = {
        ...data,
        logo: file ? (await upload(file, true)).hash : x.removeLogo ? '' : config.logo,
      }
      await saveConfig(c)
      await log('Einstellungen gespeichert', '', c)
      return ''
    }
    case 'customer': {
      const data = z.object(contact).parse(x)
      const customer = key
        ? await tx.customer.update({ where: where(), data: { ...data, version: { increment: 1 } } })
        : await tx.customer.create({
            data: {
              ...data,
              number:
                ((await tx.customer.aggregate({ _max: { number: true } }))._max.number ?? 1000) + 1,
              created: now(),
            },
          })
      await log(key ? 'Kunde geändert' : 'Kunde angelegt', customer.id, customer)
      return customer.id
    }
    case 'product': {
      const data = item.omit({ qty: true, discount: true }).parse(x)
      if (config.small) data.tax = 0
      const product = key
        ? await tx.product.update({ where: where(), data: { ...data, version: { increment: 1 } } })
        : await tx.product.create({ data })
      await log(key ? 'Produkt geändert' : 'Produkt angelegt', product.id, product)
      return product.id
    }
    case 'archiveCustomer':
    case 'archiveProduct': {
      const customer = x.action === 'archiveCustomer',
        archived = z.boolean().parse(x.archived)
      const args = { where: where(), data: { archived, version: { increment: 1 } } }
      if (customer) await tx.customer.update(args)
      else await tx.product.update(args)
      await log((customer ? 'Kunde' : 'Produkt') + (archived ? ' archiviert' : ' reaktiviert'), key!)
      return key!
    }
    case 'receipt':
      return receipt(required.parse(x.category))
    case 'category': {
      const r = await tx.receipt.update({
        where: { id: id.parse(key) },
        data: { category: required.parse(x.category) },
      })
      await log('Beleg kategorisiert', r.id, r.category)
      return r.id
    }
    case 'entry': {
      const data = z
        .object({
          date: day,
          kind: z.enum(['in', 'out']),
          description: required,
          amount: price.positive(),
          category: required,
          partner: short,
          tax,
        })
        .parse(x)
      if (config.small && data.kind === 'in') data.tax = 0
      check(data.date <= today(), 'Bitte nur bereits erfolgte Zahlungen erfassen.')
      const old = key
        ? await tx.entry.findUniqueOrThrow({
            where: { ...where(), documentId: null, kind: data.kind },
            include: { receipt: { select: { name: true } } },
          })
        : null
      if (x.replaceReceipt) {
        check(
          old && old.receiptId && old.kind === 'out' && old.receiptId === x.replaceReceipt,
          'Die Belegzuordnung hat sich geändert. Bitte die Ausgabe erneut öffnen.',
        )
        check(
          file || (x.receiptId && x.receiptId !== old.receiptId),
          'Bitte einen anderen Beleg auswählen.',
        )
        check(!file || !x.receiptId, 'Bitte nur eine Datei oder einen Archivbeleg auswählen.')
      }
      const receiptId = file ? await receipt(data.category) : x.receiptId ? id.parse(x.receiptId) : null
      if (receiptId)
        check(
          !(await tx.entry.findFirst({ where: { receiptId, ...(key ? { NOT: { id: key } } : {}) } })),
          'Der Beleg ist bereits verknüpft.',
        )
      const proofChanged = !!old && old.receiptId !== receiptId
      // Imported VAT can come from several items and differ from a flat-rate calculation.
      const unchangedTax = old && Number(old.amount) === data.amount && (old.tax ?? 0) === data.tax
      const body = {
        ...data,
        receiptId,
        ...(unchangedTax
          ? { tax: old.tax, vat: old.vat }
          : { vat: containedTax(data.amount, data.tax) }),
      }
      const entry = key
        ? await tx.entry.update({
            where: { ...where(), documentId: null, kind: data.kind },
            data: { ...body, version: { increment: 1 } },
          })
        : await tx.entry.create({ data: { ...body, created: now() } })
      if (old && proofChanged) {
        const linked = receiptId
          ? await tx.receipt.findUniqueOrThrow({ where: { id: receiptId }, select: { name: true } })
          : null
        await log(
          old.receiptId && receiptId
            ? 'Beleg ausgetauscht'
            : receiptId
              ? 'Beleg verknüpft'
              : 'Belegverknüpfung gelöst',
          entry.id,
          {
            previousReceipt: old.receipt?.name,
            previousReceiptId: old.receiptId,
            newReceipt: linked?.name,
            receiptId,
            version: entry.version,
          },
        )
        if (
          unchangedTax &&
          old.date === data.date &&
          old.description === data.description &&
          old.category === data.category &&
          old.partner === data.partner
        ) {
          const logEntry = await tx.audit.findFirst({
            where: { action: assignment, ref: entry.id },
            orderBy: { id: 'desc' },
          })
          if (logEntry) {
            const saved = JSON.parse(logEntry.details)
            if (saved.version === old.version)
              await log(assignment, entry.id, { ...saved, version: entry.version, review: true })
          }
        }
      }
      await log(
        (data.kind === 'in' ? 'Einnahme' : 'Ausgabe') + (key ? ' geändert' : ' erfasst'),
        entry.id,
        entry,
      )
      return entry.id
    }
    case 'document': {
      const v = docFields.parse(x),
        invoice = v.kind === 'invoice'
      const old = key
        ? await tx.document.findUniqueOrThrow({
            where: { ...where(), kind: v.kind, finalized: null, invoice: null },
          })
        : null
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: v.customerId } })
      check(
        !customer.archived || old?.customerId === customer.id,
        'Bitte einen aktiven Kunden auswählen.',
      )
      check(
        !config.small || v.small,
        'Die Kleinunternehmerregelung ist aktiv. Bitte lade den Editor neu.',
      )
      if (v.small) v.items = v.items.map((i) => ({ ...i, tax: 0 }))
      const { net, gross } = totals(v.items, v.small)
      check(
        gross > 0 && gross <= 99999999999,
        'Die Summe muss zwischen 0,01 € und 999.999.999,99 € liegen.',
      )
      const final = invoice && x.finalize === true
      if (final) {
        check(
          config.company && config.address,
          'Bitte zuerst Firma und Anschrift unter Einstellungen ergänzen.',
        )
        check(customer.address, 'Bitte zuerst die Anschrift des Kunden ergänzen.')
        if (v.small)
          check(
            config.taxNo || config.vatId || config.kuId,
            'Bitte unter Einstellungen → Unternehmen eine Steuernummer, USt-IdNr. oder Kleinunternehmer-Identifikationsnummer ergänzen.',
          )
      }
      if (!invoice || final) check(config.company, 'Bitte zuerst die Unternehmensdaten speichern.')
      const num = old?.number || (!invoice || final ? await number(v.kind, v.date) : null)
      const body = {
        ...v,
        items: json(v.items),
        net,
        gross,
        number: num,
        snapshot: json({ company: config, customer }),
        finalized: final ? now() : null,
      }
      const pdf = final
        ? saveFile(
            await renderDocument({
              ...body,
              items: v.items,
              snapshot: { company: config, customer },
            } as Doc),
          )
        : null
      const d = old
        ? await tx.document.update({
            where: { ...where(), finalized: null },
            data: { ...body, pdf, version: { increment: 1 } },
          })
        : await tx.document.create({ data: { ...body, pdf, created: now() } })
      await log(
        (invoice ? 'Rechnung' : 'Angebot') +
          (final ? ' festgeschrieben' : key ? ' geändert' : ' angelegt') +
          (num ? ' · ' + num : ''),
        d.id,
        d,
      )
      return d.id
    }
    case 'convert':
    case 'duplicate': {
      const convert = x.action === 'convert'
      const d = await tx.document.findUniqueOrThrow({ where: where() })
      check(!JSON.parse(d.snapshot).papierkram, 'Importierte Originale können nicht dupliziert werden.')
      if (convert)
        check(
          d.kind === 'offer' && !(await tx.document.findFirst({ where: { sourceId: d.id } })),
          'Dieses Angebot wurde bereits umgewandelt.',
        )
      const kind = convert ? 'invoice' : d.kind,
        date = today()
      const customer = await tx.customer.findUniqueOrThrow({
        where: { id: d.customerId, archived: false },
      })
      const copy = await tx.document.create({
        data: {
          kind,
          date,
          customerId: d.customerId,
          items: config.small
            ? json((JSON.parse(d.items) as Doc['items']).map((i) => ({ ...i, tax: 0 })))
            : d.items,
          net: d.net,
          gross: config.small ? d.net : d.gross,
          small: config.small || d.small,
          service: date,
          snapshot: json({ company: config, customer }),
          created: now(),
          due: addDays(date, kind === 'offer' ? config.valid : config.days),
          intro: convert ? config.invoiceIntro : d.intro,
          closing: convert ? config.invoiceClosing : d.closing,
          sourceId: convert ? d.id : null,
          number: kind === 'offer' ? await number(kind, date) : null,
        },
      })
      await log(convert ? 'Angebot in Rechnung umgewandelt' : 'Dokument dupliziert', copy.id, {
        von: d.id,
        nummer: d.number,
      })
      return copy.id
    }
    case 'payment':
    case 'cancel': {
      const doc = await tx.document.findUniqueOrThrow({
        where: { id: id.parse(key), kind: 'invoice', finalized: { not: null }, cancellation: null },
        include: { entries: true },
      })
      const snapshot = JSON.parse(doc.snapshot),
        partner = snapshot.customer.name
      check(
        !snapshot.papierkram || x.action === 'payment',
        'Importierte Originale lassen sich hier nicht stornieren.',
      )
      const gross = Number(doc.gross),
        paid = doc.entries.reduce((v, e) => v + Number(e.amount), snapshot.papierkram?.previous || 0)
      const date = x.action === 'cancel' ? today() : day.parse(x.date)
      check(date <= today(), 'Bitte ein Zahlungsdatum bis einschließlich heute wählen.')
      const base = {
        date,
        kind: 'in',
        partner,
        documentId: doc.id,
        created: now(),
        category: 'Rechnungen',
      }
      if (x.action === 'payment') {
        const amount = price.positive().parse(x.amount)
        check(amount <= gross - paid, 'Der Betrag übersteigt den offenen Restbetrag.')
        const entry = await tx.entry.create({
          data: {
            ...base,
            description: 'Rechnung ' + doc.number,
            amount,
            vat: splitTax(paid, amount, gross, Number(doc.net)),
          },
        })
        await log('Zahlung erfasst · ' + doc.number, doc.id, entry)
      } else {
        const reason = required.parse(x.reason)
        check(!paid || x.refunded === true, 'Bitte zuerst die Rückzahlung bestätigen.')
        const pdf = saveFile(
          await renderDocument(
            {
              ...doc,
              cancellation: null,
              net: Number(doc.net),
              gross,
              items: JSON.parse(doc.items),
              snapshot,
            } as Doc,
            { date, reason },
          ),
        )
        await tx.cancellation.create({ data: { documentId: doc.id, date, reason, pdf } })
        if (paid)
          await tx.entry.create({
            data: {
              ...base,
              description: 'Rückzahlung ' + doc.number,
              amount: -paid,
              vat: -doc.entries.reduce((v, e) => v + Number(e.vat), 0),
            },
          })
        await log('Rechnung storniert · ' + doc.number, doc.id, {
          date,
          reason,
          pdf,
          rueckzahlung: paid,
        })
      }
      return doc.id
    }
    default:
      throw new Problem('Unbekannte Aktion.')
  }
}
