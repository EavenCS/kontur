'use client'
import { useRef, useState } from 'react'
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react'
import {
  roles,
  guess,
  columnLabels,
  fields,
  type Options,
  type Preview,
  type Mapping,
  type Role,
} from '@/lib/import-fields'
import { money } from '@/lib/model'
import { Button, Field, sizeText, useApp } from './shared'
const initial: Options = { noPdf: false, payments: false, mappings: [] }
const states = { ready: 'Bereit', check: 'Prüfen', skip: 'Vorhanden' }
const quantity = (n: number, singular: string, plural: string) => n + ' ' + (n === 1 ? singular : plural)
export function PaperImport() {
  const { refresh, data } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [files, choose] = useState<File[]>([])
  const [preview, setPreview] = useState<Preview>()
  const [options, setOptions] = useState(initial)
  const [dirty, setDirty] = useState(false),
    [confirmed, confirm] = useState(false),
    [waiting, wait] = useState('')
  const [error, warn] = useState(''),
    [filter, show] = useState(''),
    [limit, more] = useState(60)
  const done = !!preview?.backup
  const rows = preview?.rows || []
  const visible = rows.filter((r) => !filter || r.state === filter)
  const ready = rows.filter((r) => r.state === 'ready')
  const count = (role: Role) => ready.filter((r) => r.kind === role).length
  const size = files.reduce((s, f) => s + f.size, 0)
  function reset(next: File[]) {
    choose(next)
    setPreview(undefined)
    setOptions(initial)
    warn('')
    show('')
    more(60)
    setDirty(false)
    confirm(false)
    if (input.current) input.current.value = ''
  }
  function change(patch: Partial<Options>) {
    setOptions({ ...options, ...patch })
    setDirty(true)
    confirm(false)
  }
  function map(i: number, next: Mapping) {
    change({ mappings: options.mappings.map((v, j) => (j === i ? next : v)) })
  }
  async function send(commit = false) {
    if (waiting || !files.length || (commit && (!confirmed || dirty || !preview || done))) return
    wait(commit ? 'Sichere und übernehme …' : 'Prüfe Dateien …')
    warn('')
    const form = new FormData()
    files.forEach((f) => form.append('files', f))
    form.set('options', JSON.stringify({ ...options, token: commit ? preview?.token : undefined }))
    try {
      const res = await fetch('/api/import/' + (commit ? 'commit' : 'preview'), {
        method: 'POST',
        headers: { 'X-Kontur': '1' },
        body: form,
      })
      if (res.status === 401) {
        await refresh()
        return
      }
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}))
        throw Error(detail.error || 'Datei konnte nicht verarbeitet werden. Größe und Format prüfen.')
      }
      const value: Preview = await res.json()
      setPreview(value)
      setOptions({ ...options, mappings: value.tables.map(({ role, columns }) => ({ role, columns })) })
      setDirty(false)
      confirm(false)
      show('')
      more(60)
      if (commit) {
        choose([])
        window.scrollTo(0, 0)
        await refresh().catch(() => warn('Import gespeichert. Bitte Kontur neu öffnen.'))
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Verbindung prüfen.')
      if (commit) {
        confirm(false)
        setDirty(true)
      }
    } finally {
      wait('')
    }
  }
  return (
    <div className="stack paper">
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept=".zip,.csv,.pdf,.jpg,.jpeg,.png"
        aria-label="Papierkram-Dateien"
        onChange={(e) => reset(Array.from(e.target.files || []))}
      />
      <section className="panel padded stack">
        <div className="between wrap">
          <h2>{done ? 'Import abgeschlossen' : 'Daten aus Papierkram'}</h2>
          {(files.length > 0 || done) && (
            <Button
              disabled={!!waiting}
              variant="outline"
              size="sm"
              onClick={() => (done ? reset([]) : input.current?.click())}
            >
              <FolderOpen />
              {done ? 'Weiteres Jahr importieren' : 'Andere Dateien'}
            </Button>
          )}
        </div>
        {done ? (
          <div className="notice" role="status">
            <span className="actions">
              <CheckCircle2 size={17} /> {quantity(ready.length, 'Eintrag', 'Einträge')} übernommen. Der
              vorherige Stand ist gesichert.
            </span>
            <a href="#einstellungen/sicherung">
              Zur Sicherung <ArrowRight size={14} />
            </a>
          </div>
        ) : !files.length ? (
          <>
            <p className="muted">
              Öffne in Papierkram die Einstellungen und exportiere ein Jahr als ZIP. Wähle die Datei hier
              direkt aus. Vor der Übernahme kannst du alle Einträge prüfen.
            </p>
            <button
              className="paper-drop"
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                reset(Array.from(e.dataTransfer.files))
              }}
            >
              <UploadCloud size={29} />
              <b>Jahres-ZIP auswählen oder hier ablegen</b>
              <span>Auch CSV mit PDF, JPG oder PNG · zusammen bis 128 MB</span>
            </button>
            <div className="actions muted">
              <ShieldCheck size={17} /> Kontur erstellt vor jeder Übernahme eine Sicherung. Bestehende
              Einträge bleiben erhalten.
            </div>
          </>
        ) : (
          <div className="between wrap">
            <div className="actions paper-file">
              <FileArchive size={20} />
              <b>{files.length === 1 ? files[0].name : files.length + ' Dateien'}</b>
              <span className="muted">{sizeText(size)}</span>
            </div>
            {!preview && (
              <Button disabled={!!waiting || size > 128 * 1024 * 1024} onClick={() => send()}>
                {waiting || 'Vorschau erstellen'} <ArrowRight />
              </Button>
            )}
          </div>
        )}
        {size > 128 * 1024 * 1024 && (
          <p className="error">Bitte den Export entpacken und in Paketen bis 128 MB auswählen.</p>
        )}
        {preview && !done && (
          <fieldset disabled={!!waiting} className="stack">
            {preview.rows.some((r) => r.kind === 'receipts') && (
              <label className="checkbox text-[13px]">
                <input
                  type="checkbox"
                  checked={options.archiveLoose !== false}
                  onChange={(e) => change({ archiveLoose: e.target.checked })}
                />{' '}
                Belegdateien auch ohne passende Tabellenzeile im Archiv ablegen
              </label>
            )}
            {!!preview.tables.length && (
              <details className="paper-map">
                <summary>
                  Tabellen und Spalten zuordnen ·{' '}
                  {quantity(preview.tables.length, 'Tabelle', 'Tabellen')}, davon{' '}
                  {options.mappings.filter((m) => m.role === 'skip').length} ausgelassen
                </summary>
                {preview.tables.map(({ path, count, headers }, i) => {
                  const m = options.mappings[i]
                  return (
                    <div key={i} className="paper-table">
                      <div className="between wrap">
                        <div>
                          <b>{path}</b>
                          <small>{quantity(count, 'Datensatz', 'Datensätze')}</small>
                        </div>
                        <select
                          aria-label={'Tabellentyp ' + path}
                          value={m.role}
                          onChange={(e) => map(i, guess(headers, e.target.value as Role))}
                        >
                          {Object.entries(roles).map(([v, n]) => (
                            <option key={v} value={v}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>
                      {m.role !== 'skip' && (
                        <details>
                          <summary>Spalten prüfen · {Object.keys(m.columns).length} zugeordnet</summary>
                          <div className="gridform">
                            {fields[m.role].map((f) => (
                              <Field key={f} label={columnLabels[f]}>
                                <select
                                  value={m.columns[f] ?? ''}
                                  onChange={(e) => {
                                    const columns = { ...m.columns }
                                    if (e.target.value === '') delete columns[f]
                                    else columns[f] = +e.target.value
                                    map(i, { role: m.role, columns })
                                  }}
                                >
                                  <option value="">Nicht verwenden</option>
                                  {headers.map((h, j) => (
                                    <option key={j} value={j}>
                                      {h || 'Spalte ' + (j + 1)}
                                    </option>
                                  ))}
                                </select>
                              </Field>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )
                })}
              </details>
            )}
            {options.mappings.some((m) => m.role === 'receipts') && data.config.small && (
              <div className="paper-options">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={!!options.receiptPayments}
                    disabled={
                      !options.mappings.some((m) => m.role === 'settlements') && !options.receiptPayments
                    }
                    onChange={(e) => change({ receiptPayments: e.target.checked })}
                  />
                  Bezahlte Belege als Einnahmen oder Ausgaben buchen
                </label>
                <small>
                  Wähle Belege.csv, Zahlungseingänge.csv und die Originaldateien zusammen aus. Kontur
                  vergleicht Belegnummer, Datum und den Betrag mit Vorzeichen. Bereits archivierte Belege
                  können so nachträglich verknüpft werden.
                </small>
              </div>
            )}
            {options.mappings.some((m) => m.role === 'invoices') && (
              <div className="paper-options">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={options.payments}
                    onChange={(e) => change({ payments: e.target.checked })}
                  />{' '}
                  Vollständig bezahlte Rechnungen mit Zahlungsdatum auch als Einnahmen buchen
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={options.noPdf}
                    onChange={(e) => change({ noPdf: e.target.checked })}
                  />{' '}
                  Rechnungen ohne Original-PDF dauerhaft als Tabelleneinträge übernehmen
                </label>
              </div>
            )}
            {dirty && (
              <div className="notice">
                Die Zuordnung hat sich geändert.
                <Button size="sm" onClick={() => send()}>
                  {waiting || 'Vorschau aktualisieren'}
                </Button>
              </div>
            )}
          </fieldset>
        )}
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {preview && !dirty && (
        <>
          <section className="panel">
            <div className="panelhead wrap">
              <h2>{done ? 'Ergebnis' : 'Vorschau'}</h2>
              <div className="actions muted">
                {quantity(count('customers'), 'Kunde', 'Kunden')} ·{' '}
                {quantity(count('invoices'), 'Rechnung', 'Rechnungen')} ·{' '}
                {quantity(count('receipts'), 'Beleg', 'Belege')}
              </div>
            </div>
            <div className="paper-filters">
              <div className="tabs">
                {[['', 'Alle'], ...Object.entries(states)].map(([key, title]) => (
                  <button
                    key={key}
                    className={filter === key ? 'active' : ''}
                    onClick={() => {
                      show(key)
                      more(60)
                    }}
                  >
                    {done && key === 'ready' ? 'Übernommen' : title} ·{' '}
                    {key ? rows.filter((r) => r.state === key).length : rows.length}
                  </button>
                ))}
              </div>
            </div>
            {visible.length ? (
              <div className="scroll paper-review">
                <table>
                  <thead>
                    <tr>
                      <th>Eintrag</th>
                      <th>Ergebnis</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.slice(0, limit).map((r, index) => (
                      <tr key={index}>
                        <td>
                          <b>{r.label}</b>
                          <small>{r.source}</small>
                        </td>
                        <td>
                          <span
                            className={
                              'badge ' + { ready: 'good', skip: 'neutral', check: 'due' }[r.state]
                            }
                          >
                            {done && r.state === 'ready' ? 'Übernommen' : states[r.state]}
                          </span>
                        </td>
                        <td>{r.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {limit < visible.length && (
                  <Button variant="ghost" onClick={() => more(limit + 100)}>
                    Weitere anzeigen
                  </Button>
                )}
              </div>
            ) : (
              <p className="padded muted">
                {rows.length
                  ? 'Keine Einträge in dieser Auswahl.'
                  : 'Keine Einträge erkannt. Prüfe oben den Tabellentyp und die Spalten.'}
              </p>
            )}
          </section>
          {!!ready.length && !done && (
            <section className="panel padded stack">
              <div className="between wrap">
                <h2>Übernahme prüfen</h2>
                <span className="muted">
                  {money(preview.open)} offen ·{' '}
                  {quantity(preview.payments, 'neue Einnahme', 'neue Einnahmen')} (
                  {money(preview.income)}) ·{' '}
                  {quantity(preview.expenses, 'neue Ausgabe', 'neue Ausgaben')} ({money(preview.cost)})
                </span>
              </div>
              <p className="muted">
                Nur „Bereit“ wird übernommen.{' '}
                {options.receiptPayments
                  ? 'Prüfe die ausgewiesenen Zahlungen und die Zuordnung zum Original.'
                  : 'Belege bleiben ohne Buchung.'}{' '}
                Importierte Rechnungen sind schreibgeschützt.{' '}
                {preview.next !== data.config.nextInvoice
                  ? 'Nächste Rechnungsnummer im aktuellen Nummernkreis · ' + preview.next + '. '
                  : ''}
                {options.payments
                  ? 'Gleiche Zahlungseingänge mit vorhandenen Buchungen ab, um Dopplungen zu vermeiden.'
                  : ''}
              </p>
              <div className="between wrap">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={!!waiting}
                    onChange={(e) => confirm(e.target.checked)}
                  />{' '}
                  Ich habe Zuordnung, Beträge und Zahlungsstatus geprüft.
                </label>
                <Button onClick={() => send(true)} disabled={!confirmed || !!waiting}>
                  <Archive />
                  {waiting || quantity(ready.length, 'Eintrag', 'Einträge') + ' übernehmen'}
                </Button>
              </div>
            </section>
          )}
        </>
      )}
      {!files.length && !done && (
        <section className="panel padded stack">
          <h2>Was wird übernommen?</h2>
          <dl className="paper-info">
            <dt>Kunden</dt>
            <dd>
              Kontaktdaten und bisherige Kundennummer. Kontur prüft bereits angelegte Kunden auch über
              mehrere Jahre hinweg.
            </dd>
            <dt>Rechnungen</dt>
            <dd>
              Nummer, Beträge, Zahlungsstatus und zugehörige Original-PDFs. Frühere Zahlungseingänge
              buchst du nur auf Wunsch.
            </dd>
            <dt>Belege</dt>
            <dd>
              PDFs und Bilder kommen ins Archiv. Im Kleinunternehmermodus kannst du mit Belege.csv und
              Zahlungseingänge.csv die zugehörigen Zahlungen mitbuchen.
            </dd>
          </dl>
        </section>
      )}
    </div>
  )
}
