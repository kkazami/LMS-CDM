import assert from 'node:assert/strict';
import { inspectSupportTicketAttachment, migrationName, upgradeSupportTicketAttachment } from '../../scripts/support-ticket-attachment-database.mjs';
import { createDisposablePostgres } from '../labs/postgres-fixture.mjs';

const cluster = await createDisposablePostgres();
try {
  const { owner } = cluster;
  const runtime = await cluster.connect();
  await owner.query(`CREATE TABLE "SupportTicket" (id text PRIMARY KEY);
    INSERT INTO "SupportTicket" VALUES ('existing-ticket');
    CREATE TABLE "_prisma_migrations" (
      id text PRIMARY KEY, checksum text NOT NULL, migration_name text NOT NULL,
      finished_at timestamptz, started_at timestamptz NOT NULL, rolled_back_at timestamptz,
      applied_steps_count integer NOT NULL,
      CONSTRAINT reject_attachment_receipt CHECK (migration_name <> '20261127000000_support_ticket_attachment')
    );
    INSERT INTO "_prisma_migrations" VALUES ('baseline','synthetic','baseline',now(),now(),NULL,1)`);

  const missing = { present: false, ready: false, runtimeAccess: false };
  assert.deepEqual(await inspectSupportTicketAttachment(runtime), missing);
  await assert.rejects(upgradeSupportTicketAttachment(owner, 'bqual_test_app'), { code: '23514' });
  assert.deepEqual(await inspectSupportTicketAttachment(runtime), missing);
  await owner.query('ALTER TABLE "_prisma_migrations" DROP CONSTRAINT reject_attachment_receipt');

  assert.equal(await upgradeSupportTicketAttachment(owner, 'bqual_test_app'), 'APPLIED');
  assert.deepEqual(await inspectSupportTicketAttachment(runtime), { present: true, ready: true, runtimeAccess: true });
  const history = await owner.query('SELECT migration_name FROM "_prisma_migrations" ORDER BY started_at');
  assert.deepEqual(history.rows.map(row => row.migration_name), ['baseline', migrationName]);
  assert.equal(await upgradeSupportTicketAttachment(owner, 'bqual_test_app'), 'ALREADY_APPLIED');

  const insert = (ticketId) => runtime.query(`INSERT INTO "SupportTicketAttachment" VALUES ($1, 'test.png', 'image/png', $2)`, [ticketId, Buffer.from('fixture')]);
  await assert.rejects(insert('missing-ticket'), { code: '23503' });
  await insert('existing-ticket');
  const attachment = await runtime.query('SELECT "fileName" FROM "SupportTicketAttachment"');
  assert.deepEqual(attachment.rows, [{ fileName: 'test.png' }]);
  await assert.rejects(runtime.query(`UPDATE "SupportTicketAttachment" SET "fileName"='updated.png'`), { code: '42501' });

  await owner.query('REVOKE INSERT ON "SupportTicketAttachment" FROM bqual_test_app');
  assert.deepEqual(await inspectSupportTicketAttachment(runtime), { present: true, ready: true, runtimeAccess: false });
  await assert.rejects(upgradeSupportTicketAttachment(owner, 'bqual_test_app'), /runtime grants need review/);
  console.log('PASS attachment deployment check, transactional rollback, isolated migration, runtime grants, and repeat apply');
} finally {
  await cluster.stop();
}
