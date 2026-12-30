'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { numberFor } from '@/lib/model'
import { bankError, missingCompanyFields } from '@/lib/company'
import { BankFields, CompanyFields, TaxFields } from './company'
import { Button, Field, go, useApp } from './shared'

const steps = [
  [
    'Unternehmen',
    'Wie heißt dein Unternehmen?',
    'Für die erste Rechnung benötigt Kontur deinen vollständigen Namen oder Firmennamen und deine Anschrift. Die Pflichtfelder sind mit * markiert.',
  ],
  [
    'Steuern',
    'Wie rechnest du ab?',
    'Diese Auswahl gilt für neue Angebote und Rechnungen. Festgeschriebene Rechnungen bleiben unverändert.',
  ],
  [
    'Bankverbindung',
    'Wie möchtest du bezahlt werden?',
    'Alle Angaben hier sind freiwillig. Du kannst sie später unter Einstellungen → Unternehmen ändern.',
  ],
]

export function Onboarding({ brand }: { brand: ReactNode }) {
  const { data, run, busy, error, setError } = useApp()
  const [c, set] = useState(data.config)
  const [step, setStep] = useState(c.onboardingStep || 1)
  const heading = useRef<HTMLHeadingElement>(null)
  const manual = useRef(location.hash === '#einstellungen/einrichtung')
  const last = step === steps.length
  const missing = missingCompanyFields(c)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [step])

  async function save(next: number) {
    if (!c.company.trim()) return setError('Bitte gib einen Namen oder eine Firma ein.')
    if (step === 1 && next && !c.address.trim()) return setError('Bitte ergänze deine Anschrift.')
    // Keep edits from later pages in the form until those fields are visible again.
    const { company, address, email, phone, small, taxNo, vatId, kuId, nextInvoice } = c
    const fields = {
      ...data.config,
      company,
      address,
      email,
      phone,
      ...(step > 1 && { small, taxNo, vatId, kuId, nextInvoice }),
      ...(last && c),
    }
    const issue = bankError(fields)
    if (issue) return setError(issue)
    const result = await run(
      { ...fields, action: 'config', onboardingStep: next, version: data.version },
      next
        ? ''
        : last
          ? 'Einrichtung gespeichert'
          : 'Angaben gespeichert. Weiter unter Einstellungen → Unternehmen.',
    )
    if (!result) return
    if (next) setStep(next)
    else go(manual.current ? 'einstellungen' : 'uebersicht')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void save(last ? 0 : step + 1)
  }
  return (
    <main className="auth setup-screen">
      <div className="setup-wrap">
        <div className="between setup-brand">
          {brand}
          <span>
            Schritt {step} von {steps.length}
          </span>
        </div>
        <section className="panel setup-box">
          <ol className="setup-steps" aria-label="Einrichtung">
            {steps.map(([name], i) => (
              <li
                key={name}
                aria-current={step === i + 1 ? 'step' : undefined}
                className={i + 1 < step ? 'done' : ''}
              >
                <span>{i + 1 < step ? <Check /> : i + 1}</span>
                {name}
              </li>
            ))}
          </ol>
          <div className="setup-body">
            <h1 tabIndex={-1} ref={heading}>
              {steps[step - 1][1]}
            </h1>
            <p className="muted">{steps[step - 1][2]}</p>
            <form onSubmit={submit}>
              <fieldset disabled={busy} className="gridform" key={step}>
                {step === 1 ? (
                  <CompanyFields c={c} set={set} setup />
                ) : step === 2 ? (
                  <>
                    <TaxFields c={c} set={set} />
                    <Field label="Nächste Rechnungsnummer">
                      <input
                        type="number"
                        min={1}
                        max={999999999}
                        required
                        value={c.nextInvoice || ''}
                        onChange={(e) => set({ ...c, nextInvoice: Number(e.target.value) })}
                      />
                    </Field>
                    <div className="number-example">
                      <small>Vorschau</small>
                      <b>{numberFor(c, 'invoice', data.today)}</b>
                    </div>
                  </>
                ) : (
                  <BankFields c={c} set={set} />
                )}
              </fieldset>
              {last && missing.length > 0 && (
                <p className="setup-missing">
                  Vor der ersten Rechnung noch ergänzen · {missing.join(', ')}
                </p>
              )}
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              <div className="setup-actions">
                {step > 1 && (
                  <Button
                    disabled={busy}
                    variant="outline"
                    type="button"
                    onClick={() => {
                      setError('')
                      setStep(step - 1)
                    }}
                  >
                    <ArrowLeft />
                    Zurück
                  </Button>
                )}
                {!last && (
                  <Button disabled={busy} variant="ghost" type="button" onClick={() => save(0)}>
                    Später einrichten
                  </Button>
                )}
                <Button type="submit" disabled={busy}>
                  {busy ? 'Speichern …' : last ? 'Einrichtung abschließen' : 'Weiter'}
                  {last ? <Check /> : <ArrowRight />}
                </Button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </main>
  )
}
