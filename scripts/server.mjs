import './init.mjs'
import { automatic } from './backup.mjs'
import { spawn } from 'node:child_process'
if (process.env.NODE_ENV !== 'production') process.env.NODE_ENV = 'production'
process.loadEnvFile('.env')
const port = process.env.PORT || '3000'
const server = spawn(
  process.execPath,
  [
    'node_modules/next/dist/bin/next',
    'start',
    '-H',
    process.env.BIND_ADDRESS || '127.0.0.1',
    '-p',
    port,
  ],
  { stdio: 'inherit' },
)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.kill(sig))
server.on('exit', (code) => process.exit(code ?? 0))
function run() {
  try {
    automatic()
  } catch (e) {
    console.error('Automatische Sicherung fehlgeschlagen', e)
  }
}
run()
setInterval(run, 3600000).unref()
