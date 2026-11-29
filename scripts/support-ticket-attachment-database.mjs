import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escapeIdentifier, Pool } from 'pg';
import { configuration, databaseIdentity, poolOptions } from './ohmward/check-database.mjs';

export const migrationName = '20261127000000_support_ticket_attachment';
const sql = fs.readFileSync(new URL(`../prisma/migrations/${migrationName}/migration.sql`, import.meta.url), 'utf8');
const canonicalSql = sql.replace(/\r\n/g, '\n');
const hash = (text) => createHash('sha256').update(text).digest('hex');
const checksum = hash(canonicalSql);
const acceptedChecksums = new Set([checksum, hash(canonicalSql.replace(/\n/g, '\r\n'))]);

export async function inspectSupportTicketAttachment(client, runtimeRole = null) {
  const { table } = (await client.query(`SELECT to_regclass('public."SupportTicketAttachment"')::oid AS "table"`)).rows[0];
  if (table === null) return { present: false, ready: false, runtimeAccess: false };

  const columns = (await client.query(`SELECT attname AS name, atttypid::regtype::text AS type, attnotnull AS required
    FROM pg_attribute WHERE attrelid=$1 AND attnum>0 AND NOT attisdropped`, [table])).rows;
  const types = { ticketId: 'text', fileName: 'text', mimeType: 'text', content: 'bytea' };
  const { primaryKey, ticketReference, runtimeAccess } = (await client.query(`
    SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=$1 AND contype='p' AND conkey=ARRAY[
      (SELECT attnum FROM pg_attribute WHERE attrelid=$1 AND attname='ticketId')]) AS "primaryKey",
    EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=$1 AND contype='f' AND convalidated
      AND confrelid=to_regclass('public."SupportTicket"') AND confdeltype='c' AND confupdtype='c'
      AND conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=$1 AND attname='ticketId')]
      AND confkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=confrelid AND attname='id')]) AS "ticketReference",
    has_table_privilege(COALESCE($2::name,current_user),$1,'SELECT')
      AND has_table_privilege(COALESCE($2::name,current_user),$1,'INSERT') AS "runtimeAccess"`, [table, runtimeRole])).rows[0];
  const ready = columns.length === 4 && columns.every(({ name, type, required }) => required && types[name] === type) && primaryKey && ticketReference;
  return { present: true, ready, runtimeAccess };
}

function fail(message) {
  const error = new Error(message);
  error.safe = true;
  throw error;
}

export async function upgradeSupportTicketAttachment(owner, runtimeRole) {
  await owner.query('BEGIN');
  try {
    await owner.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s'; SET LOCAL search_path=public,pg_catalog");
    await owner.query("SELECT pg_advisory_xact_lock(hashtextextended('lms-support-ticket-attachment-migration',0))");
    const { separate } = (await owner.query(`SELECT $1::name<>current_user AND NOT has_schema_privilege($1::name,'public','CREATE') AS separate`, [runtimeRole])).rows[0];
    if (!separate) fail('Use separate database owner and restricted web runtime connections.');

    const state = await inspectSupportTicketAttachment(owner, runtimeRole);
    const receipts = (await owner.query(`SELECT checksum,finished_at,rolled_back_at FROM public."_prisma_migrations" WHERE migration_name=$1`, [migrationName])).rows;
    if (receipts.length) {
      if (receipts.length !== 1 || !acceptedChecksums.has(receipts[0].checksum) || !receipts[0].finished_at || receipts[0].rolled_back_at || !state.ready || !state.runtimeAccess) {
        fail('The attachment migration history, table, or runtime grants need review.');
      }
      await owner.query('ROLLBACK');
      return 'ALREADY_APPLIED';
    }
    if (state.present) fail('The attachment table exists without a migration receipt. Review it before applying.');
    const { unfinished } = (await owner.query(`SELECT EXISTS(SELECT 1 FROM public."_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS unfinished`)).rows[0];
    if (unfinished) fail('Resolve the unfinished database migration before applying this upgrade.');

    if (!/^BEGIN;\s/.test(canonicalSql) || !/\nCOMMIT;\s*$/.test(canonicalSql)) fail('Expected a transactional attachment migration.');
    // Keep the schema change, runtime grant and receipt in the same transaction.
    await owner.query(canonicalSql.replace(/^BEGIN;/, '').replace(/\nCOMMIT;\s*$/, ''));
    await owner.query(`GRANT SELECT, INSERT ON TABLE public."SupportTicketAttachment" TO ${escapeIdentifier(runtimeRole)}`);
    const verified = await inspectSupportTicketAttachment(owner, runtimeRole);
    if (!verified.ready || !verified.runtimeAccess) fail('Attachment schema and runtime access verification failed.');
    await owner.query(`INSERT INTO public."_prisma_migrations"(id,checksum,finished_at,migration_name,started_at,applied_steps_count)
      VALUES($1,$2,CURRENT_TIMESTAMP,$3,CURRENT_TIMESTAMP,1)`, [randomUUID(), checksum, migrationName]);
    await owner.query('COMMIT');
    return 'APPLIED';
  } catch (error) {
    await owner.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function main() {
  const mode = process.argv[2] ?? '--check';
  if (!['--check', '--apply'].includes(mode) || process.argv.length > 3) fail('Use --check or --apply.');
  const { runtime, cli } = configuration(fileURLToPath(new URL('../', import.meta.url)));
  const target = databaseIdentity(runtime);
  if (cli && databaseIdentity(cli) !== target) fail('Root Prisma and web runtime point to different databases.');
  const web = new Pool(poolOptions(runtime));
  let owner;
  try {
    if (mode === '--apply') {
      const ownerUrl = process.env.SUPPORT_TICKET_MIGRATION_DATABASE_URL;
      if (!ownerUrl) fail('Set SUPPORT_TICKET_MIGRATION_DATABASE_URL to a separate database owner connection.');
      if (databaseIdentity(ownerUrl) !== target) fail('Owner and runtime connections must point to the same database.');
      owner = new Pool(poolOptions(ownerUrl));
      const { principal } = (await web.query('SELECT current_user AS principal')).rows[0];
      const client = await owner.connect();
      try {
        console.log(JSON.stringify({ status: await upgradeSupportTicketAttachment(client, principal), migration: migrationName }));
      } finally { client.release(); }
    }

    const result = await inspectSupportTicketAttachment(web);
    console.log(JSON.stringify({ migration: migrationName, ...result }));
    if (!result.ready || !result.runtimeAccess) process.exitCode = 1;
  } finally { await Promise.all([web.end(), owner?.end()]); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) main().catch(error => {
  console.error(JSON.stringify({ status: 'SUPPORT_TICKET_ATTACHMENT_NOT_READY', ...(error.safe ? { message: error.message } : { code: /^[A-Z0-9_]{1,40}$/.test(error.code || '') ? error.code : 'CHECK_FAILED' }) }));
  process.exitCode = 1;
});
