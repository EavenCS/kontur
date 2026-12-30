'use client'
import { createContext, useContext, useState, type ReactNode, type FormEvent } from 'react'
import {
  Search,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  UploadCloud,
  FileText,
  Check,
  Plus,
  ChevronLeft,
  CalendarDays,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react'
import { Button } from './ui/button'
import {
  type Data,
  type Entry,
  type Doc,
  dateDE,
  money,
  periodOffset,
  monthLabel,
  months,
  fmt,
  rates,
} from '@/lib/model'
export { Button }
export type Modal = {
  name: string
  id?: string
  kind?: string
  receipt?: string
  replacing?: boolean
  after?: (id: string) => void
}
export type State = {
  data: Data
  refresh: () => Promise<void>
  busy: boolean
  error: string
  open: (m: Modal | null) => void
  run: (body: unknown, success: string, file?: File, path?: string) => Promise<{ id: string } | null>
  period: string
  setPeriod: (s: string) => void
  setError: (s: string) => void
}
export const Context = createContext<State>(null!)
export const useApp = () => useContext(Context)
export const go = (s: string) => {
  location.hash = s
}
export const docLink = (kind: string, id: string) =>
  (kind === 'offer' ? 'angebote/' : 'rechnungen/') + id
export const entryLink = (e: Entry) => (e.kind === 'in' ? 'einnahmen' : 'ausgaben')
export const sizeText = (n: number) =>
  n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB'
export const timeText = (s: string) =>
  new Date(s).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
export function Page({
  title,
  back,
  actions,
  children,
}: {
  title: string
  back?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <header className="page-head">
        <div className="flex items-center gap-2">
          {back && (
            <Button asChild size="icon" variant="outline">
              <a aria-label="Zurück" href={'#' + back}>
                <ArrowLeft />
              </a>
            </Button>
          )}
          <h1>{title}</h1>
        </div>
        <div className="actions">{actions}</div>
      </header>
      {children}
    </>
  )
}
export function SearchBox({
  value,
  onChange,
  hint = 'Suchen …',
}: {
  value: string
  onChange: (s: string) => void
  hint?: string
}) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        aria-label="Suchen"
        type="search"
        placeholder={hint}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
export function Field({
  label,
  children,
  wide = false,
}: {
  label: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <label className={'field' + (wide ? ' wide' : '')}>
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {children}
      {action}
    </div>
  )
}
export function Submit({ children, disabled = false }: { children: ReactNode; disabled?: boolean }) {
  const { busy } = useApp()
  return (
    <div className="form-end">
      <Button type="submit" disabled={busy || disabled}>
        {busy ? 'Speichern …' : children}
      </Button>
    </div>
  )
}
export function Badge({ value }: { value: string }) {
  const type = ['Bezahlt', 'Gültig', 'Aktiv', 'Umgewandelt'].includes(value)
    ? 'good'
    : value === 'Überfällig'
      ? 'bad'
      : ['Teilweise bezahlt', 'Offen'].includes(value)
        ? 'due'
        : 'neutral'
  return <span className={'badge ' + type}>{value}</span>
}
export function Period() {
  const { period, setPeriod, data } = useApp()
  const years = [
    ...new Set([
      +data.today.slice(0, 4),
      ...data.entries.map((e) => +e.date.slice(0, 4)),
      +period.slice(0, 4),
      +data.today.slice(0, 4) - 1,
    ]),
  ].sort((a, b) => b - a)
  return (
    <div className="period">
      <button aria-label="Vorheriger Zeitraum" onClick={() => setPeriod(periodOffset(period, -1))}>
        <ChevronLeft />
      </button>
      <label>
        <CalendarDays />
        {period.length === 4 ? period : monthLabel(period)}
        <ChevronDown size={14} />
        <select aria-label="Zeitraum" value={period} onChange={(e) => setPeriod(e.target.value)}>
          {years.map((year) => (
            <optgroup key={year} label={String(year)}>
              <option value={year}>Gesamtes Jahr {year}</option>
              {months.map((m, i) => (
                <option key={m} value={year + '-' + String(i + 1).padStart(2, '0')}>
                  {m} {year}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <button aria-label="Nächster Zeitraum" onClick={() => setPeriod(periodOffset(period, 1))}>
        <ChevronRight />
      </button>
    </div>
  )
}
export function Tax({
  value,
  onChange,
  disabled = false,
}: {
  value: number
  onChange: (n: number) => void
  disabled?: boolean
}) {
  const { data } = useApp()
  return (
    <select
      disabled={disabled}
      aria-label="Umsatzsteuer"
      value={disabled ? 0 : value}
      onChange={(e) => onChange(+e.target.value)}
    >
      {[...new Set([...rates(data.config), 0, value])].map((t) => (
        <option key={t} value={t}>
          {fmt(t)} %
        </option>
      ))}
    </select>
  )
}
export function Drop({
  file,
  setFile,
  logo = false,
}: {
  file?: File
  setFile: (f?: File) => void
  logo?: boolean
}) {
  const [active, set] = useState(false)
  return (
    <label
      className={'drop ' + (active ? 'active' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        set(true)
      }}
      onDragLeave={() => set(false)}
      onDrop={(e) => {
        e.preventDefault()
        set(false)
        setFile(e.dataTransfer.files[0])
      }}
    >
      {file ? <FileText /> : <UploadCloud />}
      <span>
        <b>{file?.name || 'Datei auswählen oder hier ablegen'}</b>
        <small>{logo ? 'JPG oder PNG bis 3 MB' : 'PDF, JPG oder PNG bis 12 MB'}</small>
      </span>
      <input
        aria-label={logo ? 'Logo hochladen' : 'Datei hochladen'}
        type="file"
        accept={logo ? 'image/png,image/jpeg' : 'image/png,image/jpeg,application/pdf'}
        onChange={(e) => setFile(e.target.files?.[0])}
      />
    </label>
  )
}
export function OfferConversion({ offer, compact = false }: { offer: Doc; compact?: boolean }) {
  const { data, busy, run } = useApp()
  const invoice = data.docs.find((d) => d.sourceId === offer.id)
  if (invoice)
    return (
      <Button variant="link" size="sm" asChild>
        <a href={'#rechnungen/' + invoice.id + (invoice.finalized ? '' : '/bearbeiten')}>
          {invoice.finalized ? 'Zur Rechnung' : 'Zum Entwurf'} <ArrowRight />
        </a>
      </Button>
    )
  async function convert() {
    const result = await run(
      { action: 'convert', id: offer.id, version: offer.version },
      'Rechnungsentwurf erstellt',
    )
    if (result) go(docLink('invoice', result.id) + '/bearbeiten')
  }
  return (
    <Button
      type="button"
      disabled={busy}
      size={compact ? 'sm' : 'default'}
      variant={compact ? 'outline' : 'default'}
      onClick={convert}
    >
      In Rechnung umwandeln <ArrowRight />
    </Button>
  )
}
export function EntryTable({
  rows,
  compact = false,
  after,
}: {
  rows: Entry[]
  compact?: boolean
  after?: number[]
}) {
  const { open, data } = useApp()
  const showTax = !data.config.small || rows.some((e) => e.kind === 'out')
  if (!rows.length) return <Empty>Keine Buchungen in dieser Auswahl.</Empty>
  return (
    <div className="scroll">
      <table className="entries">
        <thead>
          <tr>
            <th>Buchung</th>
            <th>Datum</th>
            <th>Kategorie</th>
            {!compact && (
              <>
                <th>Beleg</th>
                {showTax && (
                  <th className="numeric">{data.config.small ? 'USt. laut Beleg' : 'USt.'}</th>
                )}
              </>
            )}
            <th className="numeric">Betrag</th>
            {after && (
              <th
                className="numeric running-profit"
                title="Gewinn im gewählten Zeitraum bis einschließlich dieser Buchung"
              >
                Gewinn danach
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => {
            const inc = e.kind === 'in',
              positive = inc && e.amount >= 0
            const click = () =>
              e.documentId
                ? go('rechnungen/' + e.documentId)
                : open({ name: 'entry', id: e.id, kind: e.kind })
            return (
              <tr key={e.id} onClick={click} className="interactive">
                <td>
                  <button
                    className="rowtitle"
                    onClick={(ev) => {
                      ev.stopPropagation()
                      click()
                    }}
                  >
                    <span className={'direction ' + (positive ? 'good' : 'neutral')}>
                      {positive ? <ArrowDownLeft /> : <ArrowUpRight />}
                    </span>
                    <span>
                      {e.partner || e.description}
                      {e.partner && <small>{e.description}</small>}
                      <small className="narrow-only">
                        {dateDE(e.date)} · {e.category}
                      </small>
                    </span>
                  </button>
                </td>
                <td>{dateDE(e.date)}</td>
                <td>
                  <span className="tag">{e.category}</span>
                </td>
                {!compact && (
                  <>
                    <td>
                      {e.receiptId ? (
                        <Button
                          variant="link"
                          size="sm"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            open({ name: 'preview', id: e.receiptId! })
                          }}
                        >
                          <FileText />
                          Ansehen
                        </Button>
                      ) : e.documentId ? (
                        'Rechnung'
                      ) : (
                        '–'
                      )}
                    </td>
                    {showTax && (
                      <td className="numeric">
                        {data.config.small && (!e.tax || inc) ? '–' : money(e.vat)}
                      </td>
                    )}
                  </>
                )}
                <td className={'numeric amount ' + (positive ? 'green' : '')}>
                  {positive ? '+' : '−'}
                  {money(Math.abs(e.amount))}
                </td>
                {after && <td className="numeric running-profit">{money(after[i])}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
export function History({ refs }: { refs?: string[] }) {
  const { data } = useApp()
  const rows = data.history.filter((h) => !refs || refs.includes(h.ref))
  return (
    <section className="panel">
      <div className="panelhead">
        <h2>{refs ? 'Verlauf' : 'Änderungsprotokoll'}</h2>
      </div>
      {rows.map((h, i) => (
        <details className="history" key={i}>
          <summary>
            {h.action}
            <small>
              {timeText(h.at)} · {h.actor}
            </small>
          </summary>
          <pre>{historyText(h.details)}</pre>
        </details>
      ))}
    </section>
  )
}
export function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
}
export const matches = (q: string, ...parts: unknown[]) =>
  parts.join(' ').toLocaleLowerCase('de').includes(q.trim().toLocaleLowerCase('de'))
export function Add({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button onClick={onClick}>
      <Plus />
      {children}
    </Button>
  )
}

const fieldNames: Record<string, string> = {
  id: 'Kennung',
  kind: 'Typ',
  name: 'Name',
  date: 'Datum',
  customerId: 'Kundenkennung',
  number: 'Nummer',
  description: 'Beschreibung',
  price: 'Nettopreis',
  qty: 'Menge',
  discount: 'Rabatt',
  unit: 'Einheit',
  tax: 'Steuersatz',
  net: 'Netto',
  gross: 'Brutto',
  vat: 'Umsatzsteuer',
  amount: 'Betrag',
  category: 'Kategorie',
  partner: 'Geschäftspartner',
  previousReceipt: 'Bisheriger Beleg',
  previousReceiptId: 'Bisherige Belegkennung',
  newReceipt: 'Neuer Beleg',
  receiptId: 'Belegkennung',
  documentId: 'Dokumentkennung',
  sourceId: 'Angebot',
  version: 'Version',
  created: 'Erstellt',
  finalized: 'Festgeschrieben',
  contact: 'Kontakt',
  address: 'Anschrift',
  email: 'E-Mail',
  vatId: 'USt-IdNr.',
  phone: 'Telefon',
  notes: 'Notizen',
  archived: 'Archiviert',
  due: 'Frist',
  service: 'Leistungsdatum',
  intro: 'Einleitung',
  closing: 'Abschluss',
  small: 'Kleinunternehmer',
  reason: 'Grund',
  company: 'Firma',
  taxNo: 'Steuernummer',
  kuId: 'KU-IdNr.',
  payment: 'Zahlungsinformationen',
  color: 'Farbe',
  layout: 'Layout',
  rates: 'Steuersätze',
  days: 'Zahlungsziel',
  valid: 'Gültigkeit',
  invoicePrefix: 'Rechnungspräfix',
  offerPrefix: 'Angebotspräfix',
  nextInvoice: 'Nächste Rechnung',
  nextOffer: 'Nächstes Angebot',
  invoiceIntro: 'Einleitung Rechnung',
  invoiceClosing: 'Abschluss Rechnung',
  offerIntro: 'Einleitung Angebot',
  offerClosing: 'Abschluss Angebot',
  rueckzahlung: 'Rückzahlung',
  pdf: 'PDF-Prüfsumme',
  logo: 'Logo-Prüfsumme',
  von: 'Quelle',
  nummer: 'Nummer',
  ref: 'Papierkram-Nummer',
  original: 'Originaldatei',
  previous: 'Bereits bezahlt',
  book: 'Einnahme gebucht',
  paidOn: 'Zahlungsdatum',
  sicherung: 'Sicherung',
  kunden: 'Kunden',
  rechnungen: 'Rechnungen',
  belege: 'Belege',
  zahlungen: 'Zahlungen',
  file: 'Datei',
  title: 'Bezeichnung',
  currency: 'Währung',
}
function historyText(value: string) {
  if (!value.startsWith('{')) return value || 'Keine weiteren Angaben'
  try {
    const obj = JSON.parse(value)
    return Object.entries(obj)
      .flatMap(([k, v]) => {
        if (v === null || v === '' || k === 'snapshot') return []
        if (k === 'items' && typeof v === 'string')
          return (
            JSON.parse(v) as {
              name: string
              qty: number
              price: number
              unit: string
              discount: number
              tax: number
            }[]
          ).map(
            (r, i) =>
              i +
              1 +
              '. ' +
              r.name +
              ' · ' +
              fmt(r.qty, 3) +
              ' ' +
              r.unit +
              ' × ' +
              money(r.price) +
              ' · ' +
              fmt(r.discount) +
              ' % Rabatt · ' +
              fmt(r.tax) +
              ' % USt.',
          )
        let result = String(v)
        if (typeof v === 'boolean') result = v ? 'Ja' : 'Nein'
        if (k === 'kind')
          result = (
            { offer: 'Angebot', invoice: 'Rechnung', in: 'Einnahme', out: 'Ausgabe' } as Record<
              string,
              string
            >
          )[result]
        if (['date', 'service', 'due', 'paidOn'].includes(k) && /^\d{4}-\d\d-\d\d/.test(result))
          result = dateDE(result)
        if (['created', 'finalized'].includes(k)) result = timeText(result)
        if (
          typeof v === 'number' &&
          ['price', 'amount', 'vat', 'gross', 'net', 'rueckzahlung', 'previous'].includes(k)
        )
          result = money(Number(v))
        if (k === 'tax') result = fmt(Number(v)) + ' %'
        return [(fieldNames[k] || k) + '  ' + result]
      })
      .join('\n')
  } catch {
    return value
  }
}
