'use client'
import { PaperImport } from './paper-import'
import { useState, type FormEvent } from 'react'
import { Plus, Download, RotateCcw } from 'lucide-react'
import {
  Page,
  Field,
  Button,
  History,
  Submit,
  Drop,
  Empty,
  values,
  sizeText,
  timeText,
  useApp,
} from './shared'
import { numberFor, type Config } from '@/lib/model'

export function Settings({ tab }: { tab: string }) {
  const { data, run, busy, open, setError } = useApp()
  const [c, set] = useState({ ...data.config })
  const [logo, setLogo] = useState<File>(),
    [remove, setRemove] = useState(false)
  const tabs = [
    ['', 'Unternehmen'],
    ['dokumente', 'Dokumente'],
    ['zugang', 'Passwort'],
    ['import', 'Import'],
    ['sicherung', 'Datensicherung'],
    ['verlauf', 'Protokoll'],
  ]
  function input(key: keyof Config, label: string, type = 'text', required = false) {
    const props = {
      value: String(c[key]),
      required,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        set({ ...c, [key]: type === 'number' ? Number(e.target.value) : e.target.value }),
    }
    return (
      <Field label={label} wide={type === 'area'}>
        {type === 'area' ? (
          <textarea {...props} />
        ) : (
          <input
            {...props}
            type={type}
            min={type === 'number' ? (key.startsWith('next') ? 1 : 0) : undefined}
          />
        )}
      </Field>
    )
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const res = await run(
      { ...c, action: 'config', removeLogo: remove, version: data.version },
      'Einstellungen gespeichert',
      logo,
    )
    if (res) {
      setLogo(undefined)
      setRemove(false)
    }
  }
  async function password(e: FormEvent<HTMLFormElement>) {
    const v = values(e)
    if (v.password !== v.confirm) return setError('Die Passwörter stimmen nicht überein.')
    await run(v, 'Passwort geändert. Bitte erneut anmelden.', undefined, 'password')
  }
  return (
    <Page title="Einstellungen">
      <nav className="settings-nav">
        {tabs.map(([k, label]) => (
          <a key={k} className={k === tab ? 'active' : ''} href={'#einstellungen/' + k}>
            {label}
          </a>
        ))}
      </nav>
      {tab === 'import' ? (
        <PaperImport />
      ) : tab === 'verlauf' ? (
        <History />
      ) : tab === 'sicherung' ? (
        <section className="panel">
          <div className="panelhead wrap">
            <h2>Datensicherungen</h2>
            <Button disabled={busy} onClick={() => run({}, 'Sicherung erstellt', undefined, 'backup')}>
              <Plus />
              Backup erstellen
            </Button>
          </div>
          <p className="hint">
            Sicherungen enthalten die Datenbank, den Zugang, Originalbelege und PDFs. Bewahre
            heruntergeladene Kopien verschlüsselt auf.
          </p>
          {!data.backups.length ? (
            <Empty>Noch keine Sicherungen vorhanden.</Empty>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Erstellt</th>
                    <th>Typ</th>
                    <th>Größe</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.backups.map((b) => (
                    <tr key={b.name}>
                      <td>{timeText(b.created)}</td>
                      <td>
                        {b.name.startsWith('auto')
                          ? 'Automatisch'
                          : b.name.startsWith('vor')
                            ? 'Vor Wiederherstellung'
                            : 'Manuell'}
                      </td>
                      <td>{sizeText(b.size)}</td>
                      <td>
                        <div className="actions">
                          <Button asChild size="sm" variant="outline">
                            <a href={'/api/backup/' + b.name}>
                              <Download />
                              Herunterladen
                            </a>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => open({ name: 'restore', id: b.name })}
                          >
                            <RotateCcw />
                            Wiederherstellen
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : tab === 'zugang' ? (
        <form className="panel padded gridform settings" onSubmit={password}>
          <Field label="Aktuelles Passwort" wide>
            <input required name="current" type="password" autoComplete="current-password" />
          </Field>
          <Field label="Neues Passwort">
            <input required minLength={12} name="password" type="password" autoComplete="new-password" />
          </Field>
          <Field label="Passwort wiederholen">
            <input required minLength={12} name="confirm" type="password" autoComplete="new-password" />
          </Field>
          <Submit>Passwort ändern</Submit>
        </form>
      ) : (
        <form className="settings stack" onSubmit={save}>
          {!tab ? (
            <>
              <section className="panel padded gridform">
                <h2 className="wide">Unternehmensdaten</h2>
                {input('company', 'Firma oder Name *', 'text', true)}
                {input('email', 'E-Mail', 'email')}
                {input('address', 'Anschrift', 'area')}
                {input('phone', 'Telefon')}
                {input('taxNo', 'Steuernummer')}
                {input('vatId', 'USt-IdNr.')}
                {c.small && input('kuId', 'KU-IdNr. (falls vorhanden)')}
                {c.small && (
                  <p className="wide muted">
                    Kleinunternehmer nach § 19 UStG · Für Rechnungen genügt eine der drei Nummern. Gib
                    deinen vollständigen Namen und deine Anschrift an.
                  </p>
                )}
                {input('payment', 'Überweisungsdaten für die Rechnungsfußzeile (optional)', 'area')}
                <p className="wide muted">
                  Trage Kontoinhaber, Bank, IBAN und BIC jeweils in eine eigene Zeile ein. Die Angaben
                  erscheinen auf jeder Seite neuer Rechnungen. Texte mit mehr als zwölf gesetzten Zeilen
                  erscheinen unter dem Abschlusstext.
                </p>
              </section>
              <section className="panel padded gridform">
                <h2 className="wide">Erscheinungsbild</h2>
                {data.config.logo && (
                  <>
                    <img className="logo" alt="Firmenlogo" src={'/api/logo?v=' + data.version} />
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={remove}
                        onChange={(e) => setRemove(e.target.checked)}
                      />
                      Logo entfernen
                    </label>
                  </>
                )}
                <Drop file={logo} setFile={setLogo} logo />
                {input('color', 'Unternehmensfarbe', 'color')}
                <Field label="Rechnungslayout">
                  <select value={c.layout} onChange={(e) => set({ ...c, layout: e.target.value })}>
                    <option>Klassisch</option>
                    <option>Minimal</option>
                  </select>
                </Field>
              </section>
            </>
          ) : (
            <>
              <section className="panel padded gridform">
                <h2 className="wide">Steuern und Fristen</h2>
                {!c.small && input('rates', 'Steuersätze in % (z. B. 19, 7, 0)', 'text', true)}
                <label className="checkbox">
                  <input
                    checked={c.small}
                    onChange={(e) => set({ ...c, small: e.target.checked })}
                    type="checkbox"
                  />
                  Kleinunternehmerregelung (§ 19 UStG)
                </label>
                {c.small && (
                  <p className="wide muted">
                    Neue Angebote und Rechnungen enthalten den Befreiungshinweis. Ausgaben zählen mit dem
                    vollen Betrag ohne Vorsteuerabzug.
                  </p>
                )}
                {input('days', 'Zahlungsziel in Tagen', 'number', true)}
                {input('valid', 'Angebot gültig in Tagen', 'number', true)}
              </section>
              <section className="panel padded gridform">
                <h2 className="wide">Nummernkreise</h2>
                {input('invoicePrefix', 'Rechnungspräfix')}
                {input('nextInvoice', 'Nächste Rechnungsnummer', 'number', true)}
                {input('offerPrefix', 'Angebotspräfix')}
                {input('nextOffer', 'Nächste Angebotsnummer', 'number', true)}
                <p className="wide muted">
                  Vorschau mit Jahresplatzhalter {'{JJJJ}'} · {numberFor(c, 'invoice', data.today)} und{' '}
                  {numberFor(c, 'offer', data.today)}
                </p>
              </section>
              <section className="panel padded gridform">
                <h2 className="wide">Standardtexte</h2>
                {input('invoiceIntro', 'Rechnung · Einleitung', 'area')}
                {input('invoiceClosing', 'Rechnung · Abschluss', 'area')}
                {input('offerIntro', 'Angebot · Einleitung', 'area')}
                {input('offerClosing', 'Angebot · Abschluss', 'area')}
              </section>
            </>
          )}
          <Submit>Einstellungen speichern</Submit>
        </form>
      )}
    </Page>
  )
}
