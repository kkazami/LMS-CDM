-- Year levels go from 1st to 4th year.
UPDATE "Course" SET "yearLevel" = 4 WHERE "yearLevel" > 4;
ALTER TABLE "Course" DROP CONSTRAINT IF EXISTS "Course_yearLevel_check";
ALTER TABLE "Course" ADD CONSTRAINT "Course_yearLevel_check" CHECK ("yearLevel" IS NULL OR "yearLevel" BETWEEN 1 AND 4);
