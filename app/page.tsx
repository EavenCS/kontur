'use client'
import { useState, useEffect, useRef, type FormEvent } from 'react'
import {
  LayoutDashboard,
  Users,
  FileText,
  Files,
  ArrowDownLeft,
  ArrowUpRight,
  ReceiptText,
  Package,
  ChartColumn,
  Calculator,
  Settings as Cog,
  LogOut,
  Menu,
  X,
  Search,
  Building2,
  Check,
  ChevronRight,
} from 'lucide-react'
import {
  Context,
  Button,
  Field,
  values,
  go,
  docLink,
  matches,
  SearchBox,
  Empty,
  type Modal,
} from '@/components/shared'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Finance } from '@/components/finance'
import { Dashboard, Reports } from '@/components/dashboard'
import { Documents, Records, Directory, CustomerDetail, RecordDialog } from '@/components/records'
import { Editor, DocumentDetail } from '@/components/documents'
import { Onboarding } from '@/components/onboarding'
import { Settings } from '@/components/settings'
import { type Data, customerNumber, today } from '@/lib/model'
const pages = [
  ['uebersicht', 'Übersicht', LayoutDashboard],
  ['kunden', 'Kunden', Users],
  ['angebote', 'Angebote', Files],
  ['rechnungen', 'Rechnungen', FileText],
  ['einnahmen', 'Einnahmen', ArrowDownLeft],
  ['ausgaben', 'Ausgaben', ArrowUpRight],
  ['belege', 'Belege', ReceiptText],
  ['produkte', 'Produkte & Leistungen', Package],
  ['auswertungen', 'Auswertungen', ChartColumn],
  ['finanzen', 'BWA & EÜR', Calculator],
  ['einstellungen', 'Einstellungen', Cog],
] as const

