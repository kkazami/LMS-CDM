#!/usr/bin/env node
// Owner-run `prisma migrate deploy` for the shared Neon database.
//
// Why this exists:
// - DATABASE_URL is the restricted runtime role (lms_web_runtime_v1). It cannot
//   ALTER tables, so `prisma migrate deploy` with it fails with 42501.
// - Neon's "-pooler" endpoint (PgBouncer) does not keep Prisma's session advisory
//   lock reliably; a failed run can leave the lock held and later runs time out
//   with P1002. Migrations must use the direct endpoint.
//
// Usage (PowerShell; the owner URL stays in this terminal session only):
//   $env:MIGRATION_DATABASE_URL = '<neondb_owner connection string>'
//   pnpm db:deploy            # or: pnpm db:deploy -- status
//   Remove-Item Env:MIGRATION_DATABASE_URL
import { spawnSync } from 'node:child_process';

const raw = process.env.MIGRATION_DATABASE_URL;
if (!raw) {
  console.error('Set MIGRATION_DATABASE_URL to the database owner connection (for this terminal session only). DATABASE_URL stays the restricted runtime role.');
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  console.error('MIGRATION_DATABASE_URL is not a valid connection URL.');
  process.exit(1);
}
// Use Neon's direct endpoint: ep-xxx-pooler.region... -> ep-xxx.region...
url.hostname = url.hostname.replace(/-pooler(?=\.)/, '');

const command = process.argv.slice(2).filter(arg => arg !== '--')[0] === 'status' ? 'status' : 'deploy';
console.log(`prisma migrate ${command} as role "${decodeURIComponent(url.username)}" on ${url.hostname}${url.pathname}`);

const result = spawnSync('pnpm', ['exec', 'prisma', 'migrate', command], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, DATABASE_URL: url.toString() },
});
process.exit(result.status ?? 1);
