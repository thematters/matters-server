#!/usr/bin/env node
/**
 * Back up then delete Cloudflare Images, one by one.
 * An image is deleted ONLY after its original was downloaded and written to disk.
 *
 *   node cf-backup-delete.mjs <list.txt> <backupDir> [--limit N] [--dry-run]
 *
 * Env: CF_ACCOUNT_ID, CF_API_TOKEN_EDIT (Images Edit), RPS (default 3, shared with prod)
 * Resumable: ids already in <backupDir>/done.log are skipped.
 * Logs (TSV): done.log (id, bytes, sha256, time), failed.log (id, stage, detail)
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const [listFile, backupDir, ...rest] = process.argv.slice(2)
const limit = rest.includes('--limit')
  ? Number(rest[rest.indexOf('--limit') + 1])
  : Infinity
const dryRun = rest.includes('--dry-run')
const { CF_ACCOUNT_ID, CF_API_TOKEN_EDIT, RPS = '3' } = process.env

if (!listFile || !backupDir || !CF_ACCOUNT_ID || !CF_API_TOKEN_EDIT) {
  console.error(
    'usage: CF_ACCOUNT_ID=.. CF_API_TOKEN_EDIT=.. node cf-backup-delete.mjs <list> <backupDir> [--limit N] [--dry-run]'
  )
  process.exit(1)
}

const API = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/images/v1`
const auth = { Authorization: `Bearer ${CF_API_TOKEN_EDIT}` }
const doneLog = path.join(backupDir, dryRun ? 'dry-run.log' : 'done.log')
const failedLog = path.join(backupDir, 'failed.log')
fs.mkdirSync(backupDir, { recursive: true })

const done = new Set(
  fs.existsSync(doneLog)
    ? fs
        .readFileSync(doneLog, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => l.split('\t')[0])
    : []
)
const ids = fs
  .readFileSync(listFile, 'utf8')
  .split('\n')
  .map((s) => s.trim())
  .filter((s) => s && !done.has(s))
  .slice(0, limit)

// Global rate limiter: at most RPS requests per second across all calls
const interval = 1000 / Number(RPS)
let nextSlot = Date.now()
const throttle = async () => {
  const now = Date.now()
  const wait = Math.max(0, nextSlot - now)
  nextSlot = Math.max(now, nextSlot) + interval
  if (wait) {
    await new Promise((r) => setTimeout(r, wait))
  }
}

const call = async (url, init = {}) => {
  for (let attempt = 1; ; attempt++) {
    await throttle()
    let res
    try {
      res = await fetch(url, {
        ...init,
        headers: auth,
        signal: AbortSignal.timeout(120000),
      })
    } catch (err) {
      if (attempt >= 5) {
        throw err
      }
      await new Promise((r) => setTimeout(r, 5000 * attempt))
      continue
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 8) {
      const retryAfter = Number(res.headers.get('retry-after')) || 15
      await res.arrayBuffer().catch(() => {})
      await new Promise((r) => setTimeout(r, retryAfter * 1000))
      continue
    }
    return res
  }
}

const fail = (id, stage, detail) => {
  fs.appendFileSync(failedLog, `${id}\t${stage}\t${detail}\n`)
  stats.failed++
}

const stats = { done: 0, bytes: 0, failed: 0, missing: 0 }
const started = Date.now()

for (const id of ids) {
  const enc = encodeURIComponent(id)

  // 1. Download original
  let buf
  try {
    const res = await call(`${API}/${enc}/blob`)
    const type = res.headers.get('content-type') || ''
    if (res.status === 404) {
      await res.arrayBuffer()
      fs.appendFileSync(failedLog, `${id}\tmissing\t404\n`)
      stats.missing++
      continue
    }
    if (res.status !== 200 || type.includes('application/json')) {
      fail(id, 'backup', `${res.status} ${(await res.text()).slice(0, 200)}`)
      continue
    }
    buf = Buffer.from(await res.arrayBuffer())
  } catch (err) {
    fail(id, 'backup', String(err).slice(0, 200))
    continue
  }
  if (!buf.length) {
    fail(id, 'backup', 'empty body')
    continue
  }

  // 2. Write and verify backup
  const file = path.join(backupDir, 'files', id)
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, buf)
    if (fs.statSync(file).size !== buf.length) {
      throw new Error('size mismatch after write')
    }
  } catch (err) {
    fail(id, 'write', String(err).slice(0, 200))
    continue
  }
  const sha = crypto.createHash('sha256').update(buf).digest('hex')

  // 3. Delete from Cloudflare
  if (!dryRun) {
    try {
      const res = await call(`${API}/${enc}`, { method: 'DELETE' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body.success !== true) {
        fail(id, 'delete', `${res.status} ${JSON.stringify(body.errors)}`)
        continue
      }
    } catch (err) {
      fail(id, 'delete', String(err).slice(0, 200))
      continue
    }
  }

  fs.appendFileSync(
    doneLog,
    `${id}\t${buf.length}\t${sha}\t${new Date().toISOString()}${
      dryRun ? '\tdry-run' : ''
    }\n`
  )
  stats.done++
  stats.bytes += buf.length
  if (stats.done % 100 === 0) {
    const mins = (Date.now() - started) / 60000
    console.log(
      `${new Date().toISOString()} done ${stats.done}/${ids.length}, ${(
        stats.bytes / 1048576
      ).toFixed(0)} MB, failed ${stats.failed}, missing ${stats.missing}, ${(
        stats.done / mins
      ).toFixed(0)}/min`
    )
  }
}

console.log(
  `FINISHED ${listFile}: done ${stats.done}, ${(stats.bytes / 1048576).toFixed(
    1
  )} MB, failed ${stats.failed}, missing ${stats.missing}${
    dryRun ? ' (dry-run, nothing deleted)' : ''
  }`
)
