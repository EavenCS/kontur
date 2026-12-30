import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import fs from 'node:fs'
import {
  db,
  state,
  Problem,
  check,
  random,
  digest,
  now,
  verify,
  passwordHash,
  audit,
  readFile,
  json,
} from '@/lib/storage'
import { defaults, type Doc } from '@/lib/model'
import { bwaPDF, taxPDF, csvReport } from '@/lib/finance-pdf'
import { paperImport } from '@/lib/import'
import { apply } from '@/lib/actions'
import { seed, demoConfig } from '@/lib/demo'
import { renderDocument, reportPDF, reportRows } from '@/lib/pdf'
import { backupPath, createBackup, restore } from '@/scripts/backup.mjs'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
const reply = (obj: unknown, status = 200) => NextResponse.json(obj, { status, headers })
const secured = () => process.env.APP_ORIGIN?.startsWith('https://') || false
const business = process.env.KONTUR_BETRIEB === '1'
const cookie = business ? 'kontur-betrieb' : 'kontur-session'
const lifetime = 12 * 3600
function sessionResponse(token = '') {
  const r = reply({ ok: true })
  r.cookies.set(cookie, token, {
    httpOnly: true,
    secure: secured(),
    sameSite: 'strict',
    path: '/',
    maxAge: token ? lifetime : 0,
  })
  return r
}
function download(b: Buffer, name: string, mime: string, inline = false) {
  return new NextResponse(new Uint8Array(b), {
    headers: {
      ...headers,
      'Content-Type': mime,
      'Content-Disposition':
        (inline ? 'inline' : 'attachment') +
        "; filename*=UTF-8''" +
        encodeURIComponent(name).replace(/'/g, '%27'),
    },
  })
}
const failures: number[] = []
async function authenticate(req: NextRequest) {
  const token = digest(req.cookies.get(cookie)?.value || '')
  const s = await db.session.findUnique({ where: { token } })
  const account = await db.account.findUnique({ where: { id: 1 } })
  return { token, account, user: account && s && s.expires > now() ? account.username : null }
}
const pass = z.string().min(12, 'Mindestens 12 Zeichen für das Passwort verwenden.').max(256)
function localHost(host: string) {
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)
}
async function handle(req: NextRequest) {
  const [, , action, key] = req.nextUrl.pathname.split('/').map(decodeURIComponent)
  const origin = process.env.APP_ORIGIN,
    host = req.headers.get('host') || ''
  if (origin ? host !== new URL(origin).host : !localHost(host))
    return reply({ error: 'Host nicht zugelassen. APP_ORIGIN prüfen.' }, 403)
  const post = req.method === 'POST'
  if (
    post &&
    (req.headers.get('origin') !== (origin || 'http://' + host) || req.headers.get('x-kontur') !== '1')
  )
    return reply({ error: 'Ungültige Anfrage.' }, 403)
  const { token, account, user } = await authenticate(req)
  if (!post && action === 'state' && !user)
    return reply({ setup: !account, business, needsToken: !!process.env.SETUP_TOKEN })
  if (!user && !(post && ['setup', 'login'].includes(action)))
    return reply({ error: 'Bitte erneut anmelden.' }, 401)
  if (!post && user) {
    if (action === 'state') return reply(await db.$transaction((tx) => state(tx, user)))
    const inline = req.nextUrl.searchParams.has('preview')
    if (action === 'backup')
      return download(fs.readFileSync(backupPath(key)), key, 'application/octet-stream')
    if (action === 'logo') {
      const c = await db.settings.findFirstOrThrow()
      const hash = JSON.parse(c.data).logo
      check(hash, 'Kein Logo hochgeladen.')
      return download(readFile(hash), 'Logo.png', 'image/png', true)
    }
    if (action === 'receipt') {
      const r = await db.receipt.findUniqueOrThrow({ where: { id: key } })
      return download(readFile(r.hash), r.name, r.mime, inline)
    }
    if (action === 'pdf' || action === 'storno') {
      const d = await db.document.findUniqueOrThrow({
        where: { id: key },
        include: { cancellation: true },
      })
      const cancelled = action === 'storno'
      check(!cancelled || d.cancellation, 'Kein Stornodokument vorhanden.')
      check(!JSON.parse(d.snapshot).papierkram || d.pdf, 'Es wurde kein Original-PDF importiert.')
      const body = cancelled
        ? readFile(d.cancellation!.pdf)
        : d.pdf
          ? readFile(d.pdf)
          : await renderDocument({
              ...d,
              items: JSON.parse(d.items),
              net: Number(d.net),
              gross: Number(d.gross),
              snapshot: JSON.parse(d.snapshot),
            } as Doc)
      return download(
        body,
        ((cancelled ? 'ST-' : '') + (d.number || 'Entwurf')).replaceAll('/', '-') + '.pdf',
        'application/pdf',
        inline,
      )
    }
    if (action === 'bwa' || action === 'euer') {
      const period = z
        .string()
        .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)
        .parse(key)
      const data = await db.$transaction((tx) => state(tx, user))
      if (action === 'euer')
        check(
          data.config.small &&
            period === '2026' &&
            !data.entries.some((e) => e.kind === 'in' && e.date.startsWith(period) && e.vat),
          'Die Vorlage unterstützt 2026 im Kleinunternehmermodus.',
        )
      const name = (action === 'bwa' ? 'BWA-' : 'Anlage-EUER-Entwurf-') + period
      if (req.nextUrl.searchParams.has('csv'))
        return download(csvReport(data, period, action), name + '.csv', 'text/csv;charset=utf-8')
      return download(
        action === 'bwa' ? await bwaPDF(data, period) : await taxPDF(data, period),
        name + '.pdf',
        'application/pdf',
        inline,
      )
    }
    if (action === 'report') {
      const period = z
        .string()
        .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)
        .parse(key)
      const data = await db.$transaction((tx) => state(tx, user))
      if (req.nextUrl.searchParams.has('csv')) {
        const csv = reportRows(data, period)
          .map((row) =>
            row
              .map(
                (v, i) =>
                  '"' +
                  ((i === 0 || !/^[-]?\d+,\d+$/.test(v)) && /^[\s]*[=+@-]/.test(v) ? "'" : '') +
                  v.replaceAll('"', '""') +
                  '"',
              )
              .join(';'),
          )
          .join('\r\n')
        return download(
          Buffer.from('\uFEFF' + csv),
          'Auswertung-' + period + '.csv',
          'text/csv;charset=utf-8',
        )
      }
      return download(await reportPDF(data, period), 'Auswertung-' + period + '.pdf', 'application/pdf')
    }
  }
  check(post, 'Unbekannte Anfrage.')
  if (action === 'import' && user) return reply(await paperImport(req, key, user, token))
  check(Number(req.headers.get('content-length')) <= 14 * 1024 * 1024, 'Anfrage zu groß.')
  const multi = req.headers.get('content-type')?.startsWith('multipart/form-data')
  const form = multi ? await req.formData() : null
  const body = form ? JSON.parse(String(form.get('data'))) : await req.json()
  const file = form?.get('file')
  if (['setup', 'login', 'password', 'restore'].includes(action)) {
    while (failures[0] < Date.now() - 300000) failures.shift()
    if (failures.length >= 8)
      return reply({ error: 'Zu viele Versuche. Bitte fünf Minuten warten.' }, 429)
    failures.push(Date.now())
  }
  if (action === 'setup' || action === 'login') {
    const username = z.string().trim().min(2).max(64).parse(body.username)
    const password = z.string().max(256).parse(body.password)
    const secret = random()
    if (action === 'setup') {
      check(!account, 'Bereits eingerichtet.')
      check(
        !process.env.APP_ORIGIN || !!process.env.SETUP_TOKEN,
        'Für den Serverstart zuerst SETUP_TOKEN konfigurieren.',
      )
      check(
        !process.env.SETUP_TOKEN || body.setupToken === process.env.SETUP_TOKEN,
        'Einrichtungscode ungültig.',
      )
      const hash = await passwordHash(pass.parse(password))
      await db.$transaction(
        async (tx) => {
          await tx.account.create({ data: { id: 1, username, password: hash, created: now() } })
          const demo = !business && body.demo === true
          await tx.settings.create({
            data: {
              id: 1,
              data: json(
                demo
                  ? demoConfig
                  : {
                      ...defaults,
                      onboardingStep: 1,
                      company: z
                        .string()
                        .trim()
                        .max(120)
                        .parse(body.company || ''),
                    },
              ),
              demo,
            },
          })
          await audit(tx, username, 'Zugang eingerichtet')
          if (demo) await seed(tx, username)
        },
        { timeout: 60000 },
      )
    } else {
      check(
        account && (await verify(password, account.password)) && username === account.username,
        'Benutzername oder Passwort ist falsch.',
      )
    }
    failures.length = 0
    await db.session.deleteMany({ where: { expires: { lte: now() } } })
    await db.session.create({
      data: { token: digest(secret), expires: new Date(Date.now() + lifetime * 1000).toISOString() },
    })
    return sessionResponse(secret)
  }
  check(user && account, 'Erneut anmelden.')
  if (action === 'logout') {
    await db.session.deleteMany({ where: { token } })
    return sessionResponse()
  }
  if (action === 'password' || action === 'restore') {
    check(
      await verify(z.string().max(256).parse(body.current), account.password),
      'Aktuelles Passwort ist falsch.',
    )
    failures.length = 0
    if (action === 'restore') {
      try {
        restore(z.string().parse(body.name), user, account.password)
      } catch (e) {
        console.error(e)
        throw new Problem('Wiederherstellung fehlgeschlagen. Sicherung und Version prüfen.')
      }
    } else {
      const password = await passwordHash(pass.parse(body.password))
      await db.$transaction(async (tx) => {
        await tx.account.update({ where: { id: 1, password: account.password }, data: { password } })
        await tx.session.deleteMany()
        await audit(tx, user, 'Passwort geändert')
      })
    }
    return sessionResponse()
  }
  if (action === 'backup') {
    const name = createBackup()
    await audit(db, user, 'Sicherung erstellt', '', name)
    return reply({ name })
  }
  if (action === 'save') {
    const id = await db.$transaction(
      async (tx) => {
        await tx.session.findUniqueOrThrow({ where: { token } })
        return apply(tx, user, body, file instanceof File ? file : undefined)
      },
      { timeout: 30000 },
    )
    return reply({ id })
  }
  throw new Problem('Unbekannte Anfrage.')
}
async function route(req: NextRequest) {
  try {
    return await handle(req)
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.message }, 400)
    if (e instanceof z.ZodError) {
      const issue = e.issues[0]
      return reply(
        {
          error:
            issue.code === 'custom' || issue.message.startsWith('Mindestens')
              ? issue.message
              : 'Eingaben prüfen. Pflichtfelder, Datum und Beträge müssen gültig sein.',
        },
        400,
      )
    }
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2025', 'P2002', 'P2003'].includes(e.code)
    )
      return reply(
        { error: 'Eintrag fehlt, wurde geändert oder ist bereits vorhanden. Bitte neu laden.' },
        409,
      )
    console.error(e)
    return reply({ error: 'Vorgang fehlgeschlagen. Bitte Serverprotokoll prüfen.' }, 500)
  }
}
export { route as GET, route as POST }
