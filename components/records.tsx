'use client'
import { useState, type FormEvent } from 'react'
import {
  Download,
  Paperclip,
  Replace,
  FileText,
  Image as ImageIcon,
  Archive,
  Plus,
  Pencil,
  RotateCcw,
  ArrowRight,
} from 'lucide-react'
import {
  Page,
  Field,
  Drop,
  SearchBox,
  Submit,
  Tax,
  Empty,
  EntryTable,
  OfferConversion,
  Button,
  History,
  Add,
  Badge,
  matches,
  values,
  sizeText,
  useApp,
  timeText,
  go,
  docLink,
  type Modal,
} from './shared'
import { dateDE, customerNumber, fmt, money, parse, rates, balance, status, type Doc } from '@/lib/model'
import { notice as receiptNote } from '@/lib/finance'
import { Dialog, DialogTitle, DialogContent } from './ui/dialog'

function Filters({
  options,
  value,
  set,
  label,
}: {
  options: string[]
  value: string
  set: (v: string) => void
  label: string
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{label}</option>
      {options.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  )
}
export function Directory({ product = false }: { product?: boolean }) {
  const { data, open, run, busy } = useApp()
  const [q, setQ] = useState(''),
    [archive, setArchive] = useState(false)
  const name = product ? 'product' : 'customer'
  const list = product
    ? data.products.filter((p) => p.archived === archive && matches(q, p.name, p.description))
    : data.customers.filter(
        (c) =>
          c.archived === archive &&
          matches(
            q,
            c.name,
            c.address,
            c.email,
            c.phone,
            c.contact,
            c.vatId,
            c.notes,
            customerNumber(c.number),
          ),
      )
  function click(id: string) {
    if (product) open({ name, id })
    else go('kunden/' + id)
  }
  return (
    <Page
      title={product ? 'Produkte & Leistungen' : 'Kunden'}
      actions={<Add onClick={() => open({ name })}>{product ? 'Neues Produkt' : 'Neuer Kunde'}</Add>}
    >
      <div className="filters">
        <SearchBox value={q} onChange={setQ} />
        <div className="tabs">
          <button className={!archive ? 'active' : ''} onClick={() => setArchive(false)}>
            Aktiv
          </button>
          <button className={archive ? 'active' : ''} onClick={() => setArchive(true)}>
            Archiv
          </button>
        </div>
      </div>
      <section className="panel scroll">
        {!list.length ? (
          <Empty>
            {q
              ? 'Keine Treffer.'
              : archive
                ? 'Das Archiv ist leer.'
                : product
                  ? 'Füge deine erste Leistung hinzu.'
                  : 'Lege deinen ersten Kunden an.'}
          </Empty>
        ) : (
          <table className={product ? 'products' : 'customers'}>
            <thead>
              <tr>
                {(product
                  ? [
                      'Name',
                      'Einheit',
                      data.config.small ? 'Besteuerung' : 'USt.',
                      data.config.small ? 'Einzelpreis' : 'Nettopreis',
                      '',
                    ]
                  : ['Firma', 'Kundennummer', 'Kontakt', 'E-Mail', 'Telefon']
                ).map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} onClick={() => click(r.id)} className="interactive">
                  <td>
                    <button className="rowtitle">{r.name}</button>
                    {'price' in r && <small>{r.description}</small>}
                  </td>
                  {'price' in r ? (
                    <>
                      <td>{r.unit}</td>
                      <td>{data.config.small ? '§ 19 UStG' : fmt(r.tax) + ' %'}</td>
                      <td>{money(r.price)}</td>
                      <td className="numeric">
                        <Button
                          disabled={busy}
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            run(
                              {
                                action: 'archiveProduct',
                                id: r.id,
                                version: r.version,
                                archived: !archive,
                              },
                              archive ? 'Produkt aktiviert' : 'Produkt archiviert',
                            )
                          }}
                        >
                          {archive ? <RotateCcw /> : <Archive />}
                          {archive ? 'Aktivieren' : 'Archivieren'}
                        </Button>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{customerNumber(r.number)}</td>
                      <td>{r.contact || '–'}</td>
                      <td>{r.email || '–'}</td>
                      <td>{r.phone || '–'}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </Page>
  )
}
export function CustomerDetail({ id }: { id: string }) {
  const { data, open, run, busy } = useApp()
  const c = data.customers.find((x) => x.id === id)
  if (!c) return <Empty>Kunde nicht gefunden.</Empty>
  const docs = data.docs.filter((d) => d.customerId === id)
  return (
    <Page
      title={c.name}
      back="kunden"
      actions={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(
                { action: 'archiveCustomer', id, version: c.version, archived: !c.archived },
                c.archived ? 'Kunde aktiviert' : 'Kunde archiviert',
              )
            }
          >
            <Archive />
            {c.archived ? 'Aktivieren' : 'Archivieren'}
          </Button>
          <Button onClick={() => open({ name: 'customer', id })}>
            <Pencil />
            Bearbeiten
          </Button>
        </>
      }
    >
      <section className="panel padded">
        <div className="between">
          <h2>{customerNumber(c.number)}</h2>
          <Badge value={c.archived ? 'Archiviert' : 'Aktiv'} />
        </div>
        <div className="facts">
          {[
            ['Anschrift', c.address],
            ['Kontakt', c.contact],
            ['E-Mail', c.email],
            ['Telefon', c.phone],
            ['USt-IdNr.', c.vatId],
            ['Notizen', c.notes],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              {v || '–'}
            </div>
          ))}
        </div>
      </section>
      {['invoice', 'offer'].map((kind) => {
        const inv = kind === 'invoice'
        return (
          <section className="panel" key={kind}>
            <div className="panelhead">
              <h2>{inv ? 'Rechnungen' : 'Angebote'}</h2>
              {!c.archived && (
                <Button asChild size="sm" variant="outline">
                  <a href={'#' + docLink(kind, 'neu/' + c.id)}>
                    <Plus />
                    {inv ? 'Rechnung' : 'Angebot'}
                  </a>
                </Button>
              )}
            </div>
            <DocsTable rows={docs.filter((d) => d.kind === kind)} />
          </section>
        )
      })}
      <History refs={[id, ...docs.map((x) => x.id)]} />
    </Page>
  )
}
function DocsTable({ rows }: { rows: Doc[] }) {
  const { data } = useApp()
  if (!rows.length) return <Empty>Keine Dokumente in dieser Auswahl.</Empty>
  return (
    <div className="scroll">
      <table className="documents">
        <thead>
          <tr>
            {[
              'Nummer',
              'Kunde',
              'Datum',
              rows[0].kind === 'offer' ? 'Gültig bis' : 'Fällig am',
              'Status',
              'Betrag',
              ...(rows[0].kind === 'offer' ? ['Rechnung'] : []),
            ].map((s) => (
              <th
                className={s === 'Betrag' ? 'numeric' : s === 'Rechnung' ? 'conversion-cell' : ''}
                key={s}
              >
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id} className="interactive" onClick={() => go(docLink(d.kind, d.id))}>
              <td>
                <button className="rowtitle">{d.number || 'Entwurf'}</button>
                <small className="narrow-only">{d.snapshot.customer.name}</small>
              </td>
              <td>{d.snapshot.customer.name}</td>
              <td>{dateDE(d.date)}</td>
              <td>{dateDE(d.due)}</td>
              <td>
                <Badge value={status(d, data)} />
              </td>
              <td className="numeric amount">{money(d.gross)}</td>
              {d.kind === 'offer' && (
                <td className="conversion-cell" onClick={(event) => event.stopPropagation()}>
                  <OfferConversion offer={d} compact />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Documents({ invoice, openOnly }: { invoice: boolean; openOnly: boolean }) {
  const { data } = useApp(),
    [q, Q] = useState(''),
    [filter, F] = useState(openOnly ? 'Alle offenen' : '')
  const kind = invoice ? 'invoice' : 'offer'
  const list = data.docs.filter(
    (d) =>
      d.kind === kind &&
      matches(
        q,
        d.number,
        d.snapshot.customer.name,
        d.date,
        d.items.map((i) => i.name),
      ) &&
      (!filter ||
        (filter === 'Alle offenen'
          ? !!d.finalized && balance(d, data.entries) > 0
          : filter === status(d, data))),
  )
  return (
    <Page
      title={invoice ? 'Rechnungen' : 'Angebote'}
      actions={
        <Button asChild>
          <a href={'#' + docLink(kind, 'neu')}>
            <Plus />
            {invoice ? 'Neue Rechnung' : 'Neues Angebot'}
          </a>
        </Button>
      }
    >
      <div className="filters">
        <SearchBox value={q} onChange={Q} hint="Nummer, Kunde, Position …" />
        <Filters
          options={
            invoice
              ? [
                  'Alle offenen',
                  'Entwurf',
                  'Offen',
                  'Teilweise bezahlt',
                  'Bezahlt',
                  'Überfällig',
                  'Storniert',
                ]
              : ['Gültig', 'Abgelaufen', 'Umgewandelt']
          }
          label="Alle Status"
          value={filter}
          set={F}
        />
      </div>
      <section className="panel">
        <DocsTable rows={list} />
      </section>
    </Page>
  )
}
export function Records({ kind }: { kind: string }) {
  const { data, open } = useApp(),
    [q, Q] = useState(''),
    [category, C] = useState(''),
    [filter, F] = useState('')
  const archive = kind === 'archive',
    inc = kind === 'in'
  const rows = archive ? data.receipts : data.entries.filter((e) => e.kind === kind)
  const categories = [...new Set(rows.map((r) => r.category))]
  const linked = (id: string) => data.entries.find((e) => e.receiptId === id)
  const receipts = data.receipts.filter(
    (r) =>
      matches(q, r.name, r.category, linked(r.id)?.partner) &&
      (!category || r.category === category) &&
      (!filter || (filter === 'Verknüpft') === !!linked(r.id)),
  )
  const entries = data.entries.filter(
    (e) =>
      e.kind === kind &&
      matches(q, e.partner, e.description, e.category, dateDE(e.date), money(e.amount)) &&
      (!category || e.category === category) &&
      e.date.startsWith(filter),
  )
  return (
    <Page
      title={archive ? 'Belege' : inc ? 'Einnahmen' : 'Ausgaben'}
      actions={
        <Add onClick={() => open(archive ? { name: 'upload' } : { name: 'entry', kind })}>
          {archive ? 'Beleg hochladen' : inc ? 'Neue Einnahme' : 'Neue Ausgabe'}
        </Add>
      }
    >
      <div className="filters">
        <SearchBox value={q} onChange={Q} />
        <Filters options={categories} label="Alle Kategorien" value={category} set={C} />
        {archive ? (
          <Filters options={['Verknüpft', 'Unverknüpft']} label="Alle Belege" value={filter} set={F} />
        ) : (
          <>
            <input aria-label="Monat" type="month" value={filter} onChange={(e) => F(e.target.value)} />
            {filter && (
              <Button variant="ghost" onClick={() => F('')}>
                Alle Monate
              </Button>
            )}
          </>
        )}
      </div>
      <section className="panel scroll">
        {!archive ? (
          <EntryTable rows={entries} />
        ) : !receipts.length ? (
          <Empty>Keine Belege in dieser Auswahl.</Empty>
        ) : (
          <table className="receipts">
            <thead>
              <tr>
                <th>Datei</th>
                <th>Kategorie</th>
                <th>Hochgeladen</th>
                <th>Buchung</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr
                  key={r.id}
                  className="interactive"
                  onClick={() => open({ name: 'preview', id: r.id })}
                >
                  <td>
                    <button className="rowtitle">
                      {r.mime === 'application/pdf' ? <FileText /> : <ImageIcon />}
                      {r.name}
                    </button>
                    <small>{sizeText(r.size)}</small>
                    {receiptNote(data, r.id) && <span className="badge due">Prüfen</span>}
                  </td>
                  <td>{r.category}</td>
                  <td>{timeText(r.created)}</td>
                  <td>{linked(r.id)?.description || 'Nicht verknüpft'}</td>
                  <td>
                    <a
                      aria-label="Original herunterladen"
                      href={'/api/receipt/' + r.id}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Download size={17} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </Page>
  )
}

export function RecordDialog({ modal: m }: { modal: Modal }) {
  const { data, busy, run, open, error, setError, period, setPeriod } = useApp()
  const { name, id, kind } = m
  const c = data.customers.find((v) => v.id === id),
    p = data.products.find((v) => v.id === id),
    e = data.entries.find((v) => v.id === id),
    r = data.receipts.find((v) => v.id === id),
    d = data.docs.find((v) => v.id === id)
  const warning = receiptNote(data, id || null)
  const [entryVersion] = useState(e?.version)
  const [proofId] = useState(e?.receiptId)
  const currentProof =
    name === 'entry' && kind === 'out' && proofId
      ? data.receipts.find((v) => v.id === proofId)
      : undefined
  const [replacing, setReplacing] = useState(!!m.replacing)
  const [detach, setDetach] = useState(false)
  const sourceReceipt = data.history.find(
    (a) => a.action === 'Papierkram · Beleg' && a.ref === (m.receipt || id),
  )
  const old = sourceReceipt ? JSON.parse(sourceReceipt.details) : null
  const incoming = kind === 'in'
  const [tax, setTax] = useState(
    p?.tax ?? e?.tax ?? (e || data.config.small ? 0 : rates(data.config)[0]),
  )
  const [file, setFile] = useState<File>(),
    [receipt, setReceipt] = useState(m.replacing ? '' : m.receipt || e?.receiptId || '')
  const missingProof = replacing && !detach && !file && !receipt
  function changeProof(active: boolean) {
    setReplacing(active)
    setFile(undefined)
    setReceipt(active ? '' : proofId || '')
    setDetach(false)
    setError('')
  }
  const existing = data.entries.find((v) => v.receiptId === id)
  const categories = [
    ...new Set([
      ...data.entries.filter((v) => !kind || v.kind === kind).map((v) => v.category),
      ...data.receipts.map((v) => v.category),
      ...(incoming
        ? ['Dienstleistungen', 'Warenverkauf']
        : ['Bürobedarf', 'Software', 'Reisekosten', 'Miete', 'Material']),
      'Sonstiges',
    ]),
  ]
  const titles: Record<string, string> = {
    customer: c ? 'Kunde bearbeiten' : 'Neuer Kunde',
    product: p ? 'Produkt bearbeiten' : 'Neues Produkt',
    entry: e
      ? incoming
        ? 'Einnahme bearbeiten'
        : 'Ausgabe bearbeiten'
      : incoming
        ? 'Neue Einnahme'
        : 'Neue Ausgabe',
    upload: 'Beleg hochladen',
    preview: 'Beleg ansehen',
    payment: 'Zahlung erfassen',
    cancel: 'Rechnung stornieren',
    restore: 'Sicherung wiederherstellen',
    confirm: 'Rechnung festschreiben',
  }
  async function submit(ev: FormEvent<HTMLFormElement>) {
    const v = values(ev)
    if (name === 'confirm') {
      m.after?.('')
      return
    }
    if (missingProof) return setError('Bitte eine Datei oder einen Beleg aus dem Archiv auswählen.')
    if (name === 'upload' && !file) return setError('Bitte zuerst eine Datei wählen.')
    const body = {
      action: name === 'upload' ? 'receipt' : name === 'preview' ? 'category' : name,
      id,
      version: c?.version ?? p?.version ?? entryVersion,
      replaceReceipt: replacing && !detach ? proofId : undefined,
      kind,
      ...v,
      tax,
      receiptId: receipt,
      amount: v.amount ? parse(v.amount) : undefined,
      price: v.price ? parse(v.price) : undefined,
      refunded: v.refunded === 'on',
      ...(name === 'restore' ? { name: id } : {}),
    }
    const dated = ['entry', 'payment'].includes(name) && v.date
    const switchMonth = dated && !v.date.startsWith(period)
    const result = await run(
      body,
      name === 'restore'
        ? 'Wiederhergestellt. Bitte erneut anmelden.'
        : replacing
          ? detach
            ? 'Verknüpfung gelöst · Original im Archiv'
            : 'Beleg ausgetauscht · Original im Archiv'
          : dated
            ? (name === 'payment' ? 'Zahlung' : incoming ? 'Einnahme' : 'Ausgabe') +
              ' · ' +
              money(body.amount!) +
              ' am ' +
              dateDE(v.date) +
              (switchMonth ? ' · Zeitraum angepasst' : '')
            : name === 'cancel'
              ? 'Rechnung storniert'
              : 'Gespeichert',
      file,
      name === 'restore' ? 'restore' : 'save',
    )
    if (result) {
      if (switchMonth && (!replacing || e?.date !== v.date)) setPeriod(v.date.slice(0, 7))
      open(null)
      m.after?.(result.id)
    }
  }
  const entryReceipt = data.receipts.find((v) => v.id === m.receipt)
  const remain = d ? balance(d, data.entries) : 0
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) open(null)
      }}
    >
      <DialogContent
        className={name === 'preview' ? 'larger' : ''}
        onPointerDownOutside={(ev) => {
          if (name !== 'preview') ev.preventDefault()
        }}
      >
        <DialogTitle>{titles[name]}</DialogTitle>
        <form onSubmit={submit} className="gridform">
          {name === 'customer' && (
            <>
              <Field label="Firma oder Name *" wide>
                <input required name="name" defaultValue={c?.name} />
              </Field>
              <Field label="Ansprechpartner">
                <input name="contact" defaultValue={c?.contact} />
              </Field>
              <Field label="USt-IdNr.">
                <input name="vatId" defaultValue={c?.vatId} />
              </Field>
              <Field label="Anschrift" wide>
                <textarea
                  rows={3}
                  name="address"
                  placeholder={'Straße und Hausnummer\nPLZ und Ort'}
                  defaultValue={c?.address}
                />
              </Field>
              <Field label="E-Mail">
                <input type="email" name="email" defaultValue={c?.email} />
              </Field>
              <Field label="Telefon">
                <input name="phone" defaultValue={c?.phone} />
              </Field>
              <Field label="Notizen" wide>
                <textarea name="notes" defaultValue={c?.notes} />
              </Field>
            </>
          )}
          {name === 'product' && (
            <>
              <Field label="Name *" wide>
                <input required name="name" defaultValue={p?.name} />
              </Field>
              <Field label="Beschreibung" wide>
                <textarea name="description" defaultValue={p?.description} />
              </Field>
              <Field label={data.config.small ? 'Einzelpreis (€) *' : 'Einzelpreis netto (€) *'}>
                <input required inputMode="decimal" name="price" defaultValue={p ? fmt(p.price) : ''} />
              </Field>
              <Field label="Einheit *">
                <input required name="unit" defaultValue={p?.unit || 'Stk.'} />
              </Field>
              {!data.config.small && (
                <Field label="Umsatzsteuer">
                  <Tax value={tax} onChange={setTax} />
                </Field>
              )}
            </>
          )}
          {name === 'entry' && (
            <>
              <Field label="Beschreibung *" wide>
                <input
                  required
                  name="description"
                  defaultValue={e?.description || old?.title || old?.number}
                />
              </Field>
              <Field label="Zahlungsdatum *">
                <input
                  type="date"
                  name="date"
                  max={data.today}
                  defaultValue={e?.date || data.today}
                  required
                />
              </Field>
              <Field label="Geschäftspartner">
                <input name="partner" list="partners" defaultValue={e?.partner ?? old?.partner} />
                <datalist id="partners">
                  {data.customers.map((v) => (
                    <option key={v.id}>{v.name}</option>
                  ))}
                </datalist>
              </Field>
              <Field label={data.config.small ? 'Gezahlter Betrag (€) *' : 'Betrag brutto (€) *'}>
                <input
                  name="amount"
                  required
                  inputMode="decimal"
                  defaultValue={e ? fmt(e.amount) : ''}
                />
              </Field>
              {(!data.config.small || !incoming) && (
                <Field
                  label={data.config.small ? 'USt. laut Beleg (optional)' : 'Enthaltene Umsatzsteuer'}
                >
                  <Tax value={tax} onChange={setTax} />
                </Field>
              )}
              {data.config.small && (
                <p className="wide muted">
                  {incoming
                    ? 'Steuerfreie Einnahme nach § 19 UStG.'
                    : 'Der volle Ausgabenbetrag zählt. Die Belegsteuer wird nicht als Vorsteuer abgezogen.'}
                </p>
              )}
            </>
          )}
          {['entry', 'preview', 'upload'].includes(name) && (
            <Field label="Kategorie *" wide>
              <input
                name="category"
                required
                list="categories"
                defaultValue={e?.category || entryReceipt?.category || r?.category || ''}
              />
              <datalist id="categories">
                {categories.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
            </Field>
          )}
          {currentProof && (
            <section className="proof-change wide" aria-label="Verknüpfter Beleg">
              <div className="proof-row">
                <div>
                  <small>{replacing ? 'Bisheriger Beleg' : 'Aktueller Beleg'}</small>
                  <a href={'/api/receipt/' + currentProof.id} title="Original herunterladen">
                    <FileText size={16} />
                    {currentProof.name}
                  </a>
                </div>
                <Button
                  type="button"
                  disabled={busy}
                  size="sm"
                  variant="outline"
                  aria-expanded={replacing}
                  onClick={() => changeProof(!replacing)}
                >
                  {replacing ? (
                    'Abbrechen'
                  ) : (
                    <>
                      <Replace />
                      Beleg austauschen
                    </>
                  )}
                </Button>
              </div>
              {replacing && (
                <p className="muted">
                  Das bisherige Original bleibt im Archiv. Die Verknüpfung ändert sich erst beim
                  Speichern.
                </p>
              )}
            </section>
          )}
          {name === 'entry' && (!currentProof || replacing) && !file && !detach && (
            <Field label="Beleg aus Archiv" wide>
              <select
                value={receipt}
                onChange={(ev) => {
                  setError('')
                  setReceipt(ev.target.value)
                }}
              >
                <option value="">
                  {replacing ? 'Beleg wählen oder Datei hochladen' : 'Kein vorhandener Beleg'}
                </option>
                {data.receipts
                  .filter(
                    (x) =>
                      (!replacing || x.id !== proofId) &&
                      !data.entries.some((y) => y.receiptId === x.id && y.id !== id),
                  )
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {(name === 'upload' || (name === 'entry' && !receipt && !detach)) && (
            <>
              <Drop
                file={file}
                setFile={(next) => {
                  setError('')
                  setFile(next)
                }}
              />
              {file && (
                <button
                  type="button"
                  className="textlink"
                  onClick={() => {
                    setError('')
                    setFile(undefined)
                  }}
                >
                  Datei entfernen
                </button>
              )}
            </>
          )}
          {replacing && !receipt && !file && (
            <label className="checkbox wide">
              <input
                type="checkbox"
                checked={detach}
                onChange={(ev) => {
                  setDetach(ev.target.checked)
                  setError('')
                }}
              />{' '}
              Nur die Verknüpfung lösen
            </label>
          )}
          {name === 'preview' && r && (
            <>
              <div className="wide actions wrap">
                <Button variant="outline" type="button" asChild>
                  <a href={'/api/receipt/' + id}>
                    <Download />
                    Original
                  </a>
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => {
                    if (existing?.documentId) {
                      open(null)
                      go('rechnungen/' + existing.documentId)
                    } else
                      open({
                        name: 'entry',
                        kind: existing?.kind || 'out',
                        id: existing?.id,
                        receipt: id,
                      })
                  }}
                >
                  <Paperclip />
                  {existing ? 'Buchung öffnen' : 'Ausgabe erfassen'}
                </Button>
                {existing?.kind === 'out' && !existing.documentId && (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() =>
                      open({ name: 'entry', kind: 'out', id: existing.id, replacing: true })
                    }
                  >
                    <Replace /> Beleg austauschen
                  </Button>
                )}
              </div>
              {warning && (
                <div className="notice wide">
                  <strong>Zur Prüfung</strong>
                  {warning}
                </div>
              )}
              {old && (
                <p className="wide muted">
                  {['Papierkram', old.number, old.date, old.title, old.partner, old.gross, old.currency]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <div className="preview wide">
                {r.mime === 'application/pdf' ? (
                  <iframe title={r.name} src={'/api/receipt/' + id + '?preview'} />
                ) : (
                  <img src={'/api/receipt/' + id + '?preview'} alt={r.name} />
                )}
              </div>
            </>
          )}
          {name === 'payment' && d && (
            <>
              <p className="wide">
                {d.number} · Offen {money(remain)}
              </p>
              <Field label="Betrag (€) *">
                <input name="amount" required inputMode="decimal" defaultValue={fmt(remain)} />
              </Field>
              <Field label="Zahlungsdatum *">
                <input name="date" type="date" required max={data.today} defaultValue={data.today} />
              </Field>
            </>
          )}
          {name === 'cancel' && d && (
            <>
              <p className="wide">
                Die Rechnung {d.number} bleibt erhalten. Kontur erstellt ein separates Stornodokument.
              </p>
              <Field label="Stornogrund *" wide>
                <input name="reason" maxLength={120} required />
              </Field>
              {remain < d.gross && (
                <label className="wide checkbox">
                  <input type="checkbox" required name="refunded" />
                  Ich habe {money(d.gross - remain)} heute zurückgezahlt. Gegenbuchung erfassen.
                </label>
              )}
            </>
          )}
          {name === 'restore' && (
            <>
              <p className="wide">
                Der aktuelle Datenbestand wird durch die Sicherung ersetzt. Kontur legt vorher eine
                weitere Sicherung an. Anschließend gilt das Passwort aus der Sicherung.
              </p>
              <Field label="Aktuelles Passwort" wide>
                <input name="current" type="password" autoComplete="current-password" required />
              </Field>
            </>
          )}
          {name === 'confirm' && (
            <p className="wide">
              Nach dem Festschreiben sind die Rechnung und ihre Nummer dauerhaft gesperrt. Korrekturen
              erfolgen über eine Stornierung.
            </p>
          )}
          {error && (
            <div role="alert" className="error wide">
              {error}
            </div>
          )}
          <Submit disabled={busy || missingProof}>
            {replacing
              ? detach
                ? 'Verknüpfung lösen'
                : 'Austausch speichern'
              : name === 'restore'
                ? 'Daten wiederherstellen'
                : name === 'cancel'
                  ? 'Jetzt stornieren'
                  : name === 'payment'
                    ? 'Zahlung buchen'
                    : name === 'confirm'
                      ? 'Verbindlich festschreiben'
                      : name === 'preview'
                        ? 'Kategorie speichern'
                        : 'Speichern'}
          </Submit>
        </form>
      </DialogContent>
    </Dialog>
  )
}