function Brand() {
  return (
    <div className="brand">
      <svg width="30" height="30" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="9" fill="currentColor" />
        <path fill="#fff" d="M8 9h5v18H8zM15 14l6-5h7l-10 9 10 9h-7l-6-5z" />
      </svg>
      Kontur
    </div>
  )
}
function View({ path }: { path: string }) {
  const [page, id, sub] = path.split('/')
  switch (page) {
    case 'kunden':
      return id ? <CustomerDetail id={id} /> : <Directory />
    case 'produkte':
      return <Directory product />
    case 'angebote':
    case 'rechnungen': {
      const invoice = page === 'rechnungen'
      if (id === 'neu' || sub === 'bearbeiten') return <Editor id={id} invoice={invoice} client={sub} />
      if (id && id !== 'offen') return <DocumentDetail id={id} />
      return <Documents invoice={invoice} openOnly={id === 'offen'} />
    }
    case 'belege':
    case 'einnahmen':
    case 'ausgaben':
      return <Records kind={page === 'belege' ? 'archive' : page === 'einnahmen' ? 'in' : 'out'} />
    case 'auswertungen':
      return <Reports ledger={id === 'buchungen'} />
    case 'finanzen':
      return <Finance tax={id === 'euer'} />
    case 'einstellungen':
      return <Settings tab={id || ''} />
    default:
      return <Dashboard />
  }
}
function GlobalSearch({ data, open }: { data: Data; open: (m: Modal | null) => void }) {
  const [q, set] = useState('')
  const choices: [string, string, () => void][] = [
    ...pages.map(([path, label]): [string, string, () => void] => [label, 'Bereich', () => go(path)]),
    ...data.customers.map((c): [string, string, () => void] => [
      c.name,
      customerNumber(c.number),
      () => go('kunden/' + c.id),
    ]),
    ...data.docs.map((d): [string, string, () => void] => [
      d.number || 'Entwurf',
      d.snapshot.customer.name,
      () => go(docLink(d.kind, d.id)),
    ]),
    ...data.entries.map((e): [string, string, () => void] => [
      e.description,
      e.partner,
      () =>
        e.documentId
          ? go('rechnungen/' + e.documentId)
          : open({ name: 'entry', kind: e.kind, id: e.id }),
    ]),
    ...data.receipts.map((r): [string, string, () => void] => [
      r.name,
      'Beleg',
      () => open({ name: 'preview', id: r.id }),
    ]),
    ...data.products.map((p): [string, string, () => void] => [
      p.name,
      'Produkt',
      () => open({ name: 'product', id: p.id }),
    ]),
  ]
  const results = choices.filter(([a, b]) => matches(q, a, b)).slice(0, 30)
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) open(null)
      }}
    >
      <DialogContent>
        <DialogTitle>Suche</DialogTitle>
        <SearchBox value={q} onChange={set} />
        <div className="results">
          {results.map(([a, b, fn], i) => (
            <button
              key={i}
              onClick={() => {
                open(null)
                fn()
              }}
            >
              {a}
              <small>{b}</small>
            </button>
          ))}
          {!results.length && <Empty>Keine Treffer.</Empty>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
type Auth = { business: boolean; setup: boolean; needsToken: boolean }
export default function App() {
  const [state, setState] = useState<Data | Auth | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [toast, notify] = useState('')
  const [route, routeTo] = useState(''),
    [period, setPeriod] = useState(''),
    [mobile, showMenu] = useState(false),
    [modal, setModal] = useState<Modal | null>(null)
  const [demo, demoMode] = useState(false)
  const onboarding =
    !!state &&
    'today' in state &&
    (state.config.onboardingStep > 0 || route === 'einstellungen/einrichtung')
  const lock = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  function open(m: Modal | null) {
    setError('')
    setModal(m)
    showMenu(false)
  }
  const refreshId = useRef(0)
  async function refresh() {
    const id = ++refreshId.current
    const res = await fetch('/api/state', { cache: 'no-store' })
    const next = await res.json()
    if (id !== refreshId.current) return
    if (!res.ok) throw Error(next.error || 'Daten nicht verfügbar.')
    setState(next)
    if (next.today) setPeriod((v) => v || next.today.slice(0, 7))
    else {
      setModal(null)
      setPeriod('')
    }
  }
  useEffect(() => {
    const change = () => {
      routeTo(location.hash.slice(1) || 'uebersicht')
      window.scrollTo(0, 0)
      open(null)
    }
    change()
    window.addEventListener('hashchange', change)
    refresh().catch((e) => setError(e.message))
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (onboarding || !['uebersicht', 'auswertungen', 'finanzen'].includes(route.split('/')[0])) return
    function updateSummary() {
      if (lock.current || document.visibilityState === 'hidden') return
      refresh().catch((e) => setError(e.message))
    }
    if (state && 'today' in state) updateSummary()
    window.addEventListener('focus', updateSummary)
    document.addEventListener('visibilitychange', updateSummary)
    return () => {
      window.removeEventListener('focus', updateSummary)
      document.removeEventListener('visibilitychange', updateSummary)
    }
  }, [route, onboarding])
  useEffect(() => {
    if (onboarding) return
    function handle(e: KeyboardEvent) {
      if (e.key === 'Escape') showMenu(false)
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !modal) {
        e.preventDefault()
        open({ name: 'search' })
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [modal, onboarding])
  async function run(body: unknown, success: string, file?: File, path = 'save') {
    if (lock.current) return null
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      if (file) {
        form.set('data', JSON.stringify(body))
        form.set('file', file)
      }
      const res = await fetch('/api/' + path, {
        method: 'POST',
        headers: { 'X-Kontur': '1', ...(!file ? { 'Content-Type': 'application/json' } : {}) },
        body: file ? form : JSON.stringify(body),
      })
      const value = await res.json()
      if (!res.ok) {
        if (res.status === 401) await refresh()
        throw Error(value.error)
      }
      await refresh()
      if (['logout', 'restore', 'password'].includes(path)) {
        go('uebersicht')
        demoMode(false)
      }
      if (success) {
        notify(success)
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => notify(''), 3200)
      }
      return value
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bitte Verbindung prüfen.')
      return null
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  useEffect(() => {
    const tick = setInterval(
      () => setState((s) => (s && 'today' in s && s.today !== today() ? { ...s, today: today() } : s)),
      60000,
    )
    return () => clearInterval(tick)
  }, [])
  if (!state)
    return (
      <main className="auth">
        <Brand />
        {error ? (
          <div className="error">
            {error}
            <button onClick={() => location.reload()}>Erneut versuchen</button>
          </div>
        ) : (
          <div className="loading" />
        )}
      </main>
    )
  const feedback = toast && (
    <div className="toast" role="status">
      <Check />
      {toast}
    </div>
  )
  if ('setup' in state) {
    const { setup, needsToken, business } = state
    function login(e: FormEvent<HTMLFormElement>) {
      const v = values(e)
      if (setup && v.password !== v.confirm) return setError('Die Passwörter stimmen nicht überein.')
      run({ ...v, demo }, '', undefined, setup ? 'setup' : 'login')
    }
    return (
      <main className="auth">
        <section className="auth-box">
          <Brand />
          <h1>
            {setup
              ? business
                ? 'Deinen Betrieb einrichten'
                : 'Kontur einrichten'
              : 'Willkommen zurück'}
          </h1>
          <form onSubmit={login} className="stack">
            {setup && needsToken && (
              <Field label="Einrichtungscode">
                <input name="setupToken" type="password" required />
              </Field>
            )}
            {setup && !demo && (
              <Field label="Firma oder Name">
                <input name="company" maxLength={120} required autoComplete="organization" />
              </Field>
            )}
            <Field label="Benutzername">
              <input required name="username" minLength={2} maxLength={64} autoComplete="username" />
            </Field>
            <Field label={setup ? 'Passwort (mind. 12 Zeichen)' : 'Passwort'}>
              <input
                required
                name="password"
                type="password"
                minLength={setup ? 12 : 1}
                maxLength={256}
                autoComplete={setup ? 'new-password' : 'current-password'}
              />
            </Field>
            {setup && (
              <>
                <Field label="Passwort wiederholen">
                  <input type="password" name="confirm" required autoComplete="new-password" />
                </Field>
                {business ? (
                  <p className="muted">
                    Danach richtest du dein Unternehmen, die Besteuerung und die Bankverbindung ein.
                  </p>
                ) : (
                  <label className="checkbox">
                    <input type="checkbox" checked={demo} onChange={(e) => demoMode(e.target.checked)} />
                    Mit Beispieldaten starten
                  </label>
                )}
                {demo && (
                  <small>
                    Für einen Testbetrieb. Die Beispieldaten bleiben dauerhaft in dieser Datenbank.
                  </small>
                )}
              </>
            )}
            {error && (
              <div role="alert" className="error">
                {error}
              </div>
            )}
            <Button disabled={busy}>
              {busy ? 'Bitte warten …' : setup ? 'Zugang einrichten' : 'Anmelden'}
              <ChevronRight />
            </Button>
          </form>
        </section>
        {feedback}
      </main>
    )
  }
  const data = state,
    active = route.split('/')[0]
  const context = { data, busy, error, setError, open, run, period, setPeriod, refresh }
  if (onboarding)
    return (
      <Context.Provider value={context}>
        <Onboarding brand={<Brand />} />
      </Context.Provider>
    )
  return (
    <Context.Provider value={context}>
      <div className="mobilebar">
        <Brand />
        <Button size="icon" variant="ghost" aria-label="Menü öffnen" onClick={() => showMenu(true)}>
          <Menu />
        </Button>
      </div>
      {mobile && (
        <button aria-label="Menü schließen" className="mobileback" onClick={() => showMenu(false)} />
      )}
      <aside className={'sidebar ' + (mobile ? 'visible' : '')}>
        <div className="between">
          <Brand />
          {mobile && (
            <Button variant="ghost" size="icon" aria-label="Schließen" onClick={() => showMenu(false)}>
              <X />
            </Button>
          )}
        </div>
        <button className="quicksearch" onClick={() => open({ name: 'search' })}>
          <Search />
          Suche <kbd>⌘ K</kbd>
        </button>
        <nav>
          {pages.map(([path, label, Icon], i) => (
            <div className={'navitem nav' + i} key={path}>
              {i === 2 && <small>Verkauf</small>}
              {i === 4 && <small>Buchhaltung</small>}
              {i === 7 && <div className="separator" />}
              <a
                onClick={() => showMenu(false)}
                aria-current={path === active ? 'page' : undefined}
                href={'#' + path}
              >
                <Icon />
                {label}
              </a>
            </div>
          ))}
        </nav>
        <div className="user">
          <span className="avatar">
            {(data.config.company || data.user)
              .split(/\s+/)
              .slice(0, 2)
              .map((s) => s.slice(0, 1).toUpperCase())
              .join('')}
          </span>
          <div>
            <b>{data.config.company || data.user}</b>
            <small>
              {data.user}
              {data.demo ? ' · Demo' : data.config.small ? ' · § 19 UStG' : ''}
            </small>
          </div>
          <Button
            aria-label="Abmelden"
            title="Abmelden"
            size="icon"
            variant="ghost"
            onClick={() => run({}, '', undefined, 'logout')}
          >
            <LogOut />
          </Button>
        </div>
      </aside>
      <main className="main">
        <div className="content">
          {error && !modal && (
            <div role="alert" className="error floating">
              {error}
              <button onClick={() => setError('')} aria-label="Hinweis schließen">
                <X />
              </button>
            </div>
          )}
          <View key={route} path={route} />
        </div>
      </main>
      {modal &&
        (modal.name === 'search' ? (
          <GlobalSearch data={data} open={open} />
        ) : (
          <RecordDialog key={modal.name + modal.id} modal={modal} />
        ))}
      {feedback}
    </Context.Provider>
  )
}
