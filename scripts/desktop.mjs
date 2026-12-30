// Privater Dienst für das Mac-Fenster. Nur der startende Prozess erhält den Zugriffsschlüssel.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import { automatic } from './backup.mjs'
process.umask(0o077)
if (!fs.existsSync('data/kontur.db') || !fs.existsSync('.next/BUILD_ID'))
  throw Error('Betriebsordner unvollständig')
process.env.NODE_ENV = 'production'
process.env.NEXT_TELEMETRY_DISABLED = '1'
process.env.KONTUR_BETRIEB = '1'
process.env.APP_ORIGIN = ''
process.loadEnvFile('.env')
const secret = randomBytes(32).toString('hex')
const local = '127.0.0.1'
let web,
  dispatch,
  exiting = false
const service = createServer((req, res) => {
  if (
    !dispatch ||
    req.headers.host !== local + ':' + service.address().port ||
    !req.headers.cookie?.split(/;\s*/).includes('kontur-window=' + secret)
  ) {
    res.writeHead(403).end()
    return
  }
  dispatch(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500)
    res.end()
  })
})
function stop() {
  if (exiting) return
  exiting = true
  setTimeout(() => process.exit(0), 10000).unref()
  service.close(async () => {
    await web?.close()
    process.exit(0)
  })
}
process.stdin.once('end', stop)
process.stdin.resume()
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
service.listen(0, local, async () => {
  const port = service.address().port
  process.env.PORT = String(port)
  const next = (await import('next')).default
  web = next({ dev: false, hostname: local, port, dir: process.cwd() })
  await web.prepare()
  dispatch = web.getRequestHandler()
  function backup() {
    try {
      automatic()
    } catch (e) {
      console.error('Sicherung fehlgeschlagen', e)
    }
  }
  backup()
  setInterval(backup, 3600000).unref()
  process.stdout.write('KONTUR ' + port + ' ' + secret + '\n')
})
