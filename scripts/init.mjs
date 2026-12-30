import fs from 'node:fs'
process.umask(0o077)
for (const name of ['data', 'data/files', 'data/backups']) fs.mkdirSync(name, { recursive: true })
if (!fs.existsSync('.env')) fs.copyFileSync('.env.example', '.env')
fs.closeSync(fs.openSync('data/kontur.db', 'a', 0o600))
