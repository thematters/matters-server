#!/usr/bin/env node
/**
 * READ-ONLY audit of Cloudflare Images: finds images that can be deleted safely.
 * Nothing is deleted. Outputs CSV files for review.
 *
 *   orphans.csv  CF image with no `asset` row and not referenced by any text/json
 *                column in the database (category 2).
 *   banned.csv   image uploaded by a permanently banned user (state = 'banned' and
 *                no pending auto-unban punish_record), not referenced by content of
 *                other users nor by non-owner foreign keys.
 *   summary.json counts by type and upload year.
 *
 * Run against a READ REPLICA with a read-only CF token (Account > Cloudflare Images > Read):
 *
 *   CF_ACCOUNT_ID=... CF_API_TOKEN=... \
 *   MATTERS_PG_HOST=... MATTERS_PG_USER=... MATTERS_PG_PASSWORD=... MATTERS_PG_DATABASE=... \
 *   node db/bin/cf-images-audit.mjs
 *
 * Optional: ENV_PREFIX (default prod), GRACE_DAYS (default 30),
 *           BANNED_MIN_DAYS (default 90), OUT_DIR (default ./cf-audit-out)
 */
import fs from 'node:fs'
import path from 'node:path'

import pg from 'pg'

const {
  CF_ACCOUNT_ID,
  CF_API_TOKEN,
  ENV_PREFIX = 'prod',
  GRACE_DAYS = '30',
  BANNED_MIN_DAYS = '90',
  OUT_DIR = './cf-audit-out',
} = process.env

if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
  console.error('CF_ACCOUNT_ID and CF_API_TOKEN are required')
  process.exit(1)
}

const DAY = 24 * 60 * 60 * 1000
const graceCutoff = Date.now() - Number(GRACE_DAYS) * DAY
const prefix = `${ENV_PREFIX}/`
const log = (...args) => console.error(new Date().toISOString(), ...args)

// Refs are matched by UUID after a "/", regardless of domain or extension:
// the web client rewrites legacy https://assets.matters.news/<type>/<uuid>.<ext>
// URLs to Cloudflare and may swap the extension (toSizedImageURL / changeExt).
const UUID =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
const REF_PATTERN = `/(${UUID})`
const uuidOf = (key) => key.match(new RegExp(UUID))?.[0].toLowerCase()

// Extract refs inside Postgres so only UUIDs (not full HTML) are transferred.
// $1 = REF_PATTERN, $2 = banned author ids (attributable queries only)
const refQuery = (expr, from, where = 'TRUE') => `
  SELECT DISTINCT lower((regexp_matches(${expr}, $1, 'g'))[1]) AS ref
  FROM ${from}
  WHERE ${expr} ~ $1 AND ${where}`

// Content columns whose rows can be attributed to an author
const ATTRIBUTABLE = {
  // Every asset row contains its own key: only rows of other authors count
  'asset.path': refQuery(
    'path',
    'asset',
    '(author_id IS NULL OR NOT (author_id = ANY($2::bigint[])))'
  ),
  'article_content.content': refQuery(
    'ac.content',
    'article_content ac',
    `EXISTS (
      SELECT 1 FROM article_version av JOIN article a ON a.id = av.article_id
      WHERE av.content_id = ac.id AND NOT (a.author_id = ANY($2::bigint[]))
    )`
  ),
  'draft.content': refQuery(
    'content',
    'draft',
    'NOT (author_id = ANY($2::bigint[]))'
  ),
  'comment.content': refQuery(
    'content',
    'comment',
    'NOT (author_id = ANY($2::bigint[]))'
  ),
  'moment.content': refQuery(
    'content',
    'moment',
    'NOT (author_id = ANY($2::bigint[]))'
  ),
}

// FK columns referencing asset whose row belongs to the asset's own author
const OWNER_FK_TABLES = new Set([
  'user',
  'draft',
  'article_version',
  'moment_asset',
  'asset_map',
])

