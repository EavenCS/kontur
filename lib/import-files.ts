import { fromBufferPromise } from 'yauzl'
import { crc32 } from 'node:zlib'
import { parse } from 'csv-parse/sync'
import { z } from 'zod'
import sharp from 'sharp'
import {
  fields,
  guess,
  normal,
  type Source,
  type Options,
  type ReviewRow,
  type Role,
} from './import-fields'
import { check, digest, Problem } from './storage'
const mb = 1024 ** 2
export const uploadLimit = 128 * mb
export const optionsSchema = z.object({
  archiveLoose: z.boolean().default(true),
  payments: z.boolean().default(false),
  receiptPayments: z.boolean().default(false),
  noPdf: z.boolean().default(false),
  mappings: z
    .array(
      z.object({
        role: z.enum(['skip', 'customers', 'invoices', 'receipts', 'settlements']),
        columns: z.record(z.string().max(20), z.int().min(0).max(199)),
      }),
    )
    .max(100)
    .default([]),
  token: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
})
export type Asset = { path: string; name: string; hash: string; bytes: Buffer; mime: string; role: Role }
export type RecordRow = { role: Role; source: string; data: Record<string, string>; invalid: boolean }
export function csvData(b: Buffer) {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    text = new TextDecoder('windows-1252').decode(b)
  }
  check(!text.includes('\0'), 'Ungültige CSV-Kodierung. Bitte als UTF-8 speichern.')
  text = text.replace(/^\uFEFF?sep=[,;\t]\r?\n/i, '').trim()
  if (!text) return []
  const line = text.split(/[\r\n]/, 1)[0].replace(/"(?:[^"]|"")*"/g, '')
  const count = (d: string) => line.split(d).length
  const delimiter = [';', ',', '\t'].sort((a, b) => count(b) - count(a))[0]
  const rows: string[][] = parse(text, {
    delimiter,
    bom: true,
    trim: true,
    skip_empty_lines: true,
    relax_column_count: true,
    max_record_size: 60000,
    to: 15002,
  })
  check(
    rows.length <= 15001 && rows.every((r) => r.length <= 200),
    'Tabelle zu groß. Bitte in kleinere CSV-Dateien aufteilen.',
  )
  return rows.map((row) => row.map((v) => v.trim())).filter((r) => r.some(Boolean))
}
export function detect(path: string, headers: string[]): Role {
  const file = normal(
    path
      .split('/')
      .pop()!
      .replace(/\.csv$/i, ''),
  )
  if (file === 'zahlungseingange') return 'settlements'
  if (
    /(position|zahlungen|payments|mahnung|lieferant|supplier|vendor|storno|gutschrift|angebote|buchung|umsatze|transaction|projekt|zeiten|artikel|leistung|accounting)/.test(
      file,
    )
  )
    return 'skip'
  if (/beleg|receipt|ausgaben|expense|eingangsrechnung|voucher/.test(file)) return 'receipts'
  if (/rechnungen|rechnung$|invoice/.test(file)) return 'invoices'
  if (/kunden|kunde$|customer|kontakt|contact|mandant/.test(file)) return 'customers'
  const h = headers.map(normal)
  if (h.some((x) => ['rechnungsnummer', 'rechnungsnr', 'invoicenumber'].includes(x))) return 'invoices'
  if (h.some((x) => ['belegnummer', 'belegnr', 'receiptnumber'].includes(x))) return 'receipts'
  if (
    h.some((x) => ['kundennummer', 'kundennr', 'customernumber'].includes(x)) &&
    guess(headers, 'customers').columns.name != null
  )
    return 'customers'
  return 'skip'
}
export async function collect(files: File[], opts: Options) {
  const tables: Source[] = [],
    records: RecordRow[] = [],
    assets: Asset[] = [],
    rows: ReviewRow[] = [],
    hashes: string[][] = []
  check(
    files.length && files.length <= 5000 && files.reduce((s, f) => s + f.size, 0) <= uploadLimit,
    'Bitte höchstens 128 MB auf einmal auswählen.',
  )
  check(
    !files.some((f) => /\.zip$/i.test(f.name)) || files.length === 1,
    'Bitte jede Jahres-ZIP einzeln auswählen.',
  )
  let unpacked = 0,
    csvSize = 0
  function select(path: string, size: number, loose = false) {
    check(
      path.length <= 700 && !/[\x00-\x1f\\]|(^|\/)\.\.(\/|$)|^\/|^[a-z]:/i.test(path),
      'Unzulässiger Dateipfad im Export.',
    )
    if (path.endsWith('/') || path.split('/').some((s) => s.startsWith('.') || s === '__MACOSX'))
      return false
    const folder = path.toLowerCase().split('/').slice(0, -1)
    const role: Role = folder.some((d) =>
      /^(belege?|receipts?|ausgaben|expenses|eingangsrechnungen|vouchers?|posteingang)$/.test(d),
    )
      ? 'receipts'
      : folder.some((d) => /^(rechnungen?|invoices?|ausgangsrechnungen)$/.test(d))
        ? 'invoices'
        : 'skip'
    const csv = /\.csv$/i.test(path)
    if (!csv && !loose && role === 'skip' && folder.length > 0) return false
    if (!csv && !loose && role === 'skip' && /briefpapier|logo|angebot|mahnung|lieferschein/i.test(path))
      return false
    if (!csv && !/\.(pdf|jpg|jpeg|png)$/i.test(path)) {
      if (role !== 'skip' || loose)
        rows.push({
          kind: role,
          state: 'check',
          source: path,
          label: path.split('/').pop()!,
          detail: 'Nicht unterstützt. Original separat aufbewahren.',
        })
      return false
    }
    if (!size || size > 12 * mb) {
      rows.push({
        kind: role,
        state: 'check',
        source: path,
        label: path.split('/').pop()!,
        detail: 'Datei leer oder größer als 12 MB.',
      })
      return false
    }
    unpacked += size
    if (csv) csvSize += size
    check(
      unpacked <= 240 * mb && csvSize <= 16 * mb,
      'Entpackter Export zu groß. Bitte in kleinere Pakete aufteilen.',
    )
    return { role, csv }
  }
  async function add(path: string, bytes: Buffer, type: { role: Role; csv: boolean }) {
    const name = path.split('/').pop()!,
      hash = digest(bytes)
    if (type.csv) {
      let all: string[][]
      try {
        all = csvData(bytes)
      } catch (e) {
        rows.push({
          kind: 'skip',
          state: 'check',
          source: path,
          label: name,
          detail:
            e instanceof Problem
              ? e.message
              : 'CSV nicht lesbar. Trennzeichen und Anführungszeichen prüfen.',
        })
        return
      }
      const [headers, ...raw] = all
      if (!headers) return
      check(
        headers.every((x) => x.length <= 180) && tables.length < 100,
        'Zu viele Tabellen oder zu lange Überschriften.',
      )
      const { role, columns } = opts.mappings[tables.length] ?? guess(headers, detect(path, headers))
      const keys = fields[role].filter((k) => Object.hasOwn(columns, k))
      const indexes = keys.map((k) => columns[k])
      check(
        new Set(indexes).size === indexes.length && indexes.every((i) => i < headers.length),
        'In ' + name + ' jede Spalte nur einmal zuordnen.',
      )
      tables.push({ path, headers, count: raw.length, columns, role })
      if (role === 'skip') return
      check(records.length + raw.length <= 15000, 'Maximal 15.000 Datensätze je Import.')
      raw.forEach((v, i) =>
        records.push({
          role,
          source: name + ' · Zeile ' + (i + 2),
          invalid: v.length !== headers.length,
          data: Object.fromEntries(keys.map((k) => [k, v[columns[k]] || ''])),
        }),
      )
      return
    }
    let mime = ''
    if (
      /\.pdf$/i.test(name) &&
      bytes.subarray(0, 5).toString() === '%PDF-' &&
      bytes.subarray(-4096).includes('%%EOF')
    )
      mime = 'application/pdf'
    if (/\.(jpeg|jpg|png)$/i.test(name)) {
      try {
        const img = await sharp(bytes, { limitInputPixels: 40000000 }).metadata()
        if (img.format === 'png' || img.format === 'jpeg') mime = 'image/' + img.format
      } catch {}
    }
    if (!mime) {
      rows.push({
        kind: type.role,
        state: 'check',
        label: name,
        source: path,
        detail: 'Original kann nicht gelesen werden.',
      })
      return
    }
    assets.push({ path, name, mime, role: type.role, bytes, hash })
  }
  for (const file of files) {
    const buffer = Buffer.from(await file.arrayBuffer())
    hashes.push([file.name, digest(buffer)])
    if (!/\.zip$/i.test(file.name)) {
      const type = select(file.name, file.size, true)
      if (type) await add(file.name, buffer, type)
      continue
    }
    try {
      const archive = await fromBufferPromise(buffer, {
        strictFileNames: true,
        validateEntrySizes: true,
      })
      try {
        check(archive.entryCount <= 5500, 'Höchstens 5.500 Einträge je ZIP-Datei.')
        for await (const entry of archive.eachEntry()) {
          const path = entry.fileName.normalize('NFC')
          const type = select(path, entry.uncompressedSize)
          if (!type) continue
          check(
            !entry.isEncrypted() && ((entry.externalFileAttributes >>> 16) & 0xf000) !== 0xa000,
            'Verschlüsselte Dateien und Verknüpfungen werden nicht unterstützt.',
          )
          const stream = await archive.openReadStreamPromise(entry)
          const parts: Buffer[] = []
          let size = 0
          for await (const chunk of stream) {
            size += chunk.length
            check(size <= entry.uncompressedSize, 'Ungültige Dateigröße.')
            parts.push(chunk)
          }
          const bytes = Buffer.concat(parts)
          check(
            size === entry.uncompressedSize && crc32(bytes) === entry.crc32,
            'Die ZIP-Prüfsumme ist ungültig. Bitte neu exportieren.',
          )
          await add(path, bytes, type)
        }
      } finally {
        archive.close()
      }
    } catch (e) {
      if (e instanceof Problem) throw e
      throw new Problem('ZIP nicht lesbar. Bitte den unverschlüsselten Jahres-Export auswählen.')
    }
  }
  check(
    !opts.mappings.length || opts.mappings.length === tables.length,
    'Die Dateien haben sich geändert. Bitte neu auswählen.',
  )
  check(
    tables.length || assets.length || rows.length,
    'Keine passenden Tabellen oder Originale gefunden.',
  )
  return { tables, records, assets, rows, hashes }
}
