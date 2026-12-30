import { zipSync, strToU8 } from 'fflate'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn, execFileSync, type ChildProcess } from 'node:child_process'
import { chromium, type Page } from 'playwright'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { today } from '../lib/model'
const password = randomBytes(18).toString('hex')
const artifacts = process.env.TEST_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(), 'kontur-test-'))
fs.mkdirSync(artifacts, { recursive: true })
const port = Number(process.env.TEST_PORT || 39471)
const base = 'http://127.0.0.1:' + port
let server: ChildProcess, dir: string
const env = {
  ...process.env,
  PORT: String(port),
  NEXT_TELEMETRY_DISABLED: '1',
  APP_ORIGIN: '',
  KONTUR_BETRIEB: '1',
  SETUP_TOKEN: '',
  BIND_ADDRESS: '127.0.0.1',
  DATABASE_URL: 'file:../data/kontur.db',
}
async function start(fresh = true) {
  if (fresh) {
    dir = fs.mkdtempSync(path.join(artifacts, 'app-'))
    for (const name of [
      '.next',
      'forms',
      'prisma',
      'scripts',
      'next.config.mjs',
      'package.json',
      '.env.example',
    ]) {
      fs.cpSync(name, path.join(dir, name), {
        recursive: true,
        filter: (f) => !f.includes('.next/cache'),
      })
    }
    fs.symlinkSync(path.resolve('node_modules'), path.join(dir, 'node_modules'), 'dir')
    execFileSync(process.execPath, ['scripts/init.mjs'], { cwd: dir, env })
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
      cwd: dir,
      env,
    })
  }
  server = spawn(process.execPath, ['scripts/server.mjs'], { cwd: dir, env, stdio: 'inherit' })
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw Error('Testserver konnte nicht starten')
    try {
      if ((await fetch(base + '/api/state')).ok) return
    } catch {}
    await delay(250)
  }
  throw Error('Zeitüberschreitung')
}
async function stop() {
  if (server?.exitCode === null) {
    const done = once(server, 'exit')
    server.kill('SIGTERM')
    await done
  }
}
async function test() {
  const browser = await chromium.launch({ channel: process.env.TEST_CHROME || 'chrome', headless: true })
  let page!: Page
  const errors: string[] = []
  async function setup(demo = false) {
    env.KONTUR_BETRIEB = demo ? '0' : '1'
    await start()
    page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE' })
    page.setDefaultTimeout(7500)
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 200))
    })
    page.on('response', async (r) => {
      if (r.status() >= 400 && r.url().includes('/api/'))
        console.log(r.status(), await r.text().catch(() => ''))
    })
    await page.goto(base)
    await page.getByText(demo ? 'Kontur einrichten' : 'Deinen Betrieb einrichten').waitFor()
    if (!demo) {
      assert.equal(await page.getByText('Mit Beispieldaten starten').count(), 0)
      await shot('betrieb')
    }
    if (demo) await page.getByText('Mit Beispieldaten starten').click()
    else await fill('company', 'Büro Elsner')
    await fill('username', 'tester')
    await fill('password', password)
    await fill('confirm', password)
    await button('Zugang einrichten')
    if (!demo) {
      await title('Wie heißt dein Unternehmen?')
      assert.equal(await page.locator('[name=company]').inputValue(), 'Büro Elsner')
      await shot('einrichtung-firma')
      await button('Weiter')
      assert.equal((await state()).config.onboardingStep, 1)
      await fill('address', 'Rosenweg 3\n04109 Leipzig')
      await button('Weiter')
      await title('Wie rechnest du ab?')
      await page.reload()
      await title('Wie rechnest du ab?')
      assert.equal((await state()).config.onboardingStep, 2)
      await shot('einrichtung-steuern')
      await page.getByRole('radio', { name: /Regelbesteuerung/ }).check()
      assert.equal(await page.locator('[name=kuId]').count(), 0)
      await page.getByRole('radio', { name: /Kleinunternehmerregelung/ }).check()
      await fill('taxNo', '000/000/00000')
      await button('Weiter')
      await title('Wie möchtest du bezahlt werden?')
      await fill('accountHolder', 'Testbetrieb')
      await fill('bank', 'Musterbank')
      await fill('iban', 'DE00')
      await button('Einrichtung abschließen')
      await page
        .getByRole('alert')
        .getByText(/Format der IBAN/)
        .waitFor()
      await button('Zurück')
      await title('Wie rechnest du ab?')
      await button('Weiter')
      await title('Wie möchtest du bezahlt werden?')
      assert.equal(await page.locator('[name=iban]').inputValue(), 'DE00')
      await fill('iban', 'de00 0000 0000 0000 0000 00')
      await fill('bic', 'musterxx')
      await button('Zurück')
      await title('Wie rechnest du ab?')
      await button('Weiter')
      await title('Wie möchtest du bezahlt werden?')
      await page
        .locator('.footer-demo-paper')
        .getByText(/MUSTERXX/)
        .waitFor()
      await shot('einrichtung-bank')
      await button('Einrichtung abschließen')
    }
    await title('Übersicht')
    assert.equal((await state()).config.onboardingStep, 0)
  }
  const fill = (name: string, value: string) => page.locator('form [name="' + name + '"]').fill(value)
  const button = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const link = (name: string) => page.getByRole('link', { name, exact: true }).first().click()
  const title = (name: string) =>
    page.getByRole('heading', { name, exact: true }).first().waitFor({ timeout: 15000 })
  const save = async () => {
    await button('Speichern')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(360)
    await page.screenshot({
      path: path.join(artifacts, name + '.png'),
      fullPage: true,
      animations: 'disabled',
    })
  }
  const pdf = async (label: string, name: string) => {
    const download = page.waitForEvent('download')
    await link(label)
    const f = await download
    const target = path.join(artifacts, name)
    await f.saveAs(target)
    return target
  }
  const state = async () => await (await page.request.get(base + '/api/state')).json()
  const login = async (pw: string) => {
    await fill('username', 'tester')
    await fill('password', pw)
    await button('Anmelden')
    await title('Übersicht')
  }
  try {
    console.log('Testdateien', artifacts)
    if (process.env.DEMO_ONLY !== '1') {
      await setup()
      await shot('leer')
      await link('BWA & EÜR')
      await title('Betriebswirtschaftliche Auswertung')
      await shot('bwa')
      await pdf('BWA als PDF', 'bwa.pdf')
      await link('Anlage EÜR')
      await page.getByLabel('Steuerjahr').selectOption('2026')
      await title('Anlage EÜR 2026')
      await page.getByText('Allgemeine Angaben und Privatkonto').click()
      await fill('ownerFirst', 'Toni')
      await page.getByLabel('Kontoführung').selectOption('private')
      await page.getByLabel('Betrieb im Jahr beendet?').selectOption('ongoing')
      await button('Jahresangaben speichern')
      await page.getByText('Jahresangaben gespeichert').waitFor()
      await shot('euer')
      await pdf('EÜR als PDF', 'euer.pdf')
      await link('Übersicht')
      assert.equal((await state()).config.small, true)
      await link('Einnahmen')
      await button('Neue Einnahme')
      assert.equal(await page.getByRole('dialog').getByLabel('Umsatzsteuer').count(), 0)
      await button('Schließen')
      await link('Einstellungen')
      assert.equal(await page.locator('[name=address]').inputValue(), 'Rosenweg 3\n04109 Leipzig')
      assert.equal(await page.locator('[name=iban]').inputValue(), 'DE00000000000000000000')
      assert.equal(await page.locator('[name=bank]').inputValue(), 'Musterbank')
      assert.equal(await page.locator('[name=accountHolder]').inputValue(), 'Testbetrieb')
      await link('Einrichtung öffnen')
      await title('Wie heißt dein Unternehmen?')
      await button('Später einrichten')
      await title('Einstellungen')
      const footerOption = page.getByRole('checkbox', { name: /Bankdaten und Hinweis/ })
      await footerOption.uncheck()
      assert.equal(
        await page
          .locator('.footer-demo-paper')
          .getByText(/MUSTERXX/)
          .count(),
        0,
      )
      await button('Einstellungen speichern')
      await page.getByText('Einstellungen gespeichert').waitFor()
      await page.reload()
      await title('Einstellungen')
      assert.equal(await footerOption.isChecked(), false)
      await footerOption.check()
      await fill('payment', 'Bitte Rechnungsnummer angeben.')
      await page.getByRole('radio', { name: /Regelbesteuerung/ }).check()
      await shot('einstellungen')
      await button('Einstellungen speichern')
      await page.getByText('Einstellungen gespeichert').waitFor()
      assert.equal((await state()).config.small, false)
      await link('Dokumente')
      assert.ok(await page.getByRole('radio', { name: /Regelbesteuerung/ }).isChecked())
      console.log(
        'Ersteinrichtung, Fortsetzung, Steuerwahl, getrennte Bankdaten und Fußzeilenvorschau geprüft',
      )
      await link('Kunden')
      await button('Neuer Kunde')
      await fill('name', 'Stadtgarten GmbH')
      await fill('contact', 'Alina Müller')
      await fill('email', 'am@example.org')
      await fill('address', 'Kastanienweg 12\n01067 Dresden')
      await save()
      await button('Stadtgarten GmbH')
      await title('Stadtgarten GmbH')
      await button('Bearbeiten')
      await fill('phone', '0341 234567')
      await save()
      await button('Archivieren')
      await button('Aktivieren')
      await page.getByRole('button', { name: 'Archivieren' }).waitFor()
      await link('Produkte & Leistungen')
      await button('Neues Produkt')
      await fill('name', 'Gestaltung Jahresbericht')
      await fill('description', 'Konzept, Entwurf und Reinzeichnung')
      await fill('price', '100')
      await fill('unit', 'Std.')
      await save()
      await link('Angebote')
      await link('Neues Angebot')
      await page.locator('#editor select').first().selectOption({ label: 'Stadtgarten GmbH' })
      await page.getByLabel('Produkt übernehmen').selectOption({ label: 'Gestaltung Jahresbericht' })
      await page.getByLabel('Menge', { exact: true }).fill('10')
      await page.getByLabel('Rabatt %', { exact: true }).fill('10')
      await button('Position hinzufügen')
      await page.getByLabel('Bezeichnung', { exact: true }).last().fill('Druck und Bindung')
      await page.getByLabel('Netto (€)', { exact: true }).last().fill('100')
      await page.getByLabel('Umsatzsteuer').last().selectOption('700')
      assert.equal(
        await page
          .getByLabel('Positionsbeschreibung')
          .first()
          .evaluate((el) => getComputedStyle(el, '::placeholder').color),
        'rgb(100, 110, 129)',
      )
      await shot('editor')
      await button('Angebot speichern')
      await title('Angebot')
      await pdf('PDF herunterladen', 'angebot.pdf')
      await button('In Rechnung umwandeln')
      await title('Rechnung bearbeiten')
      await page
        .locator('.sheet footer')
        .getByText(/MUSTERXX/)
        .waitFor()
      await button('Festschreiben')
      await button('Verbindlich festschreiben')
      await title('Rechnung')
      const invoice = await pdf('PDF herunterladen', 'rechnung.pdf')
      await shot('detail')
      const initial = await state(),
        doc = initial.docs.find((d: any) => d.kind === 'invoice')
      assert.equal(doc.gross, 117800)
      const db = new DatabaseSync(path.join(dir, 'data/kontur.db'))
      assert.throws(
        () => db.prepare('UPDATE Document SET gross=1 WHERE id=?').run(doc.id),
        /Festgeschrieben/,
      )
      assert.throws(() => db.prepare('DELETE FROM Document WHERE id=?').run(doc.id), /Festgeschrieben/)
      db.close()
      assert.equal((await fetch(base + '/api/pdf/' + doc.id)).status, 401)
      console.log('Angebot, Umwandlung, PDF und Schreibschutz geprüft')
      await button('Zahlung erfassen')
      await fill('amount', '300,01')
      await button('Zahlung buchen')
      await page.getByText('Teilweise bezahlt', { exact: true }).waitFor()
      await button('Zahlung erfassen')
      await button('Zahlung buchen')
      await page.getByText('Bezahlt', { exact: true }).waitFor()
      await link('Einnahmen')
      await page.locator('tbody tr').nth(1).waitFor()
      assert.equal(await page.locator('tbody tr').count(), 2)
      const paid = await state()
      assert.equal(
        paid.entries.reduce((v: number, e: any) => v + e.amount, 0),
        117800,
      )
      assert.equal(
        paid.entries.reduce((v: number, e: any) => v + e.vat, 0),
        17800,
      )
      await link('Ausgaben')
      await button('Neue Ausgabe')
      await fill('description', 'Papier')
      await fill('amount', '178,01')
      await fill('category', 'Material')
      await fill('partner', 'Fachhandel')
      await page.locator('input[type=file]').setInputFiles(invoice)
      await save()
      await link('Belege')
      await page.getByText('rechnung.pdf', { exact: true }).click()
      const original = await pdf('Original', 'original.pdf')
      assert.deepEqual(fs.readFileSync(invoice), fs.readFileSync(original))
      await button('Schließen')
      await link('Übersicht')
      await page
        .getByText(/999,99/)
        .first()
        .waitFor()
      assert.match(
        await page.locator('.entries tbody tr:first-child .running-profit').innerText(),
        /999,99/,
      )
      assert.match(await page.locator('.profit-formula').innerText(), /1\.178,00.*−.*178,01/)
      await shot('pruefung')
      await link('Auswertungen')
      await pdf('PDF', 'bericht.pdf')
      await pdf('CSV', 'bericht.csv')
      await page.getByLabel('Zeitraum', { exact: true }).selectOption(today().slice(0, 4))
      await page
        .getByText(/999,99/)
        .first()
        .waitFor()
      await link('Einstellungen')
      await link('Datensicherung')
      await button('Backup erstellen')
      await page.getByText('Manuell').waitFor()
      const backup = await pdf('Herunterladen', 'sicherung.kontur')
      assert.ok(fs.statSync(backup).size > fs.statSync(invoice).size)
      await link('Einnahmen')
      await button('Neue Einnahme')
      await fill('amount', '20')
      await fill('description', 'Zusatz')
      await fill('category', 'Test')
      await save()
      assert.equal((await state()).entries.length, 4)
      await link('Einstellungen')
      await link('Datensicherung')
      await button('Wiederherstellen')
      await fill('current', password)
      await button('Daten wiederherstellen')
      await login(password)
      const restored = await state()
      assert.equal(restored.entries.length, 3)
      assert.equal(restored.receipts.length, 1)
      assert.equal(restored.backups.length, 2)
      assert.deepEqual(
        await (await page.request.get(base + '/api/receipt/' + restored.receipts[0].id)).body(),
        fs.readFileSync(invoice),
      )
      console.log('Zahlungen, Beleg, Gewinn, Export und Wiederherstellung geprüft')
      await stop()
      await start(false)
      await page.reload()
      await title('Übersicht')
      assert.ok((await state()).backups.some((b: any) => b.name.startsWith('auto-')))
      await link('Rechnungen')
      await button(doc.number)
      await button('Rechnung stornieren')
      await fill('reason', 'Auftrag nachträglich aufgehoben')
      await page.getByRole('checkbox').check()
      await button('Jetzt stornieren')
      await page.getByText('Storniert', { exact: true }).waitFor()
      await pdf('Storno-PDF', 'storno.pdf')
      await button('Duplizieren')
      await title('Rechnung bearbeiten')
      await button('Entwurf speichern')
      await title('Rechnungsentwurf')
      await link('Einstellungen')
      const png = await page.locator('.sidebar .brand').screenshot()
      const jpeg = await page.locator('.sidebar .brand').screenshot({ type: 'jpeg' })
      await page
        .locator('input[type=file]')
        .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
      await button('Einstellungen speichern')
      await page.getByAltText('Firmenlogo').waitFor()
      await link('Dokumente')
      await page.getByRole('radio', { name: /Kleinunternehmerregelung/ }).check()
      await page.getByLabel('Rechnungspräfix').fill('TEST-')
      await page.getByLabel('Nächste Rechnungsnummer').fill('42')
      await button('Einstellungen speichern')
      await page.getByText('TEST-0042', { exact: false }).first().waitFor()
      await page.waitForFunction(
        () =>
          document.querySelector('form button[type=submit]')?.textContent === 'Einstellungen speichern',
      )
      await link('Rechnungen')
      await link('Neue Rechnung')
      await page.locator('#editor select').first().selectOption({ label: 'Stadtgarten GmbH' })
      await page.getByLabel('Produkt übernehmen').selectOption({ label: 'Gestaltung Jahresbericht' })
      assert.ok(await page.getByLabel('Kleinunternehmer · § 19 UStG', { exact: true }).isChecked())
      await button('Festschreiben')
      await button('Verbindlich festschreiben')
      await title('TEST-0042')
      await button('Zahlung erfassen')
      await button('Zahlung buchen')
      await page.getByText('Bezahlt', { exact: true }).waitFor()
      assert.equal((await state()).entries.find((e: any) => e.description.includes('TEST-0042')).vat, 0)
      await pdf('PDF herunterladen', 'klein.pdf')
      const finalState = await state()
      assert.equal(finalState.docs.find((d: any) => d.number === 'TEST-0042').gross, 10000)
      assert.deepEqual(
        await (await page.request.get(base + '/api/pdf/' + doc.id)).body(),
        fs.readFileSync(invoice),
      )
      await link('Angebote')
      await button(initial.docs.find((d: any) => d.kind === 'offer').number)
      await button('Duplizieren')
      await title('Angebot bearbeiten')
      await page.getByLabel('Einleitung').fill('Individuelles Angebot')
      await shot('ku-editor')
      await button('Angebot speichern')
      await title('Angebot')
      await pdf('PDF herunterladen', 'ku-angebot.pdf')
      await link('Angebote')
      await title('Angebote')
      await shot('angebote')
      await button('In Rechnung umwandeln')
      await title('Rechnung bearbeiten')
      const drafted = await state()
      const newDraft = drafted.docs.find((d: any) => d.kind === 'invoice' && d.sourceId && !d.finalized)
      assert.ok(newDraft && !newDraft.number)
      assert.equal(drafted.config.nextInvoice, 43)
      assert.equal(drafted.entries.length, finalState.entries.length)
      await link('Angebote')
      await link('Zum Entwurf')
      await title('Rechnung bearbeiten')
      assert.equal((await state()).docs.filter((d: any) => d.sourceId === newDraft.sourceId).length, 1)
      assert.equal(
        (
          await page.request.post(base + '/api/save', {
            headers: { 'X-Kontur': '1', Origin: base },
            data: {
              action: 'convert',
              id: newDraft.sourceId,
              version: drafted.docs.find((d: any) => d.id === newDraft.sourceId).version,
            },
          })
        ).status(),
        400,
      )
      await page
        .locator('.sheet footer')
        .getByText(/MUSTERXX/)
        .waitFor()
      await button('Festschreiben')
      await button('Verbindlich festschreiben')
      await title('TEST-0043')
      const smallDoc = (await state()).docs.find((d: any) => d.number === 'TEST-0043')
      assert.equal(smallDoc.net, 100000)
      assert.equal(smallDoc.gross, 100000)
      assert.equal(smallDoc.items[0].tax, 0)
      await link('Belege')
      await button('Beleg hochladen')
      await fill('category', 'Fahrtkosten')
      await page
        .locator('input[type=file]')
        .setInputFiles({ name: 'fahrt.jpg', mimeType: 'image/jpeg', buffer: jpeg })
      await save()
      await button('fahrt.jpg')
      await fill('category', 'Reise')
      await button('Kategorie speichern')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await page.getByLabel('Alle Kategorien').selectOption('Reise')
      await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1)
      assert.equal(await page.locator('tbody tr').count(), 1)
      await button('fahrt.jpg')
      await button('Ausgabe erfassen')
      await fill('amount', '10')
      await fill('description', 'Fahrt')
      await page.getByRole('dialog').getByLabel('Umsatzsteuer').selectOption('1900')
      await save()
      assert.ok(
        (await state()).entries.some(
          (e: any) => e.category === 'Reise' && e.receiptId && e.amount === 1000 && e.vat === 160,
        ),
      )
      await button('Beleg hochladen')
      await fill('category', 'Papier')
      await page
        .locator('input[type=file]')
        .setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: png })
      await save()
      console.log(
        'Logo, Nummernkreise, Kleinunternehmer, Angebot bearbeitet, JPG/PNG, Archiv und Zuordnung geprüft',
      )
      const startProof = await state()
      const prior = startProof.entries.find((e: any) => e.description === 'Fahrt')
      const receiptFor = async (id: string) =>
        (await page.request.get(base + '/api/receipt/' + id)).body()
      await link('Ausgaben')
      const tripRow = page.locator('tbody tr').filter({ hasText: 'Fahrt' })
      await tripRow.locator('.rowtitle').click()
      await title('Ausgabe bearbeiten')
      await button('Beleg austauschen')
      const replacementButton = page.getByRole('button', { name: 'Austausch speichern', exact: true })
      assert.ok(await replacementButton.isDisabled())
      const selectProof = page.getByLabel('Beleg aus Archiv')
      assert.equal(await selectProof.locator('option').count(), 2)
      await selectProof.selectOption({ label: 'scan.png' })
      await button('Abbrechen')
      await button('Schließen')
      assert.deepEqual((await state()).entries, startProof.entries)
      await tripRow.getByRole('button', { name: 'Ansehen' }).click()
      await button('Beleg austauschen')
      await title('Ausgabe bearbeiten')
      await shot('belegwechsel')
      await selectProof.selectOption({ label: 'scan.png' })
      await replacementButton.click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      const firstChange = await state()
      const replaced = firstChange.entries.find((e: any) => e.id === prior.id)
      assert.deepEqual(replaced, {
        ...prior,
        receiptId: startProof.receipts.find((r: any) => r.name === 'scan.png').id,
        version: prior.version + 1,
      })
      assert.equal(firstChange.entries.length, startProof.entries.length)
      assert.deepEqual(await receiptFor(prior.receiptId), jpeg)
      assert.deepEqual(await receiptFor(replaced.receiptId), png)
      await tripRow.locator('.rowtitle').click()
      await button('Beleg austauschen')
      const uploadReplacement = page.getByLabel('Datei hochladen', { exact: true })
      await uploadReplacement.setInputFiles({
        name: 'duplikat.jpg',
        mimeType: 'image/jpeg',
        buffer: jpeg,
      })
      await replacementButton.click()
      await page.getByText(/Dieser Beleg ist bereits im Archiv/).waitFor()
      assert.deepEqual((await state()).entries, firstChange.entries)
      const newBytes = fs.readFileSync(path.join(artifacts, 'ku-angebot.pdf'))
      await uploadReplacement.setInputFiles({
        name: 'richtiger-beleg.pdf',
        mimeType: 'application/pdf',
        buffer: newBytes,
      })
      await replacementButton.click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      const finalProof = await state()
      const result = finalProof.entries.find((e: any) => e.id === prior.id)
      assert.deepEqual(result, {
        ...prior,
        receiptId: finalProof.receipts.find((r: any) => r.name === 'richtiger-beleg.pdf').id,
        version: prior.version + 2,
      })
      assert.equal(finalProof.entries.length, startProof.entries.length)
      assert.deepEqual(await receiptFor(result.receiptId), newBytes)
      assert.deepEqual(await receiptFor(replaced.receiptId), png)
      assert.equal(
        finalProof.history.filter((h: any) => h.action === 'Beleg ausgetauscht' && h.ref === prior.id)
          .length,
        2,
      )
      console.log(
        'Belegwechsel aus Archiv und per PDF, Abbruch, Dubletten, Originale und unveränderte Beträge geprüft',
      )
      await link('Einstellungen')
      await link('Import')
      await title('Daten aus Papierkram')
      await shot('import')
      const previousState = await state()
      const originalA = fs.readFileSync(path.join(artifacts, 'angebot.pdf'))
      const originalB = fs.readFileSync(path.join(artifacts, 'bericht.pdf'))
      const proof = await page.locator('.sidebar').screenshot()
      const zip = Buffer.from(
        zipSync({
          'CSV/Kunden.csv': strToU8(
            '\ufeffKd-Nr;Firma;E-Mail;Straße;PLZ;Ort\r\nK-25;"Atelier Schöne; Neue Welt";post@example.org;Bergweg 4;01067;Dresden\r\nK-25;"Atelier Schöne; Neue Welt";post@example.org;Bergweg 4;01067;Dresden',
          ),
          'CSV/Rechnungen.csv': strToU8(
            'Rechnungsnummer;Kundennummer;Rechnungsdatum;Bruttobetrag;Nettobetrag;Status;Bezahlt am;Offener Betrag;Dateiname\nTEST-0052;K-25;20.04.2024;1.190,00;1000;Bezahlt;22.04.2024;0;alt.pdf\nTEST-0053;K-25;21.04.2024;55,01;55,01;Teilweise bezahlt;;10,01;\nTEST-0054;K-25;31.02.2024;100;100;offen;;;\nTEST-0055;K-25;21.04.2024;100;100;storniert;;;',
          ),
          'CSV/Belege.csv': strToU8(
            'Dateiname,Kategorie,Lieferant,Betrag\nbon.png,Fachbücher,Bücher GmbH,13.50',
          ),
          'CSV/Angebote.csv': strToU8('Nummer;Kunde\nAN-0009;Test'),
          'Rechnungen/alt.pdf': originalA,
          'Rechnungen/Rechnung_TEST-0053_Atelier.pdf': originalB,
          'Belege/bon.png': proof,
          'Belege/kopie.png': proof,
          'Angebote/alt.pdf': originalB,
          'Briefpapier.pdf': originalA,
        }),
      )
      const fileSpec = { name: 'Papierkram-2024.zip', mimeType: 'application/zip', buffer: zip }
      const uploadZip = async () => {
        await page.locator('input[type=file]').setInputFiles(fileSpec)
        await button('Vorschau erstellen')
        await title('Vorschau')
      }
      await uploadZip()
      assert.equal((await state()).customers.length, previousState.customers.length)
      assert.equal((await state()).backups.length, previousState.backups.length)
      assert.equal(await page.locator('tbody .badge.good').count(), 4)
      assert.equal(await page.locator('tbody .badge.due').count(), 2)
      await shot('import-preview')
      await page.getByLabel(/Vollständig bezahlte/).check()
      await button('Vorschau aktualisieren')
      await title('Vorschau')
      const confirmImport = page.getByLabel(/Ich habe Zuordnung/)
      assert.equal(await page.getByRole('button', { name: '4 Einträge übernehmen' }).isDisabled(), true)
      await confirmImport.check()
      await button('4 Einträge übernehmen')
      await title('Import abgeschlossen')
      const imported = await state()
      const added = imported.docs.filter((d: any) => d.snapshot.papierkram)
      assert.equal(added.length, 2)
      const part = added.find((d: any) => d.number === 'TEST-0053')
      const complete = added.find((d: any) => d.number === 'TEST-0052')
      assert.equal(part.snapshot.papierkram.previous, 4500)
      assert.equal(part.customerId, complete.customerId)
      assert.equal(complete.snapshot.customer.address, 'Bergweg 4\n01067 Dresden')
      assert.equal(complete.gross, 119000)
      assert.equal(imported.entries.length, previousState.entries.length + 1)
      assert.equal(imported.entries.find((e: any) => e.documentId === complete.id).vat, 19000)
      assert.equal(imported.customers.length, previousState.customers.length + 1)
      assert.equal(imported.receipts.length, previousState.receipts.length + 1)
      assert.equal(imported.receipts.find((r: any) => r.name === 'bon.png').category, 'Fachbücher')
      assert.equal(imported.backups.length, previousState.backups.length + 1)
      assert.equal(imported.config.small, true)
      assert.equal(imported.config.nextInvoice, 54)
      assert.deepEqual(await (await page.request.get(base + '/api/pdf/' + part.id)).body(), originalB)
      await button('Weiteres Jahr importieren')
      await uploadZip()
      assert.equal(await page.locator('tbody .badge.good').count(), 0)
      await link('Rechnungen')
      await button('TEST-0053')
      await title('TEST-0053')
      assert.equal(await page.getByText('Duplizieren').count(), 0)
      await button('Zahlung erfassen')
      await button('Zahlung buchen')
      await page.getByText('Bezahlt', { exact: true }).waitFor()
      assert.equal((await state()).entries.find((e: any) => e.documentId === part.id).amount, 1001)
      await link('Einstellungen')
      await link('Import')
      await title('Daten aus Papierkram')
      await page.getByLabel('Papierkram-Dateien').setInputFiles({
        name: 'Eigene.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('Bezeichner;Unternehmen X\nB01;Buchwerk'),
      })
      await button('Vorschau erstellen')
      await title('Vorschau')
      await page.locator('summary').first().click()
      await page.getByLabel('Tabellentyp Eigene.csv').selectOption('customers')
      await page.locator('.paper-table summary').click()
      await page.getByLabel('Firma oder Name').selectOption('1')
      await page.getByLabel('Kundennummer').selectOption('0')
      await button('Vorschau aktualisieren')
      await page.getByText('Buchwerk', { exact: true }).waitFor()
      assert.equal(await page.locator('tbody .badge.good').count(), 1)
      await page.setViewportSize({ width: 390, height: 844 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      await page.setViewportSize({ width: 1440, height: 1000 })
      console.log(
        'Papierkram-ZIP, Vorschau, Spaltenwahl, Archiv, Originale, Dubletten, Zahlung und Sicherung geprüft',
      )
      await link('Passwort')
      await fill('current', password)
      await fill('password', password + 'neu')
      await fill('confirm', password + 'neu')
      await button('Passwort ändern')
      await login(password + 'neu')
      await button('Abmelden')
      await title('Willkommen zurück')
      await shot('login')
      console.log('Neustart, automatisches Backup, Storno, Duplikat und Passwort geprüft')
      await page.close()
      await stop()
    }
    await setup(true)
    await shot('desktop')
    assert.ok((await page.locator('.metric .change').allTextContents()).some((v) => v.startsWith('+')))
    assert.ok((await page.locator('.metric .change').allTextContents()).some((v) => v.startsWith('−')))
    // Changing only the tax rate must never change the gross expense.
    const expected =
      (await state()).entries
        .filter((e: any) => e.date.startsWith(today().slice(0, 7)))
        .reduce((s: number, e: any) => s + (e.kind === 'in' ? e.amount : -e.amount), 0) - 9900
    const actual = async () =>
      (await page.locator('.metrics .metric').last().locator('strong').innerText()).replace(
        /[^0-9-]/g,
        '',
      )
    await page.getByLabel('Vorheriger Zeitraum').click()
    await link('Ausgaben')
    await button('Neue Ausgabe')
    await fill('description', 'Testlizenz')
    await fill('amount', '99')
    await fill('category', 'Software')
    await save()
    await link('Übersicht')
    await page.locator('.entries .rowtitle').filter({ hasText: 'Testlizenz' }).first().waitFor()
    assert.equal(await page.getByLabel('Zeitraum', { exact: true }).inputValue(), today().slice(0, 7))
    assert.equal(await actual(), String(expected))
    await page.locator('.entries .rowtitle').filter({ hasText: 'Testlizenz' }).first().click()
    await page.getByRole('dialog').getByLabel('Umsatzsteuer').selectOption('1900')
    await save()
    assert.equal(await actual(), String(expected))
    await shot('ausgabe')
    console.log(
      'Zeitraumwechsel und Gewinn nach einer Ausgabe inklusive Änderung des Steuersatzes geprüft',
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await shot('mobile')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    await button('Menü öffnen')
    await link('Kunden')
    await title('Kunden')
    await page.getByLabel('Suchen').fill('Nordlicht')
    assert.equal(await page.locator('tbody tr').count(), 1)
    await shot('mobile-liste')
    assert.deepEqual(errors, [])
    console.log('Beispieldaten, Suche und Mobilansicht geprüft')
  } catch (e) {
    if (page! && !page.isClosed()) {
      console.error((await page.locator('body').innerText()).slice(-1400))
      await shot('fehler')
    }
    throw e
  } finally {
    await browser.close()
    await stop()
  }
}
test().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
