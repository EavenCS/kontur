'use client'
import { useState, useRef, useEffect } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  ChartNoAxesCombined,
  FileText,
  ReceiptText,
  Users,
  Plus,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FilePlus2,
  TrendingUp,
  TrendingDown,
  ChevronRight,
} from 'lucide-react'
import { Page, Period, Button, Empty, EntryTable, useApp, go, Badge } from './shared'
import {
  money,
  monthLabel,
  periodOffset,
  summarize,
  outstanding,
  balance,
  status,
  dateDE,
  months,
  report,
  amountSum,
  balancesAfter,
} from '@/lib/model'

function NewMenu() {
  const [show, set] = useState(false),
    ref = useRef<HTMLDivElement>(null)
  const { open } = useApp()
  useEffect(() => {
    const hide = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set(false)
    }
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  const items = [
    ['Rechnung', FileText, () => go('rechnungen/neu')],
    ['Angebot', FilePlus2, () => go('angebote/neu')],
    ['Kunde', Users, () => open({ name: 'customer' })],
    ['Einnahme', ArrowDownLeft, () => open({ name: 'entry', kind: 'in' })],
    ['Ausgabe', ArrowUpRight, () => open({ name: 'entry', kind: 'out' })],
    ['Beleg', ReceiptText, () => open({ name: 'upload' })],
  ] as const
  return (
    <div ref={ref} className="relative">
      <Button onClick={() => set(!show)} aria-expanded={show}>
        <Plus />
        Neu erstellen
        <ChevronDown className="caret" />
      </Button>
      {show && (
        <div className="menu">
          {items.map(([name, Icon, fn]) => (
            <button
              key={name}
              onClick={() => {
                set(false)
                fn()
              }}
            >
              <Icon />
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
function Metrics() {
  const { data, period } = useApp()
  const current = summarize(data.entries, period),
    previous = summarize(data.entries, periodOffset(period, -1))
  return (
    <section className="panel metrics">
      {(
        [
          ['Einnahmen', 'income', ArrowDownLeft],
          ['Ausgaben', 'cost', ArrowUpRight],
          ['Gewinn', 'profit', ChartNoAxesCombined],
        ] as const
      ).map(([label, key, Icon]) => {
        const diff = current[key] - previous[key],
          pct = previous[key] ? Math.abs((diff / previous[key]) * 100) : null
        return (
          <div className="metric" key={key}>
            <h3>
              <Icon />
              {label}
            </h3>
            <strong aria-live="polite">{money(current[key])}</strong>
            <div>
              {key === 'profit' && (
                <span className="profit-formula">
                  {money(current.income)} − {money(current.cost)}
                </span>
              )}
              {pct !== null ? (
                <>
                  <span
                    className={!diff ? '' : (key === 'cost' ? diff < 0 : diff > 0) ? 'green' : 'red'}
                  >
                    {diff > 0 ? <TrendingUp /> : diff < 0 ? <TrendingDown /> : null}
                    <b className="change" aria-hidden="true">
                      {diff > 0 ? '+' : diff < 0 ? '−' : ''}
                      {pct.toLocaleString('de-DE', { maximumFractionDigits: 1 })} %
                    </b>
                    <span className="sr-only">
                      {diff > 0 ? 'Anstieg um' : diff < 0 ? 'Rückgang um' : 'Unverändert'}{' '}
                      {pct.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Prozent
                    </span>
                  </span>{' '}
                  zum {period.length === 4 ? 'Vorjahr' : 'Vormonat'}
                </>
              ) : key === 'profit' ? null : (
                <>
                  Vor{period.length === 4 ? 'jahr' : 'monat'} {money(previous[key])}
                </>
              )}
            </div>
          </div>
        )
      })}
    </section>
  )
}
function Chart({ profit = false }: { profit?: boolean }) {
  const { data, period, setPeriod } = useApp()
  const [span, setSpan] = useState(12),
    [hover, setHover] = useState<number | null>(null)
  const year = period.length === 4,
    n = year ? 12 : span
  const rows = Array.from({ length: n }, (_, i) => {
    const s = year ? period + '-' + String(i + 1).padStart(2, '0') : periodOffset(period, i + 1 - n)
    return { s, ...summarize(data.entries, s) }
  })
  const values = rows.flatMap((r) => (profit ? [r.profit] : [r.income, r.cost]))
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values)
  const pow = 10 ** Math.floor(Math.log10((max - min || 400000) / 4))
  const step = Math.ceil((max - min || 400000) / 4 / pow) * pow
  const floor = Math.floor(min / step) * step,
    ceil = Math.ceil(max / step) * step || (!floor ? 4 * step : 0)
  const ticks = Array.from({ length: Math.round((ceil - floor) / step) + 1 }, (_, i) => ceil - i * step)
  const x = (i: number) => (i * 600) / (n - 1),
    y = (v: number) => 180 - ((v - floor) / (ceil - floor)) * 180
  function path(key: 'income' | 'cost' | 'profit') {
    return rows
      .map((r, i) => {
        if (!i) return 'M0 ' + y(r[key])
        const a = x(i - 1),
          b = x(i),
          m = (a + b) / 2
        return (
          'C' + m + ' ' + y(rows[i - 1][key]) + ' ' + m + ' ' + y(r[key]) + ' ' + b + ' ' + y(r[key])
        )
      })
      .join(' ')
  }
  const k = profit ? 'profit' : 'income',
    point = hover === null ? null : rows[hover]
  return (
    <section className="panel chart">
      <div className="panelhead">
        <h2>{profit ? 'Gewinnentwicklung' : 'Umsatzentwicklung'}</h2>
        {year ? (
          <span className="muted">{period}</span>
        ) : (
          <select
            aria-label="Diagrammzeitraum"
            className="smallselect"
            value={span}
            onChange={(e) => {
              setHover(null)
              setSpan(+e.target.value)
            }}
          >
            <option value="12">12 Monate</option>
            <option value="6">6 Monate</option>
            <option value="3">3 Monate</option>
          </select>
        )}
      </div>
      <div className="legend">
        <span>{profit ? 'Gewinn' : 'Einnahmen'}</span>
        {!profit && <span>Ausgaben</span>}
      </div>
      <div className="plot" onMouseLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <div key={v} className="gridline" style={{ top: y(v) / 1.8 + '%' }}>
            <span>{(v / 100).toLocaleString('de-DE')} €</span>
          </div>
        ))}
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="tint" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--primary)" stopOpacity=".14" />
              <stop offset="1" stopColor="var(--primary)" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path d={path(k) + ' L600 180 L0 180Z'} fill="url(#tint)" />
          {!profit && (
            <path
              d={path('cost')}
              stroke="#96a1b7"
              fill="none"
              strokeWidth="2"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path
            d={path(k)}
            stroke="var(--primary)"
            fill="none"
            strokeWidth="2.6"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {rows.map((r, i) => (
          <button
            onClick={() => setPeriod(r.s)}
            key={r.s}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            onMouseEnter={() => setHover(i)}
            className="chartpoint"
            style={{ left: x(i) / 6 + '%', width: 100 / (n - 1) + '%' }}
            aria-label={monthLabel(r.s) + ' ' + money(r[k])}
          >
            <i style={{ top: y(r[k]) / 1.8 + '%', opacity: i === hover || i === n - 1 ? 1 : 0 }} />
            {(n <= 6 || i % 2 === 0 || i === n - 1) && <span>{monthLabel(r.s).slice(0, 3)}</span>}
            {n > 6 && i % 2 !== 0 && i !== n - 1 && (
              <span className="extra">{monthLabel(r.s).slice(0, 3)}</span>
            )}
          </button>
        ))}
        {point && hover !== null && (
          <div
            className="tooltip"
            style={{ left: 'clamp(0px, ' + x(hover) / 6 + '% - 65px, 100% - 148px)' }}
          >
            <b>{monthLabel(point.s)}</b>
            <div>
              {profit ? 'Gewinn' : 'Ein'} <b>{money(point[k])}</b>
            </div>
            {!profit && (
              <div>
                Aus <b>{money(point.cost)}</b>
              </div>
            )}
            {!profit && (
              <div>
                Gewinn <b>{money(point.profit)}</b>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
function OpenList({ full = false }: { full?: boolean }) {
  const { data } = useApp(),
    rows = outstanding(data),
    due = rows.filter((d) => d.due && d.due < data.today)
  return (
    <section className="panel openlist">
      <div className="panelhead">
        <h2>
          Offene Rechnungen <span className="count">{rows.length}</span>
        </h2>
        <Button variant="ghost" size="icon" asChild>
          <a href="#rechnungen/offen" aria-label="Alle offenen Rechnungen">
            <ArrowRight />
          </a>
        </Button>
      </div>
      <div className="total-open">{money(rows.reduce((s, d) => s + balance(d, data.entries), 0))}</div>
      <div className="late">
        {due.length ? (
          <span className="red">
            {due.length} überfällig · {money(due.reduce((s, d) => s + balance(d, data.entries), 0))}
          </span>
        ) : (
          'Keine überfälligen Rechnungen'
        )}
      </div>
      {(full ? rows : rows.slice(0, 3)).map((d) => (
        <a href={'#rechnungen/' + d.id} key={d.id} className="openrow">
          <i className={d.due && d.due < data.today ? 'late-dot' : ''} />
          <div>
            <b>{d.snapshot.customer.name}</b>
            <small>
              {d.number} · {dateDE(d.due)}
            </small>
          </div>
          <strong>{money(balance(d, data.entries))}</strong>
        </a>
      ))}
      {!rows.length && <Empty>Alle Forderungen ausgeglichen.</Empty>}
    </section>
  )
}
export function Dashboard() {
  const { data, period } = useApp()
  const summary = summarize(data.entries, period)
  const rows = summary.rows.slice(0, 6)
  return (
    <Page
      title="Übersicht"
      actions={
        <>
          <Period />
          <NewMenu />
        </>
      }
    >
      {(!data.config.address ||
        (data.config.small && !data.config.taxNo && !data.config.vatId && !data.config.kuId)) && (
        <div className="notice">
          {data.config.small
            ? 'Kleinunternehmer (§ 19 UStG) · Ergänze Anschrift und Steuerangaben vor der ersten Rechnung.'
            : 'Ergänze deine Unternehmensdaten für die erste Rechnung.'}
          <a href="#einstellungen">
            Daten ergänzen <ArrowRight />
          </a>
        </div>
      )}
      <Metrics />
      <div className="dashboardgrid">
        <Chart />
        <OpenList />
      </div>
      <section className="panel">
        <div className="panelhead">
          <h2>Letzte Buchungen</h2>
          <Button asChild size="sm" variant="link">
            <a href="#auswertungen/buchungen">
              Alle anzeigen <ArrowRight />
            </a>
          </Button>
        </div>
        <EntryTable compact rows={rows} after={balancesAfter(rows, summary.profit)} />
      </section>
    </Page>
  )
}
function Group({ title, items }: { title: string; items: [string, number][] }) {
  const max = Math.max(1, ...items.map(([, v]) => Math.abs(v)))
  return (
    <section className="panel">
      <div className="panelhead">
        <h2>{title}</h2>
      </div>
      {!items.length && <Empty>Keine Buchungen in diesem Zeitraum.</Empty>}
      {items.map(([name, n]) => (
        <div className="barrow" key={name}>
          <div>
            {name}
            <b>{money(n)}</b>
          </div>
          <div>
            <i style={{ width: (Math.abs(n) * 100) / max + '%' }} />
          </div>
        </div>
      ))}
    </section>
  )
}
export function Reports({ ledger }: { ledger: boolean }) {
  const { data, period, setPeriod } = useApp(),
    r = report(data, period)
  const url = '/api/report/' + period
  const year = period.slice(0, 4)
  const total = summarize(data.entries, year)
  return (
    <Page
      back={ledger ? 'auswertungen' : undefined}
      title={ledger ? 'Alle Buchungen' : 'Auswertungen'}
      actions={
        <>
          <Period />
          {!ledger && (
            <>
              <Button variant="outline" asChild>
                <a href="#finanzen">BWA &amp; EÜR</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={url + '?csv'}>
                  <FileSpreadsheet />
                  CSV
                </a>
              </Button>
              <Button asChild>
                <a href={url}>
                  <Download />
                  PDF
                </a>
              </Button>
            </>
          )}
        </>
      }
    >
      <Metrics />
      {ledger ? (
        <section className="panel">
          <EntryTable rows={r.rows} />
        </section>
      ) : (
        <>
          <Chart profit />
          <div className="split">
            <Group title="Umsatz nach Kunden" items={r.byCustomer} />
            <Group title="Ausgaben nach Kategorien" items={r.byCategory} />
          </div>
          <section className="panel">
            <div className="panelhead">
              <h2>Einnahmenüberschuss {year}</h2>
              <span className="muted">
                {data.config.small ? 'Ohne Vorsteuerabzug · § 19 UStG' : 'Vereinfacht · brutto'}
              </span>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Monat</th>
                    <th className="numeric">Einnahmen</th>
                    <th className="numeric">Ausgaben</th>
                    <th className="numeric">Gewinn</th>
                  </tr>
                </thead>
                <tbody>
                  {[...r.series, { label: 'Gesamt', ...total }].map((s, i) => (
                    <tr key={s.label}>
                      <td>
                        <button
                          className="textlink"
                          onClick={() =>
                            setPeriod(i === 12 ? year : year + '-' + String(i + 1).padStart(2, '0'))
                          }
                        >
                          {s.label}
                        </button>
                      </td>
                      <td className="numeric">{money(s.income)}</td>
                      <td className="numeric">{money(s.cost)}</td>
                      <td className="numeric amount">{money(s.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <OpenList full />
          <section className="panel">
            <div className="panelhead">
              <h2>Buchungen</h2>
            </div>
            <EntryTable rows={r.rows} />
          </section>
        </>
      )}
    </Page>
  )
}
