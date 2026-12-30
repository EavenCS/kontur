import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
const root = path.resolve('data'),
  folder = path.join(root, 'backups'),
  database = path.join(root, 'kontur.db')
const pattern = /^(auto|manuell|vor-restore)-[0-9TZ-]+-[a-f0-9]{8}\.kontur$/
const sha = (b) => createHash('sha256').update(b).digest('hex')
export function backupPath(name) {
  if (!pattern.test(name)) throw Error('Ungültiger Sicherungsname')
  return path.join(folder, name)
}
export function listBackups() {
  return fs
    .readdirSync(folder)
    .filter((n) => pattern.test(n))
    .map((name) => {
      const info = fs.statSync(backupPath(name))
      return { name, size: info.size, created: info.mtime.toISOString() }
    })
    .sort((a, b) => b.created.localeCompare(a.created))
}
function hashes(db) {
  const set = new Set()
  for (const { hash } of db
    .prepare(
      'SELECT hash FROM Receipt UNION SELECT pdf FROM Document WHERE pdf IS NOT NULL UNION SELECT pdf FROM Cancellation',
    )
    .all())
    set.add(hash)
  for (const { data } of db
    .prepare('SELECT data FROM Settings UNION SELECT snapshot AS data FROM Document')
    .all()) {
    const v = JSON.parse(data),
      h = v.company?.logo || v.logo
    if (h) set.add(h)
  }
  for (const h of set) if (!/^[a-f0-9]{64}$/.test(h)) throw Error('Ungültiger Dateiverweis')
  return set
}
export function createBackup(type = 'manuell') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const name = type + '-' + stamp + '-' + randomUUID().slice(0, 8) + '.kontur',
    dest = backupPath(name),
    temp = dest + '.tmp'
  const source = new DatabaseSync(database)
  try {
    source.exec('PRAGMA busy_timeout=10000')
    if (!source.prepare('SELECT id FROM Account').get()) return
    source.prepare('VACUUM INTO ?').run(temp)
  } finally {
    source.close()
  }
  const copy = new DatabaseSync(temp)
  try {
    fs.chmodSync(temp, 0o600)
    copy.exec(
      'PRAGMA secure_delete=ON; DELETE FROM Session; CREATE TABLE ArchiveBlob (hash TEXT PRIMARY KEY, content BLOB NOT NULL); BEGIN',
    )
    const write = copy.prepare('INSERT INTO ArchiveBlob VALUES(?,?)')
    for (const key of hashes(copy)) {
      const bytes = fs.readFileSync(path.join(root, 'files', key))
      if (sha(bytes) !== key) throw Error('Prüfsumme stimmt nicht')
      write.run(key, bytes)
    }
    copy.exec('COMMIT')
  } catch (e) {
    copy.close()
    fs.unlinkSync(temp)
    throw e
  }
  copy.close()
  fs.renameSync(temp, dest)
  return name
}
export function automatic() {
  const stamp = new Date().toISOString().slice(0, 10)
  const previous = listBackups().filter((b) => b.name.startsWith('auto-'))
  if (previous.some((x) => x.name.startsWith('auto-' + stamp))) return
  if (!createBackup('auto')) return
  const keep = Number(process.env.BACKUP_KEEP || 14)
  if (Number.isInteger(keep) && keep >= 1)
    for (const b of previous.slice(keep - 1)) fs.unlinkSync(backupPath(b.name))
}
export function restore(name, actor, expectedHash) {
  const file = backupPath(name)
  const archive = new DatabaseSync(file, { readOnly: true })
  const target = new DatabaseSync(database)
  const tables = [
    'Account',
    'Settings',
    'Customer',
    'Product',
    'Document',
    'Cancellation',
    'Receipt',
    'Entry',
    'Audit',
  ]
  try {
    archive.exec('PRAGMA trusted_schema=OFF')
    if (
      archive.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      archive.prepare('PRAGMA foreign_key_check').get()
    )
      throw Error('Archiv beschädigt')
    const schema = (db) =>
      JSON.stringify(
        db
          .prepare(
            'SELECT migration_name, checksum FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name',
          )
          .all(),
      )
    if (
      schema(archive) !== schema(target) ||
      !archive.prepare('SELECT id FROM Account WHERE id=1').get()
    )
      throw Error('Archivversion passt nicht')
    for (const key of hashes(archive)) {
      const row = archive.prepare('SELECT content FROM ArchiveBlob WHERE hash=?').get(key)
      if (!row || sha(row.content) !== key) throw Error('Archivdatei beschädigt')
      const filePath = path.join(root, 'files', key)
      if (!fs.existsSync(filePath) || sha(fs.readFileSync(filePath)) !== key) {
        const tmp = filePath + '.' + randomUUID()
        fs.writeFileSync(tmp, row.content, { mode: 0o600, flush: true })
        fs.renameSync(tmp, filePath)
      }
    }
    target.exec('PRAGMA busy_timeout=10000; PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;')
    target.prepare('ATTACH DATABASE ? AS saved').run(file)
    target.exec('BEGIN IMMEDIATE; PRAGMA defer_foreign_keys=ON;')
    if (target.prepare('SELECT password FROM Account WHERE id=1').get()?.password !== expectedHash)
      throw Error('Zugang geändert')
    createBackup('vor-restore')
    for (const key of ['document', 'payment', 'cancellation', 'audit']) {
      target.exec('DROP TRIGGER protect_' + key + '; DROP TRIGGER keep_' + key)
    }
    target.exec('DELETE FROM Session')
    for (const t of [...tables].reverse()) target.exec('DELETE FROM main."' + t + '"')
    for (const t of tables) target.exec('INSERT INTO main."' + t + '" SELECT * FROM saved."' + t + '"')
    target.exec(fs.readFileSync(path.resolve('scripts/guards.sql'), 'utf8'))
    target
      .prepare('INSERT INTO Audit (actor,action,at,ref,details) VALUES (?,?,?,?,?)')
      .run(actor, 'Sicherung wiederhergestellt', new Date().toISOString(), '', name)
    target.exec('COMMIT')
  } finally {
    target.close()
    archive.close()
  }
}
