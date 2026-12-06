-- Year level of the students a class is for (1st to 5th year). Null when not set.
ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "yearLevel" INTEGER;
DO $$ BEGIN
  ALTER TABLE "Course" ADD CONSTRAINT "Course_yearLevel_check" CHECK ("yearLevel" IS NULL OR "yearLevel" BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "Course_instituteId_programId_yearLevel_idx" ON "Course"("instituteId", "programId", "yearLevel");
