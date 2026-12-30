'use client'
import { useState, type FormEvent } from 'react'
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  ArrowRight,
} from 'lucide-react'
import { Page, Period, Field, Button, Empty, EntryTable, Submit, values, useApp } from './shared'
import { dateDE, fmt, money, parse } from '@/lib/model'
import { bwa, taxYear, lines, costLines, templateYear } from '@/lib/finance'
type Tax = ReturnType<typeof taxYear>
function AnnualDetails({ tax: t }: { tax: Tax }) {
  const { run, data } = useApp()
  const p = t.profile
  const [account, setAccount] = useState<string>(p.account)
  const [changed, setChanged] = useState(false)
  const input = (
    key: 'ownerFirst' | 'ownerLast' | 'form' | 'business' | 'taxNo' | 'wid',
    label: string,
    max: number,
  ) => (
    <Field label={label}>
      <input
        name={key}
        maxLength={max}
        defaultValue={key === 'taxNo' ? p.taxNo || data.config.taxNo : p[key]}
      />
    </Field>
  )
  function select(
    key: 'incomeType' | 'property' | 'ended' | 'ownerType',
    label: string,
    options: string[],
  ) {
    return (
      <Field label={label}>
        <select name={key} defaultValue={p[key]}>
          <option value="">Bitte auswählen</option>
          {options.map((name, i) => (
            <option key={i} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
      </Field>
    )
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    const v = values(e)
    const result = await run(
      {
        ...v,
        action: 'taxYear',
        year: t.year,
        revision: t.revision,
        account,
        withdraw: v.withdraw ? parse(v.withdraw) : null,
        deposit: v.deposit ? parse(v.deposit) : null,
      },
      'Jahresangaben gespeichert',
    )
    if (result) setChanged(false)
  }
  return (
    <details className="panel fin-details">
      <summary>
        <ChevronRight />
        <b>Allgemeine Angaben und Privatkonto</b>
        <span>Zeilen 1–11, 107 und 108</span>
      </summary>
      <form className="gridform padded" onChange={() => setChanged(true)} onSubmit={save}>
        {input('ownerLast', 'Name', 25)}
        {input('ownerFirst', 'Vorname', 25)}
        {input('taxNo', 'Betriebssteuernummer', 18)}
        {input('wid', 'Wirtschafts-ID, falls vorhanden (DE123456789-00001)', 17)}
        {input('business', 'Art des Betriebs', 24)}
        {input('form', 'Rechtsform', 24)}
        {select('incomeType', 'Einkunftsart', [
          'Land- und Forstwirtschaft',
          'Gewerbebetrieb',
          'Selbständige Arbeit',
        ])}
        {select('ownerType', 'Betriebsinhaber', [
          'Steuerpflichtige Person / Person A',
          'Person B',
          'Beide Personen',
        ])}
        <Field label="Betrieb im Jahr beendet?">
          <select name="ended" defaultValue={p.ended}>
            <option value="">Bitte auswählen</option>
            <option value="ongoing">Nein, Betrieb fortgeführt</option>
            <option value="1">Verkauft oder aufgegeben</option>
            <option value="2">Unentgeltlich übertragen</option>
          </select>
        </Field>
        {select('property', 'Grundstücke oder entsprechende Rechte entnommen oder veräußert?', [
          'Ja',
          'Nein',
        ])}
        <Field label="Kontoführung" wide>
          <select name="account" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Bitte auswählen</option>
            <option value="private">Nur Privatkonto, keine weiteren Entnahmen oder Einlagen</option>
            <option value="separate">Beträge selbst angeben</option>
          </select>
        </Field>
        {account === 'private' ? (
          <p className="wide muted">
            Die Zahlungen werden auch als Entnahmen bzw. Einlagen ausgewiesen. Dadurch ändert sich dein
            Gewinn nicht.
          </p>
        ) : account === 'separate' ? (
          <>
            <Field label="Entnahmen (€)">
              <input
                inputMode="decimal"
                name="withdraw"
                pattern="[0-9]+([.,][0-9]{1,2})?"
                defaultValue={p.withdraw == null ? '' : fmt(p.withdraw)}
              />
            </Field>
            <Field label="Einlagen (€)">
              <input
                inputMode="decimal"
                name="deposit"
                pattern="[0-9]+([.,][0-9]{1,2})?"
                defaultValue={p.deposit == null ? '' : fmt(p.deposit)}
              />
            </Field>
          </>
        ) : null}
        <Submit disabled={!changed}>Jahresangaben speichern</Submit>
      </form>
    </details>
  )
}
function Assign({ record: r }: { record: Tax['entries'][number] }) {
  const { open, run, data, busy } = useApp()
  const [expanded, setExpanded] = useState(false)
  const e = r.entry
  const [parts, setParts] = useState(r.parts.map((p) => ({ ...p, amount: fmt(Math.abs(p.amount)) })))
  const amount = (s: string) => Math.sign(e.amount) * parse(s)
  const remain = e.amount - parts.reduce((s, p) => s + amount(p.amount), 0)
  function patch(index: number, fields: Partial<(typeof parts)[number]>) {
    setParts(parts.map((p, i) => (i === index ? { ...p, ...fields } : p)))
  }
  async function save(ev: FormEvent) {
    ev.preventDefault()
    const res = await run(
      {
        action: 'taxParts',
        year: e.date.slice(0, 4),
        id: e.id,
        version: e.version,
        revision: r.revision,
        parts: parts.map((p) => ({ ...p, amount: amount(p.amount) })),
      },
      'Zuordnung gespeichert',
    )
    if (res) setExpanded(false)
  }
  return (
    <div className="fin-item">
      <button className="fin-toggle" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <ChevronRight className={expanded ? 'rotate-90' : ''} />
        <span>
          <b>{e.description}</b>
          <small>
            {dateDE(e.date)} · {e.partner || e.category}
          </small>
        </span>
        <span className="fin-line">{r.parts.map((a) => 'Z. ' + a.line).join(' / ')}</span>
        <span>{(r.review || r.warning) && <span className="badge due">Prüfen</span>}</span>
        <b>{money(e.amount)}</b>
      </button>
      {expanded && (
        <form className="stack" onSubmit={save}>
          {r.warning && <div className="notice">{r.warning}</div>}
          {parts.map((p, i) => (
            <div className="fin-part" key={i}>
              <Field label="Position">
                <input
                  required
                  value={p.title}
                  onChange={(a) => patch(i, { title: a.target.value })}
                  maxLength={120}
                />
              </Field>
              <Field label="Zeile im Vordruck">
                <select value={p.line} onChange={(a) => patch(i, { line: +a.target.value })}>
                  {(e.kind === 'in' ? [12, 19] : costLines).map((line) => (
                    <option key={line} value={line}>
                      {line} · {lines[line][1]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Betrag (€)">
                <input
                  required
                  inputMode="decimal"
                  value={p.amount}
                  onChange={(a) => patch(i, { amount: a.target.value })}
                />
              </Field>
              {parts.length > 1 && (
                <Button
                  aria-label="Position entfernen"
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setParts(parts.filter((_, idx) => idx !== i))}
                >
                  <Trash2 />
                </Button>
              )}
              {p.line === 34 && (
                <>
                  <Field label="Anschaffungsdatum">
                    <input
                      type="date"
                      required
                      min={templateYear + '-01-01'}
                      max={templateYear + '-12-31'}
                      value={p.acquired}
                      onChange={(a) => patch(i, { acquired: a.target.value })}
                    />
                  </Field>
                  <p className="muted self-center">
                    Nur für voll betrieblich genutzte Bürohardware mit voller Jahres-AfA. Zugang und
                    Abschreibung erscheinen in der AVEÜR.
                  </p>
                </>
              )}
            </div>
          ))}
          <div className="between wrap">
            <div className="actions">
              {e.receiptId ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => open({ name: 'preview', id: e.receiptId! })}
                >
                  <FileText />
                  {data.receipts.find((f) => f.id === e.receiptId)?.name || 'Beleg'}
                </Button>
              ) : e.documentId ? (
                <a className="textlink" href={'#rechnungen/' + e.documentId}>
                  Rechnung öffnen
                </a>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                disabled={parts.length >= 30}
                onClick={() =>
                  setParts([
                    ...parts,
                    {
                      title: '',
                      line: e.kind === 'out' ? 52 : 12,
                      amount: remain && Number.isFinite(remain) ? fmt(Math.abs(remain)) : '',
                      acquired: '',
                    },
                  ])
                }
              >
                <Plus />
                Aufteilen
              </Button>
            </div>
            {remain !== 0 && (
              <small>{Number.isFinite(remain) ? 'Differenz ' + money(remain) : 'Beträge prüfen'}</small>
            )}
            <Button disabled={busy || remain !== 0}>Zuordnung bestätigen</Button>
          </div>
        </form>
      )}
    </div>
  )
}
function Summary({
  income,
  cost,
  profit,
  tax = false,
}: {
  income: number
  cost: number
  profit: number
  tax?: boolean
}) {
  return (
    <section className="panel fin-summary">
      {[
        ['Betriebseinnahmen', income],
        ['Betriebsausgaben', cost],
        [tax ? 'Vorläufiger Gewinn' : 'Vorläufiges Ergebnis', profit],
      ].map(([label, v]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{money(Number(v))}</b>
        </div>
      ))}
    </section>
  )
}
function BWA() {
  const { data, period, setPeriod } = useApp()
  const b = bwa(data, period)
  return (
    <>
      <Summary {...b.current} />
      <section className="panel">
        <div className="panelhead wrap">
          <h2>Betriebswirtschaftliche Auswertung</h2>
          <span className="muted">Nach Zahlungsdatum · {b.period}</span>
        </div>
        <div className="scroll">
          <table className="fin-grid">
            <thead>
              <tr>
                <th>Position</th>
                {b.columns.map((n) => (
                  <th key={n}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className={r.bold ? 'fin-total' : ''}>
                  <td>{r.title}</td>
                  {b.amounts(r).map((a, j) => (
                    <td key={j}>{a}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <td>Umsatzrendite</td>
                {b.margins.map((n, i) => (
                  <td key={i}>{n}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="fin-caption">
          Einnahmen abzüglich Ausgaben. Offene Rechnungen sind ausgeschlossen.{' '}
          {b.prior.rows.length === 0 ? 'Für den Vorjahreszeitraum sind keine Buchungen vorhanden.' : ''}
        </p>
      </section>
      <details className="panel fin-details">
        <summary>
          <ChevronRight />
          <b>Monatsvergleich {b.year}</b>
          <span>Januar bis Dezember</span>
        </summary>
        <div className="scroll">
          <table className="fin-grid">
            <thead>
              <tr>
                <th>Monat</th>
                <th>Einnahmen</th>
                <th>Ausgaben</th>
                <th>Ergebnis</th>
              </tr>
            </thead>
            <tbody>
              {b.monthData.map((m, i) => (
                <tr key={m.label}>
                  <td>
                    <button
                      className="textlink"
                      onClick={() => setPeriod(b.year + '-' + String(i + 1).padStart(2, '0'))}
                    >
                      {m.label}
                    </button>
                  </td>
                  <td>{money(m.income)}</td>
                  <td>{money(m.cost)}</td>
                  <td>{money(m.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <section className="panel">
        <div className="panelhead wrap">
          <h2>Buchungen · {b.current.rows.length}</h2>
          <a className="textlink actions" href="#finanzen/euer">
            Zur Anlage EÜR <ArrowRight size={14} />
          </a>
        </div>
        <EntryTable rows={b.current.rows} />
      </section>
    </>
  )
}
function TaxView({ t }: { t: Tax }) {
  const [checks, show] = useState(false)
  return (
    <>
      <Summary {...t} tax />
      <AnnualDetails key={t.year + t.revision} tax={t} />
      {t.issues.length > 0 && (
        <details className="panel fin-details fin-issues" open>
          <summary>
            <ChevronRight />
            <b>Vor der Abgabe prüfen</b>
            <span>{t.issues.length} Hinweise</span>
          </summary>
          <ul>
            {t.issues.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}
      <section className="panel">
        <div className="panelhead wrap">
          <h2>Anlage EÜR {t.year}</h2>
          <span className="muted">§ 19 UStG · Entwurf</span>
        </div>
        <div className="scroll">
          <table className="fin-tax">
            <thead>
              <tr>
                <th>Zeile</th>
                <th>Kennzahl</th>
                <th>Position</th>
                <th className="numeric">Betrag</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(t.values).map(([k, v]) => (
                <tr key={k} className={[23, 76, 98].includes(+k) ? 'fin-total' : ''}>
                  <td>{k}</td>
                  <td>{lines[+k][0]}</td>
                  <td>{lines[+k][1]}</td>
                  <td className="numeric">{money(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fin-caption">
          BMF-Vordruck vom 01.09.2026 · Die PDF enthält die Anlage EÜR und die AVEÜR. Kein Versand an
          ELSTER.{' '}
          {t.profile.account === 'private'
            ? 'Privatkonto · Die Zeilen 107 und 108 ändern den Gewinn nicht.'
            : ''}
        </p>
      </section>
      {!!t.assets.length && (
        <section className="panel">
          <div className="panelhead">
            <h2>Anlage AVEÜR · Büroausstattung</h2>
          </div>
          <div className="scroll">
            <table className="fin-grid">
              <thead>
                <tr>
                  <th>Wirtschaftsgut</th>
                  <th>Anschaffung</th>
                  <th>Zugang</th>
                  <th>AfA</th>
                  <th>Restwert</th>
                </tr>
              </thead>
              <tbody>
                {t.assets.map(({ part }, i) => (
                  <tr key={i}>
                    <td>{part.title}</td>
                    <td>{dateDE(part.acquired)}</td>
                    <td>{money(part.amount)}</td>
                    <td>{money(part.amount)}</td>
                    <td>{money(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fin-caption">
            Volle Jahresabschreibung vorgeschlagen. Das Verzeichnis berücksichtigt nur Bürohardware, die
            im selben Jahr angeschafft und vollständig abgeschrieben wird.
          </p>
        </section>
      )}
      <section className="panel">
        <div className="panelhead wrap">
          <h2>Buchungen zuordnen</h2>
          <label className="checkbox">
            <input type="checkbox" checked={checks} onChange={(e) => show(e.target.checked)} />
            Nur Prüfbedarf
          </label>
        </div>
        {!t.entries.length && <Empty>Keine Buchungen im gewählten Jahr.</Empty>}
        {t.entries
          .filter((r) => !checks || r.review || r.warning)
          .map((r) => (
            <Assign key={r.entry.id + r.revision + r.entry.version} record={r} />
          ))}
        {checks && t.entries.length > 0 && !t.entries.some((r) => r.review || r.warning) && (
          <Empty>Alle Zuordnungen geprüft.</Empty>
        )}
      </section>
    </>
  )
}
export function Finance({ tax }: { tax: boolean }) {
  const { data, period, setPeriod } = useApp()
  const year = period.slice(0, 4)
  const t = taxYear(data, year)
  const can =
    year === templateYear &&
    data.config.small &&
    !t.entries.some((r) => r.entry.kind === 'in' && r.entry.vat)
  const url = tax ? '/api/euer/' + year : '/api/bwa/' + period
  const years = [
    ...new Set([
      year,
      templateYear,
      data.today.slice(0, 4),
      ...data.entries.map((x) => x.date.slice(0, 4)),
    ]),
  ]
    .sort()
    .reverse()
  return (
    <Page
      title="BWA & EÜR"
      actions={
        <>
          {tax ? (
            <select
              aria-label="Steuerjahr"
              className="fin-year"
              value={year}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          ) : (
            <Period />
          )}
          {(!tax || can) && (
            <>
              <Button variant="outline" asChild>
                <a href={url + '?csv'}>
                  <FileSpreadsheet />
                  CSV
                </a>
              </Button>
              <Button asChild>
                <a href={url}>
                  <Download />
                  {tax ? 'EÜR als PDF' : 'BWA als PDF'}
                </a>
              </Button>
            </>
          )}
        </>
      }
    >
      <nav className="settings-nav">
        <a className={!tax ? 'active' : ''} href="#finanzen">
          BWA
        </a>
        <a className={tax ? 'active' : ''} href="#finanzen/euer">
          Anlage EÜR
        </a>
      </nav>
      {tax ? (
        can ? (
          <TaxView key={year} t={t} />
        ) : (
          <div className="notice">
            Der hinterlegte Vordruck gilt nur für Kleinunternehmer im Jahr 2026 ohne
            umsatzsteuerpflichtige Einnahmen.
            {year !== templateYear && (
              <Button onClick={() => setPeriod(templateYear)}>2026 anzeigen</Button>
            )}
          </div>
        )
      ) : (
        <BWA />
      )}
    </Page>
  )
}
