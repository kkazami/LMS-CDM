-- ITE student Owl Wardrobe: stores each ITE student's equipped hat, level-unlocked outfit, and seen unlock notices.
CREATE TABLE "IteOwlWardrobe" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hatId" TEXT NOT NULL DEFAULT 'none',
    "outfitId" TEXT NOT NULL DEFAULT 'none',
    "seenUnlockIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IteOwlWardrobe_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IteOwlWardrobe_userId_key" ON "IteOwlWardrobe"("userId");

ALTER TABLE "IteOwlWardrobe" ADD CONSTRAINT "IteOwlWardrobe_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lms_web_runtime_v1') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."IteOwlWardrobe" TO lms_web_runtime_v1;
    END IF;
END $$;