const listCloudflareImages = async () => {
  const images = new Map() // key (without prefix) -> uploaded ms
  let token
  let total = 0
  do {
    const url = new URL(
      `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/images/v2`
    )
    url.searchParams.set('per_page', '10000')
    if (token) {
      url.searchParams.set('continuation_token', token)
    }
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${CF_API_TOKEN}` },
    })
    const body = await res.json()
    if (
      !res.ok ||
      body.success !== true ||
      !Array.isArray(body.result?.images)
    ) {
      throw new Error(
        `CF list failed: ${res.status} ${JSON.stringify(body.errors)}`
      )
    }
    for (const img of body.result.images) {
      total++
      if (img.id.startsWith(prefix)) {
        images.set(img.id.slice(prefix.length), Date.parse(img.uploaded))
      }
    }
    token = body.result.continuation_token
    log(`CF listed ${total}, ${prefix}* ${images.size}`)
  } while (token)
  return images
}

const scanTextColumns = async (client) => {
  const { rows: cols } = await client.query(`
    SELECT c.table_name, c.column_name FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      AND c.data_type IN ('text', 'character varying', 'json', 'jsonb')`)
  const all = new Set()
  const nonAttributable = new Set()
  for (const { table_name: t, column_name: c } of cols) {
    const key = `${t}.${c}`
    const { rows } = await client.query(refQuery(`"${c}"::text`, `"${t}"`), [
      REF_PATTERN,
    ])
    for (const { ref } of rows) {
      all.add(ref)
      if (!ATTRIBUTABLE[key]) {
        nonAttributable.add(ref)
      }
    }
    if (rows.length) {
      log(`scanned ${key}: ${rows.length} refs`)
    }
  }
  return { all, nonAttributable }
}

const main = async () => {
  const client = new pg.Client({
    host: process.env.MATTERS_PG_HOST,
    user: process.env.MATTERS_PG_USER,
    password: process.env.MATTERS_PG_PASSWORD,
    database: process.env.MATTERS_PG_DATABASE,
    port: Number(process.env.MATTERS_PG_PORT || 5432),
  })
  await client.connect()
  // Guard against accidental writes
  await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY')

  const cfImages = await listCloudflareImages()

  // asset rows keyed by path
  const assets = new Map()
  let lastId = 0
  for (;;) {
    const { rows } = await client.query(
      `SELECT id, path, author_id, type FROM asset WHERE id > $1 ORDER BY id LIMIT 50000`,
      [lastId]
    )
    if (!rows.length) {
      break
    }
    for (const r of rows) {
      assets.set(r.path, r)
    }
    lastId = rows[rows.length - 1].id
    log(`assets loaded ${assets.size}`)
  }

  const { all: refsAll, nonAttributable } = await scanTextColumns(client)

  // Permanently banned users: no unarchived punish_record (pending auto-unban)
  const { rows: bannedRows } = await client.query(
    `SELECT u.id FROM "user" u
     WHERE u.state = 'banned'
       AND u.updated_at < now() - make_interval(days => $1::int)
       AND NOT EXISTS (
         SELECT 1 FROM punish_record p
         WHERE p.user_id = u.id AND p.state = 'banned' AND p.archived = false
       )`,
    [BANNED_MIN_DAYS]
  )
  const bannedIds = bannedRows.map((r) => r.id)
  const bannedSet = new Set(bannedIds)
  log(`permanently banned users: ${bannedIds.length}`)

  // Refs from content NOT owned by banned users
  const refsByOthers = new Set(nonAttributable)
  for (const [key, sql] of Object.entries(ATTRIBUTABLE)) {
    const { rows } = await client.query(sql, [REF_PATTERN, bannedIds])
    rows.forEach(({ ref }) => refsByOthers.add(ref))
    log(`scanned ${key} excluding banned authors: ${rows.length} refs`)
  }

  // Asset ids referenced by FKs from non-owner tables (campaign, announcement...)
  const { rows: fks } = await client.query(`
    SELECT kcu.table_name, kcu.column_name
    FROM information_schema.referential_constraints rc
    JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = rc.constraint_name
    JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = rc.unique_constraint_name
    WHERE ccu.table_name = 'asset' AND kcu.table_schema = 'public'`)
  const foreignUsedAssetIds = new Set()
  for (const { table_name: t, column_name: c } of fks) {
    if (OWNER_FK_TABLES.has(t)) {
      continue
    }
    const { rows } = await client.query(
      `SELECT DISTINCT "${c}" AS id FROM "${t}" WHERE "${c}" IS NOT NULL`
    )
    rows.forEach((r) => foreignUsedAssetIds.add(String(r.id)))
    log(`fk ${t}.${c}: ${rows.length} assets`)
  }
  await client.end()

  // Classify
  const orphans = []
  const banned = []
  for (const [key, uploaded] of cfImages) {
    const uuid = uuidOf(key)
    // Keys without a UUID cannot be matched against content: never a candidate
    if (!uuid || !(uploaded < graceCutoff)) {
      continue
    }
    const asset = assets.get(key)
    if (!asset) {
      if (!refsAll.has(uuid)) {
        orphans.push({ key, uploaded })
      }
      continue
    }
    if (
      bannedSet.has(asset.author_id) &&
      !refsByOthers.has(uuid) &&
      !foreignUsedAssetIds.has(String(asset.id))
    ) {
      banned.push({ key, uploaded, asset })
    }
  }

  fs.mkdirSync(OUT_DIR, { recursive: true })
  const iso = (ms) => new Date(ms).toISOString()
  fs.writeFileSync(
    path.join(OUT_DIR, 'orphans.csv'),
    'cf_id,uploaded\n' +
      orphans.map((o) => `${prefix}${o.key},${iso(o.uploaded)}`).join('\n')
  )
  fs.writeFileSync(
    path.join(OUT_DIR, 'banned.csv'),
    'cf_id,uploaded,asset_id,author_id,type\n' +
      banned
        .map(
          (b) =>
            `${prefix}${b.key},${iso(b.uploaded)},${b.asset.id},${
              b.asset.author_id
            },${b.asset.type}`
        )
        .join('\n')
  )

  const tally = (list) => {
    const out = {}
    for (const { key, uploaded } of list) {
      const bucket = `${key.split('/')[0]}:${new Date(
        uploaded
      ).getUTCFullYear()}`
      out[bucket] = (out[bucket] || 0) + 1
    }
    return out
  }
  const summary = {
    prefix: ENV_PREFIX,
    graceDays: Number(GRACE_DAYS),
    cfImagesInPrefix: cfImages.size,
    assetRows: assets.size,
    referencedInText: refsAll.size,
    bannedUsers: bannedIds.length,
    orphans: orphans.length,
    bannedImages: banned.length,
    orphansByTypeYear: tally(orphans),
    bannedByTypeYear: tally(banned),
  }
  fs.writeFileSync(
    path.join(OUT_DIR, 'summary.json'),
    JSON.stringify(summary, null, 2)
  )
  console.log(JSON.stringify(summary, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
