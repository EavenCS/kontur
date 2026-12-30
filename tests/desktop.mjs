// Startet den Mac-Dienst mit einem temporären, vom Betrieb getrennten Datenbestand.
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'kontur-desktop-'))
const env = {
  ...process.env,
  DATABASE_URL: 'file:../data/kontur.db',
  KONTUR_BETRIEB: '1',
  APP_ORIGIN: '',
  SETUP_TOKEN: '',
  CHECKPOINT_DISABLE: '1',
  NEXT_TELEMETRY_DISABLED: '1',
}
const timeout = setTimeout(() => {
  throw Error('Desktop-Test nicht rechtzeitig abgeschlossen')
}, 60000)
let child
try {
  for (const name of [
    'scripts',
    'prisma',
    'forms',
    '.next',
    'package.json',
    'next.config.mjs',
    '.env.example',
  ])
    fs.cpSync(name, path.join(cwd, name), { recursive: true, filter: (f) => !f.includes('.next/cache') })
  fs.symlinkSync(path.resolve('node_modules'), path.join(cwd, 'node_modules'), 'dir')
  execFileSync(process.execPath, ['scripts/init.mjs'], { cwd, env })
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    cwd,
    env,
  })
  child = spawn(process.execPath, ['scripts/desktop.mjs'], {
    cwd,
    env,
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const lines = createInterface({ input: child.stdout })
  let base = '',
    cookie = ''
  for await (const line of lines) {
    if (!line.startsWith('KONTUR ')) continue
    const [, port, secret] = line.split(' ')
    base = 'http://127.0.0.1:' + port
    cookie = 'kontur-window=' + secret
    break
  }
  assert.ok(base)
  const headers = () => ({ origin: base, cookie, 'X-Kontur': '1' })
  const read = async (route) => fetch(base + '/api/' + route, { headers: headers() })
  const post = async (route, body) =>
    fetch(base + '/api/' + route, {
      method: 'POST',
      headers: headers(),
      body: body instanceof FormData ? body : JSON.stringify(body),
    })
  assert.equal((await fetch(base + '/api/state')).status, 403)
  const page = await fetch(base, { headers: headers() })
  assert.equal(page.status, 200)
  assert.ok((await page.text()).includes('Kontur'))
  assert.ok((await (await read('state')).json()).business)
  assert.equal((await post('import/preview', {})).status, 401)
  const password = randomUUID()
  const login = await post('setup', { company: 'Nur Test', username: 'test', password })
  assert.equal(login.status, 200)
  cookie += '; ' + login.headers.get('set-cookie').split(';')[0]
  execFileSync(process.execPath, [path.resolve('scripts/import-beispiel.mjs')], { cwd, env })
  const demo = new FormData()
  demo.set('options', JSON.stringify({ payments: true, receiptPayments: true }))
  demo.append(
    'files',
    new Blob([fs.readFileSync(path.join(cwd, 'privat/kontur-beispiel.zip'))]),
    'kontur-beispiel.zip',
  )
  const example = await (await post('import/preview', demo)).json()
  assert.deepEqual(
    [
      example.payments,
      example.income,
      example.expenses,
      example.cost,
      example.rows.filter((row) => row.state === 'ready').length,
    ],
    [1, 12000, 1, 1190, 3],
    JSON.stringify(example.rows),
  )
  const upload = (token, amount = '23,41') => {
    const f = new FormData()
    f.append(
      'files',
      new Blob([
        'Rechnungsnummer;Kunde;Datum;Betrag;Status\nRE-ALT;Kontur Test;01.01.2020;' +
          amount +
          ';bezahlt',
      ]),
      'Rechnungen.csv',
    )
    f.set('options', JSON.stringify({ noPdf: true, token }))
    return post('import/' + (token ? 'commit' : 'preview'), f)
  }
  const preview = await (await upload()).json()
  assert.equal(preview.rows.filter((r) => r.state === 'ready').length, 2)
  assert.equal((await upload(preview.token, '27,00')).status, 400)
  const before = await (await read('state')).json()
  assert.equal(before.customers.length, 0)
  assert.equal(before.backups.length, 0)
  const saved = await (await upload(preview.token)).json()
  assert.ok(saved.backup)
  assert.equal((await upload(preview.token)).status, 400)
  const after = await (await read('state')).json()
  assert.equal(after.entries.length, 0)
  assert.equal(after.docs[0].snapshot.papierkram.previous, 2341)
  assert.equal((await read('pdf/' + after.docs[0].id)).status, 400)
  for (const action of ['cancel', 'duplicate', 'payment'])
    assert.equal(
      (
        await post('save', {
          action,
          id: after.docs[0].id,
          version: 1,
          reason: 'Test',
          date: '2020-01-03',
          amount: 100,
        })
      ).status,
      400,
    )
  const restore = await post('restore', { name: saved.backup, current: password })
  assert.equal(restore.status, 200)
  const again = await post('login', { username: 'test', password })
  cookie = cookie.split(';')[0] + '; ' + again.headers.get('set-cookie').split(';')[0]
  const restored = await (await read('state')).json()
  assert.equal(restored.docs.length, 0)
  assert.equal(restored.customers.length, 0)
  const receiptUpload = async (receiptPayments, token) => {
    const form = new FormData()
    const file = (name, value) => form.append('files', new Blob([value]), name)
    file(
      'Belege.csv',
      [
        'Belegnummer;Gegenstand;Lieferant;Datum;Zahlung am;Status;USt.;Brutto;Privatanteil;Kategorien',
        'B-10;Cloud;Anbieter;02.01.2026;2026-01-03;paid;-1,90;-11,90;0;Software',
        'B-11;Leistung;;02.01.2026;2026-01-04;paid;0,00;70,00;0;Umsatz',
        'B-12;Storno;;02.01.2026;2026-01-04;canceled;0,00;-8,00;0;Test',
        'B-13;Unklar;;02.01.2026;2026-01-04;paid;0,00;-3,00;0;Test',
      ].join('\n'),
    )
    file(
      'Zahlungseingänge.csv',
      [
        'Buchung;Kundennummer;Rechnungsnummer;Belegnummer;Datum;Betrag',
        'Ausgabe;;;B-10;2026-01-03;-11,90',
        'Einnahme;;;B-11;2026-01-04;70,00',
        'Storno;;;B-12;2026-01-04;-8,00',
        'Abweichung;;;B-13;2026-01-04;-6,00',
      ].join('\n'),
    )
    for (const n of [10, 11, 12, 13]) file('B-' + n + '_1.pdf', '%PDF-1.6\nTest ' + n + '\n%%EOF')
    form.set('options', JSON.stringify({ receiptPayments, token }))
    return (await post('import/' + (token ? 'commit' : 'preview'), form)).json()
  }
  const fresh = await receiptUpload(true)
  assert.deepEqual([fresh.expenses, fresh.cost, fresh.payments, fresh.income], [1, 1190, 1, 7000])
  assert.equal(fresh.rows.filter((r) => r.state === 'check').length, 2)
  const archive = await receiptUpload(false)
  assert.ok((await receiptUpload(false, archive.token)).backup)
  assert.equal((await (await read('state')).json()).entries.length, 0)
  // An existing receipt can be linked later, without copying the PDF.
  const link = await receiptUpload(true)
  assert.ok((await receiptUpload(true, link.token)).backup)
  const state = await (await read('state')).json()
  assert.equal(state.receipts.length, 3)
  assert.equal(state.entries.length, 2)
  assert.equal(new Set(state.entries.map((e) => e.receiptId)).size, 2)
  assert.equal((await receiptUpload(true)).rows.filter((r) => r.state === 'ready').length, 0)
  const item = state.entries.find((e) => e.kind === 'out')
  assert.equal(item.vat, 190)
  const part = { line: 51, amount: 1190, title: 'Cloud', acquired: '' }
  const alloc = {
    action: 'taxParts',
    year: '2026',
    id: item.id,
    version: item.version,
    revision: '',
    parts: [part],
  }
  assert.equal((await post('save', { ...alloc, parts: [{ ...part, amount: 42 }] })).status, 400)
  assert.equal((await post('save', { ...alloc, parts: [{ ...part, line: 12 }] })).status, 400)
  assert.equal((await post('save', alloc)).status, 200)
  assert.equal((await post('save', alloc)).status, 400)
  const swap = {
    ...item,
    tax: 0,
    action: 'entry',
    replaceReceipt: item.receiptId,
    receiptId: state.receipts.find((r) => r.name === 'B-13_1.pdf').id,
  }
  assert.equal((await post('save', { ...swap, receiptId: '' })).status, 400)
  assert.equal((await post('save', { ...swap, receiptId: item.receiptId })).status, 400)
  assert.equal(
    (await post('save', { ...swap, receiptId: state.entries.find((e) => e.kind === 'in').receiptId }))
      .status,
    400,
  )
  assert.equal((await post('save', swap)).status, 200)
  assert.equal((await post('save', swap)).status, 409)
  const changed = await (await read('state')).json()
  assert.deepEqual(
    changed.entries.find((e) => e.id === item.id),
    { ...item, receiptId: swap.receiptId, version: item.version + 1 },
  )
  assert.equal(changed.entries.length, state.entries.length)
  const savedAllocation = JSON.parse(
    changed.history.find((h) => h.ref === item.id && h.action === 'EÜR · Zuordnung').details,
  )
  assert.deepEqual(savedAllocation.parts, [part])
  assert.equal(savedAllocation.version, item.version + 1)
  assert.equal(savedAllocation.review, true)
  assert.equal((await read('euer/2025')).status, 400)
  for (const name of ['bwa/2026-01', 'euer/2026']) {
    const pdf = await read(name)
    assert.equal(pdf.status, 200)
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      '%PDF-',
    )
    const csv = await (await read(name + '?csv')).text()
    assert.ok(csv.includes('58,10'))
  }
  // Check the public example end to end alongside the unrelated 58.10 EUR above.
  const secondPreview = await (await post('import/preview', demo)).json()
  demo.set(
    'options',
    JSON.stringify({ payments: true, receiptPayments: true, token: secondPreview.token }),
  )
  assert.ok((await (await post('import/commit', demo)).json()).backup)
  const withExample = await (await read('state')).json()
  assert.equal(withExample.entries.length, changed.entries.length + 2)
  assert.equal(withExample.customers.length, changed.customers.length + 1)
  assert.equal(withExample.docs.length, changed.docs.length + 1)
  assert.equal(withExample.receipts.length, changed.receipts.length + 1)
  const report = await (await read('bwa/2026-01?csv')).text()
  assert.ok(report.includes('166,20'))
  demo.set('options', JSON.stringify({ payments: true, receiptPayments: true }))
  const repeat = await (await post('import/preview', demo)).json()
  assert.equal(repeat.rows.filter((row) => row.state === 'ready').length, 0)
  console.log('Beispiel-ZIP mit Vorschau, Import, BWA und Wiederholungsprüfung erfolgreich')
  console.log(
    'Belegzahlungen, Storno, Wiederholung, EÜR-Zuordnungen und beide PDF- und CSV-Exporte geprüft.',
  )
  console.log(
    'Mac-Dienst, Zugang, Vorschau, geänderte Datei, Wiederholung, Zahlungsschutz und Wiederherstellung erfolgreich',
  )
} finally {
  if (child?.exitCode === null) {
    const done = once(child, 'exit')
    child.stdin.end()
    await done
  }
  clearTimeout(timeout)
  fs.rmSync(cwd, { recursive: true, force: true })
}
