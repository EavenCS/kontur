'use client'
import { useState, type FormEvent } from 'react'
import { paymentText } from '@/lib/company'
import {
  Plus,
  Trash2,
  Copy,
  Download,
  Pencil,
  Ban,
  Check,
  ArrowRight,
  FileCheck2,
  UserRoundPlus,
} from 'lucide-react'
import {
  Page,
  Field,
  Button,
  Empty,
  Tax,
  Badge,
  History,
  go,
  useApp,
  docLink,
  EntryTable,
  OfferConversion,
} from './shared'
import {
  type Item,
  type Doc,
  addDays,
  fmt,
  parse,
  money,
  totals,
  dateDE,
  line,
  numberFor,
  rates,
  noteSmall,
  status,
  balance,
} from '@/lib/model'

function editable(i: Item) {
  return { ...i, price: fmt(i.price), qty: fmt(i.qty, 3), discount: fmt(i.discount) }
}
type Editable = ReturnType<typeof editable>
export function Editor({ invoice, id, client }: { invoice: boolean; id: string; client?: string }) {
  const { data, run, busy, open, setError } = useApp()
  const c = data.config,
    kind = invoice ? 'invoice' : 'offer'
  const transfer = invoice ? paymentText(c) : ''
  const doc = data.docs.find((d) => d.id === id && d.kind === kind)
  const [customerId, setCustomer] = useState(doc?.customerId || client || '')
  const [date, setDate] = useState(doc?.date || data.today)
  const [due, setDue] = useState(doc?.due || addDays(date, invoice ? c.days : c.valid))
  const [service, setService] = useState(doc?.service || date)
  const [intro, setIntro] = useState(doc?.intro ?? (invoice ? c.invoiceIntro : c.offerIntro))
  const [closing, setClosing] = useState(doc?.closing ?? (invoice ? c.invoiceClosing : c.offerClosing))
  const [small, setSmall] = useState(c.small || doc?.small || false)
  const blank = (): Editable => ({
    name: '',
    description: '',
    unit: 'Stk.',
    price: '',
    tax: rates(c)[0],
    qty: '1',
    discount: '0',
  })
  const [rows, setRows] = useState<Editable[]>(doc?.items.map(editable) || [blank()])
  const items: Item[] = rows.map((v) => ({
    ...v,
    qty: parse(v.qty, 3),
    discount: parse(v.discount || '0'),
    price: parse(v.price),
  }))
  const sum = totals(items, small)
  const customer = data.customers.find((x) => x.id === customerId)
  const label = invoice ? 'Rechnung' : 'Angebot'
  if (id !== 'neu' && (!doc || doc.finalized || data.docs.some((d) => d.sourceId === doc.id)))
    return <Empty>Dieses Dokument kann nicht bearbeitet werden.</Empty>
  const patch = (i: number, v: Partial<Editable>) =>
    setRows(rows.map((r, j) => (i === j ? { ...r, ...v } : r)))
  function addProduct(pid: string) {
    const p = data.products.find((x) => x.id === pid)
    if (!p) return
    const row = editable({ ...p, discount: 0, qty: 1000 })
    setRows(rows.length === 1 && !rows[0].name && !rows[0].price ? [row] : [...rows, row])
  }
  async function save(finalize: boolean) {
    const result = await run(
      {
        action: 'document',
        kind,
        id: doc?.id,
        version: doc?.version,
        customerId,
        date,
        service,
        due,
        intro,
        closing,
        small,
        items,
        finalize,
      },
      finalize ? 'Rechnung festgeschrieben' : label + ' gespeichert',
    )
    if (result) {
      open(null)
      go(docLink(kind, result.id))
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const final = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'final'
    if (items.some((i) => !(i.qty > 0) || !(i.price >= 0) || !(i.discount >= 0 && i.discount <= 10000)))
      return setError('Bitte Menge, Preis und Rabatt prüfen. Preise dürfen zwei Nachkommastellen haben.')
    if (final) open({ name: 'confirm', after: () => save(true) })
    else save(false)
  }
  const number = doc?.number || numberFor(c, kind, date)
  return (
    <Page
      title={doc ? label + ' bearbeiten' : invoice ? 'Neue Rechnung' : 'Neues Angebot'}
      back={docLink(kind, doc?.id || '')}
      actions={
        <>
          <Button variant={invoice ? 'outline' : 'default'} form="editor" type="submit" disabled={busy}>
            {invoice ? 'Entwurf speichern' : 'Angebot speichern'}
          </Button>
          {invoice && (
            <Button form="editor" type="submit" value="final" disabled={busy}>
              <FileCheck2 />
              Festschreiben
            </Button>
          )}
        </>
      }
    >
      <div className="editor-grid">
        <form id="editor" onSubmit={submit} className="stack">
          <section className="panel padded gridform">
            <Field label="Kunde *" wide>
              <span className="flex gap-2">
                <select required value={customerId} onChange={(e) => setCustomer(e.target.value)}>
                  <option value="">Kunde auswählen</option>
                  {data.customers
                    .filter((v) => !v.archived || v.id === customerId)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
                <Button
                  size="icon"
                  type="button"
                  aria-label="Neuer Kunde"
                  variant="outline"
                  onClick={() => open({ name: 'customer', after: setCustomer })}
                >
                  <UserRoundPlus />
                </Button>
              </span>
            </Field>
            <Field label={invoice ? 'Rechnungsdatum' : 'Angebotsdatum'}>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  const s = e.target.value
                  if (service === date) setService(s)
                  setDate(s)
                  setDue(addDays(s, invoice ? c.days : c.valid))
                }}
              />
            </Field>
            <Field label={invoice ? 'Zahlbar bis' : 'Gültig bis'}>
              <input
                type="date"
                min={date}
                required
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </Field>
            {invoice && (
              <Field label="Leistungsdatum">
                <input
                  type="date"
                  required
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                />
              </Field>
            )}
            <label className="checkbox">
              <input
                type="checkbox"
                checked={small}
                disabled={c.small}
                onChange={(e) => setSmall(e.target.checked)}
              />
              Kleinunternehmer · § 19 UStG
            </label>
            <Field label="Einleitung" wide>
              <textarea value={intro} onChange={(e) => setIntro(e.target.value)} />
            </Field>
          </section>
          <section className="panel padded positions">
            <div className="between">
              <h2>Positionen</h2>
              {data.products.some((p) => !p.archived) && (
                <select
                  aria-label="Produkt übernehmen"
                  className="smallselect"
                  value=""
                  onChange={(e) => addProduct(e.target.value)}
                >
                  <option value="">Aus Katalog</option>
                  {data.products
                    .filter((p) => !p.archived)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              )}
            </div>
            {rows.map((r, i) => (
              <div key={i} className="item">
                <div className="flex gap-2 items-center">
                  <span className="muted">{i + 1}.</span>
                  <input
                    aria-label="Bezeichnung"
                    required
                    placeholder="Produkt oder Leistung"
                    maxLength={120}
                    value={r.name}
                    onChange={(e) => patch(i, { name: e.target.value })}
                  />
                  <Button
                    type="button"
                    aria-label="Position entfernen"
                    variant="ghost"
                    size="icon"
                    disabled={rows.length === 1}
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <textarea
                  rows={1}
                  aria-label="Positionsbeschreibung"
                  placeholder="Beschreibung (optional)"
                  value={r.description}
                  onChange={(e) => patch(i, { description: e.target.value })}
                />
                <div className={small ? 'numbers exempt' : 'numbers'}>
                  {(
                    [
                      ['qty', 'Menge'],
                      ['unit', 'Einheit'],
                      ['price', small ? 'Preis (€)' : 'Netto (€)'],
                      ['discount', 'Rabatt %'],
                    ] as const
                  ).map(([field, label]) => (
                    <Field key={field} label={label}>
                      <input
                        inputMode={field === 'unit' ? 'text' : 'decimal'}
                        required={field !== 'discount'}
                        value={r[field]}
                        onChange={(e) => patch(i, { [field]: e.target.value })}
                      />
                    </Field>
                  ))}
                  {!small && (
                    <Field label="USt.">
                      <Tax value={r.tax} onChange={(tax) => patch(i, { tax })} />
                    </Field>
                  )}
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setRows([...rows, blank()])}>
              <Plus />
              Position hinzufügen
            </Button>
          </section>
          <section className="panel padded">
            <Field label="Abschlusstext" wide>
              <textarea value={closing} onChange={(e) => setClosing(e.target.value)} />
            </Field>
          </section>
        </form>
        <div className="preview-col">
          <div className="between">
            <h2>Live-Vorschau</h2>
            <span className="muted">Entwurf</span>
          </div>
          <article
            className="sheet"
            style={{ borderTop: c.layout === 'Klassisch' ? '3px solid ' + c.color : undefined }}
          >
            <div className="between">
              {c.logo && <img src={'/api/logo?v=' + data.version} alt="Logo" />}
              <h2 style={{ color: c.color }}>{c.company || 'Deine Firma'}</h2>
            </div>
            <div className="between recipient">
              <div>
                <b>{customer?.name || 'Kunde'}</b>
                <br />
                {[customer?.contact, customer?.address].filter(Boolean).join('\n')}
              </div>
              <div>
                Datum {dateDE(date)}
                <br />
                {invoice && (
                  <>
                    Leistung {dateDE(service)}
                    <br />
                  </>
                )}
                {invoice ? 'Zahlbar' : 'Gültig'} bis {dateDE(due)}
              </div>
            </div>
            <h2 style={{ color: c.color }}>
              {label} {number}
            </h2>
            <p>{intro}</p>
            <div className="paperline head">
              <b>Leistung</b>
              <span>Menge</span>
              <span>Einzelpreis</span>
              <span>{small ? 'Betrag' : 'Netto'}</span>
            </div>
            {items.map((it, i) => (
              <div key={i} className="paperline">
                <div>
                  <b>{it.name || 'Position ' + (i + 1)}</b>
                  <small>{it.description}</small>
                  {it.discount > 0 && <small>Rabatt {fmt(it.discount)} %</small>}
                  {!small && <small>USt. {fmt(it.tax)} %</small>}
                </div>
                <span>
                  {rows[i].qty} {it.unit}
                </span>
                <span>{money(it.price || 0)}</span>
                <b>{money(line(it))}</b>
              </div>
            ))}
            <section className="sum">
              {!small && (
                <div>
                  Nettobetrag <b>{money(sum.net)}</b>
                </div>
              )}
              {!small &&
                sum.taxes.map((t) => (
                  <div key={t.rate}>
                    USt. {fmt(t.rate)} % <b>{money(t.vat)}</b>
                  </div>
                ))}
              <div style={{ color: c.color }}>
                Gesamtbetrag <b>{money(sum.gross)}</b>
              </div>
            </section>
            {small && <p>{noteSmall}</p>}
            <p>{closing}</p>
            <footer>
              <div>
                {[c.company, c.address, c.email, c.phone, c.taxNo, c.vatId, c.small && c.kuId]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {transfer && (
                <div className="transfer">
                  <b style={{ color: c.color }}>Überweisung</b>
                  {transfer}
                </div>
              )}
            </footer>
          </article>
        </div>
      </div>
    </Page>
  )
}

export function DocumentDetail({ id }: { id: string }) {
  const { data, run, open, busy } = useApp()
  const d = data.docs.find((d) => d.id === id)
  if (!d) return <Empty>Dokument nicht gefunden.</Empty>
  const invoice = d.kind === 'invoice',
    converted = data.docs.find((v) => v.sourceId === id)
  const entries = data.entries.filter((v) => v.documentId === id)
  const original = d.snapshot.papierkram,
    hasPDF = !original || !!original.source
  const remain = balance(d, data.entries),
    url = '/api/pdf/' + id
  async function copy() {
    const res = await run({ action: 'duplicate', id, version: d!.version }, 'Duplikat erstellt')
    if (res) go(docLink(d!.kind, res.id) + '/bearbeiten')
  }
  return (
    <Page
      title={d.number || (invoice ? 'Rechnungsentwurf' : 'Angebot')}
      back={invoice ? 'rechnungen' : 'angebote'}
      actions={
        <>
          {!original && (
            <Button variant="outline" disabled={busy} onClick={() => copy()}>
              <Copy />
              Duplizieren
            </Button>
          )}
          {!d.finalized && !converted && (
            <Button variant="outline" asChild>
              <a href={'#' + docLink(d.kind, id) + '/bearbeiten'}>
                <Pencil />
                Bearbeiten
              </a>
            </Button>
          )}
          {hasPDF && (
            <Button variant="outline" asChild>
              <a href={url}>
                <Download />
                PDF herunterladen
              </a>
            </Button>
          )}
          {!invoice && <OfferConversion offer={d} />}
          {invoice && !d.finalized && (
            <Button asChild>
              <a href={'#rechnungen/' + id + '/bearbeiten'}>
                Zum Festschreiben
                <ArrowRight />
              </a>
            </Button>
          )}
          {d.finalized && remain > 0 && (
            <Button onClick={() => open({ name: 'payment', id })}>
              <Plus />
              Zahlung erfassen
            </Button>
          )}
        </>
      }
    >
      <div className="document-grid">
        <aside className="stack">
          <section className="panel padded summary">
            <div className="between">
              <h2>{invoice ? 'Rechnung' : 'Angebot'}</h2>
              <Badge value={status(d, data)} />
            </div>
            <a href={'#kunden/' + d.customerId} className="textlink">
              {d.snapshot.customer.name}
            </a>
            <div>
              Datum <b>{dateDE(d.date)}</b>
            </div>
            <div>
              {invoice ? 'Fällig am' : 'Gültig bis'}
              <b>{dateDE(d.due)}</b>
            </div>
            <div>
              {d.small ? 'Gesamtbetrag' : 'Brutto'} <b>{money(d.gross)}</b>
            </div>
            {d.finalized && !d.cancellation && (
              <div>
                Offen <b>{money(remain)}</b>
              </div>
            )}
            {d.sourceId && (
              <a href={'#angebote/' + d.sourceId} className="textlink">
                Zum Angebot
              </a>
            )}

            {original && (
              <p className="muted">
                Aus Papierkram übernommen.{' '}
                {original.previous > 0
                  ? 'Bereits vor dem Import bezahlt · ' + money(original.previous) + ' (ohne Buchung). '
                  : ''}
                {original.assumeSmall ? 'Nettobetrag wie Gesamtbetrag angesetzt.' : ''}
              </p>
            )}
            {d.finalized && !d.cancellation && !original && (
              <Button variant="outline" onClick={() => open({ name: 'cancel', id })}>
                <Ban />
                Rechnung stornieren
              </Button>
            )}
            {d.cancellation && (
              <>
                <p>
                  {dateDE(d.cancellation.date)} · {d.cancellation.reason}
                </p>
                <Button variant="outline" asChild>
                  <a href={'/api/storno/' + id}>
                    <Download />
                    Storno-PDF
                  </a>
                </Button>
              </>
            )}
          </section>
          {!!entries.length && (
            <section className="panel padded summary">
              <h2>Zahlungen</h2>
              {entries.map((e) => (
                <div key={e.id}>
                  {dateDE(e.date)}
                  <b>{money(e.amount)}</b>
                </div>
              ))}
            </section>
          )}
          <History refs={[id]} />
        </aside>
        {!hasPDF ? (
          <section className="panel padded stack">
            <h2>Historische Rechnung</h2>
            <p>
              Diese Rechnung wurde aus einer Tabelle ohne PDF übernommen. Das Original liegt in deiner
              bisherigen Ablage.
            </p>
          </section>
        ) : (
          <iframe
            title="Dokumentvorschau"
            src={url + '?preview#toolbar=0&view=FitH'}
            className="pdf-frame"
          />
        )}
      </div>
    </Page>
  )
}
