BEGIN;

CREATE TABLE public."BackupRun" (
    "id" TEXT PRIMARY KEY,
    "instituteId" TEXT NOT NULL,
    "triggeredById" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'MANUAL',
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "tables" JSONB NOT NULL DEFAULT '{}',
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "checksum" TEXT NOT NULL DEFAULT '',
    "storage" TEXT NOT NULL DEFAULT 'NONE',
    "blobUrl" TEXT,
    "archive" BYTEA,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "BackupRun_instituteId_fkey"
        FOREIGN KEY ("instituteId") REFERENCES public."Institute"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "BackupRun_instituteId_startedAt_idx" ON public."BackupRun"("instituteId", "startedAt");

CREATE TABLE public."SystemSetting" (
    "id" TEXT PRIMARY KEY,
    "instituteId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SystemSetting_instituteId_fkey"
        FOREIGN KEY ("instituteId") REFERENCES public."Institute"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SystemSetting_instituteId_key_key" ON public."SystemSetting"("instituteId", "key");

DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lms_web_runtime_v1') THEN
        GRANT SELECT, INSERT, UPDATE ON TABLE public."BackupRun" TO lms_web_runtime_v1;
        GRANT SELECT, INSERT, UPDATE ON TABLE public."SystemSetting" TO lms_web_runtime_v1;
    END IF;
END $$;

COMMIT;
