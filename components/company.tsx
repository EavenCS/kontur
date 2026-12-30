'use client'

import { Landmark } from 'lucide-react'
import { Field } from './shared'
import { paymentText } from '@/lib/company'
import type { Config } from '@/lib/model'

type Props = { c: Config; set: (config: Config) => void }

export function CompanyFields({ c, set, setup = false }: Props & { setup?: boolean }) {
  return (
    <>
      <Field label="Firma oder Name *" wide>
        <input
          name="company"
          required
          maxLength={120}
          autoComplete="organization"
          value={c.company}
          onChange={(e) => set({ ...c, company: e.target.value })}
        />
      </Field>
      <Field label={setup ? 'Anschrift *' : 'Anschrift'} wide>
        <textarea
          name="address"
          rows={3}
          maxLength={360}
          required={setup}
          autoComplete="street-address"
          placeholder={'Straße und Hausnummer\nPLZ und Ort'}
          value={c.address}
          onChange={(e) => set({ ...c, address: e.target.value })}
        />
      </Field>
      <Field label="E-Mail">
        <input
          name="email"
          type="email"
          maxLength={120}
          autoComplete="email"
          value={c.email}
          onChange={(e) => set({ ...c, email: e.target.value })}
        />
      </Field>
      <Field label="Telefon">
        <input
          name="phone"
          type="tel"
          maxLength={120}
          autoComplete="tel"
          value={c.phone}
          onChange={(e) => set({ ...c, phone: e.target.value })}
        />
      </Field>
    </>
  )
}

export function TaxMode({ c, set }: Props) {
  return (
    <fieldset className="wide tax-mode">
      <legend>Umsatzsteuer</legend>
      <div>
        {[true, false].map((small) => (
          <label key={String(small)} className={c.small === small ? 'selected' : ''}>
            <input
              type="radio"
              name="taxMode"
              value={small ? 'small' : 'regular'}
              checked={c.small === small}
              onChange={() => set({ ...c, small })}
            />
            <span>
              <strong>{small ? 'Kleinunternehmerregelung' : 'Regelbesteuerung'}</strong>
              <small>
                {small ? 'Ohne USt. mit Hinweis auf § 19 UStG' : 'Mit Steuersatz je Position'}
              </small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function TaxFields({ c, set }: Props) {
  const hasId = c.taxNo.trim() || c.vatId.trim() || (c.small && c.kuId.trim())
  return (
    <>
      <TaxMode c={c} set={set} />
      <p className="wide muted">
        {c.small
          ? 'Für die erste Rechnung braucht Kontur eine der drei Kennungen. Die übrigen Felder kannst du leer lassen.'
          : 'Trage deine Steuernummer oder USt-IdNr. ein. Die verfügbaren Steuersätze legst du unter „Dokumente“ fest.'}
      </p>
      <Field label="Steuernummer">
        <input
          name="taxNo"
          maxLength={120}
          value={c.taxNo}
          onChange={(e) => set({ ...c, taxNo: e.target.value })}
        />
      </Field>
      <Field label="USt-IdNr.">
        <input
          name="vatId"
          maxLength={120}
          value={c.vatId}
          onChange={(e) => set({ ...c, vatId: e.target.value })}
        />
      </Field>
      {c.small && (
        <Field label="KU-IdNr. (falls vorhanden)">
          <input
            name="kuId"
            maxLength={40}
            value={c.kuId}
            onChange={(e) => set({ ...c, kuId: e.target.value })}
          />
        </Field>
      )}
      {!hasId && (
        <p className="wide muted">
          Noch keine Kennung zur Hand? Du kannst sie später unter „Unternehmen“ ergänzen.
        </p>
      )}
    </>
  )
}

export function BankFields({ c, set }: Props) {
  const transfer = paymentText(c)
  return (
    <>
      <Field label="Kontoinhaber">
        <input
          name="accountHolder"
          maxLength={120}
          value={c.accountHolder}
          onChange={(e) => set({ ...c, accountHolder: e.target.value })}
        />
      </Field>
      <Field label="Bank">
        <input
          name="bank"
          maxLength={120}
          value={c.bank}
          onChange={(e) => set({ ...c, bank: e.target.value })}
        />
      </Field>
      <Field label="IBAN">
        <input
          name="iban"
          maxLength={50}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={c.iban}
          onChange={(e) => set({ ...c, iban: e.target.value.toUpperCase() })}
        />
      </Field>
      <Field label="BIC">
        <input
          name="bic"
          maxLength={16}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={c.bic}
          onChange={(e) => set({ ...c, bic: e.target.value.toUpperCase() })}
        />
      </Field>
      <Field label="Zusätzlicher Zahlungshinweis (optional)" wide>
        <textarea
          name="payment"
          rows={2}
          maxLength={3000}
          placeholder="Bitte gib die Rechnungsnummer als Verwendungszweck an."
          value={c.payment}
          onChange={(e) => set({ ...c, payment: e.target.value })}
        />
      </Field>
      <label className="checkbox wide">
        <input
          type="checkbox"
          checked={c.showPayment}
          onChange={(e) => set({ ...c, showPayment: e.target.checked })}
        />
        Bankdaten und Hinweis in der Rechnungsfußzeile anzeigen
      </label>
      <div className="wide footer-demo">
        <div className="footer-demo-title">
          <Landmark /> Vorschau der Rechnungsfußzeile
        </div>
        <div className="footer-demo-paper">
          <div>
            <b>{c.company.trim() || 'Dein Unternehmen'}</b>
            {[
              c.address.trim().replace(/\s*\n\s*/g, ', '),
              [c.email, c.phone].filter(Boolean).join(' · '),
              [
                c.taxNo && 'Steuernr. ' + c.taxNo,
                c.vatId && 'USt-IdNr. ' + c.vatId,
                c.small && c.kuId && 'KU-IdNr. ' + c.kuId,
              ]
                .filter(Boolean)
                .join(' · '),
            ]
              .filter(Boolean)
              .join('\n')}
          </div>
          {transfer && (
            <div>
              <b style={{ color: c.color }}>Überweisung</b>
              {transfer}
            </div>
          )}
        </div>
      </div>
      <p className="wide muted">
        {!c.showPayment
          ? 'Die Bankdaten bleiben gespeichert und sind auf neuen Rechnungen ausgeblendet.'
          : !transfer
            ? 'Leere Felder erscheinen nicht auf der Rechnung.'
            : 'Die Bankdaten stehen auf jeder Seite neuer Rechnungen. Lange Hinweise erscheinen nach dem Abschlusstext.'}
      </p>
    </>
  )
}
