# Support ticket attachments database upgrade

The Vercel build checks for `SupportTicketAttachment` and the app role’s `SELECT` and `INSERT` permissions. If the attachment table is missing, apply `20261127000000_support_ticket_attachment` to the database used by that deployment.

The operator command below applies only that migration. It creates the attachment table and its link to existing support tickets, grants the web runtime its required access, and records the migration in Prisma history in one transaction. Other pending migrations are left for their own releases.

1. Confirm the configured web `DATABASE_URL` points to the Vercel database for this release. Keep the web runtime connection restricted. In a secure operator terminal, set `SUPPORT_TICKET_MIGRATION_DATABASE_URL` to a separate owner connection for that same database.
2. Run `node scripts/support-ticket-attachment-database.mjs --apply` from the repository root. Expect `APPLIED` or `ALREADY_APPLIED`, followed by `ready: true` and `runtimeAccess: true`.
3. Run `node scripts/programming-coursework-database.mjs --check` through the web runtime connection. Expect `missingPrismaColumns: []` and `supportTicketAttachment.ready` and `supportTicketAttachment.runtimeAccess` both `true`.
4. Retry the failed Vercel deployment. Verify that an authorized user can submit a problem report with an attachment and that an authorized admin can open it.
