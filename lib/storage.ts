import { PrismaClient, Prisma } from '@prisma/client'
import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { today, type Data } from './model'
import { readConfig } from './company'
import { listBackups } from '../scripts/backup.mjs'
const shared = globalThis as typeof globalThis & { prisma?: PrismaClient }
export const db = (shared.prisma ??= new PrismaClient({
  datasourceUrl: 'file:' + path.resolve('data/kontur.db'),
}))
export type Tx = Prisma.TransactionClient
export class Problem extends Error {}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Problem(message)
}
export const now = () => new Date().toISOString()
export const digest = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
export const random = () => randomBytes(32).toString('hex')
export async function passwordHash(pass: string, salt = random()) {
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(pass, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (e, v) =>
      e ? reject(e) : resolve(v),
    ),
  )
  return salt + ':' + key.toString('hex')
}
export async function verify(pass: string, hash: string) {
  const a = Buffer.from(await passwordHash(pass, hash.split(':')[0])),
    b = Buffer.from(hash)
  return a.length === b.length && timingSafeEqual(a, b)
}
export const json = (obj: unknown) =>
  JSON.stringify(obj, (_, v) => (typeof v === 'bigint' ? Number(v) : v))
export async function audit(tx: Tx, actor: string, action: string, ref = '', details: unknown = '') {
  await tx.audit.create({
    data: {
      actor,
      action,
      ref,
      at: now(),
      details: typeof details === 'string' ? details : json(details),
    },
  })
}
export function filePath(hash: string) {
  check(/^[0-9a-f]{64}$/.test(hash), 'Ungültige Datei.')
  return path.resolve('data/files', hash)
}
export function saveFile(b: Buffer) {
  const key = digest(b),
    dest = filePath(key)
  if (!fs.existsSync(dest)) {
    const tmp = dest + '.' + random()
    fs.writeFileSync(tmp, b, { mode: 0o600, flush: true })
    fs.renameSync(tmp, dest)
  }
  return key
}
export function readFile(key: string) {
  const b = fs.readFileSync(filePath(key))
  check(digest(b) === key, 'Datei beschädigt. Bitte Sicherung prüfen.')
  return b
}
export async function state(tx: Tx, user: string): Promise<Data> {
  const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
  const docs = (
    await tx.document.findMany({
      include: { cancellation: true },
      orderBy: [{ date: 'desc' }, { created: 'desc' }],
    })
  ).map((d) => ({ ...d, items: JSON.parse(d.items), snapshot: JSON.parse(d.snapshot) }))
  const entries = await tx.entry.findMany({ orderBy: [{ date: 'desc' }, { created: 'desc' }] })
  const customers = await tx.customer.findMany({ orderBy: { name: 'asc' } }),
    products = await tx.product.findMany({ orderBy: { name: 'asc' } })
  const receipts = await tx.receipt.findMany({ orderBy: { created: 'desc' } })
  const history = await tx.audit.findMany({ orderBy: { id: 'desc' } })
  return JSON.parse(
    json({
      user,
      config: readConfig(settings.data),
      version: settings.version,
      demo: settings.demo,
      today: today(),
      docs,
      entries,
      customers,
      products,
      receipts,
      history,
      backups: listBackups(),
    }),
  )
}
export const day = z.iso.date()
export const short = z.string().trim().max(120)
export const required = short.min(1)
export const text = z.string().trim().max(3000)
export const id = z.string().max(64).min(1)
export const price = z.int().min(0).max(99999999999)
export const tax = z.int().min(0).max(10000)
export const version = z.int().positive()
export const email = z.union([z.literal(''), z.email().max(120)])
