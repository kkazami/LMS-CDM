-- ICS students share flashcard decks with classmates; accepting copies the deck.
CREATE TABLE "FlashcardDeckShare" (
    "id" TEXT NOT NULL,
    "deckId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "copiedDeckId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FlashcardDeckShare_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FlashcardDeckShare_status_check" CHECK ("status" IN ('PENDING', 'ADDED', 'DISMISSED'))
);

CREATE UNIQUE INDEX "FlashcardDeckShare_deckId_recipientId_key" ON "FlashcardDeckShare"("deckId", "recipientId");
CREATE INDEX "FlashcardDeckShare_recipientId_status_updatedAt_idx" ON "FlashcardDeckShare"("recipientId", "status", "updatedAt");
CREATE INDEX "FlashcardDeckShare_senderId_idx" ON "FlashcardDeckShare"("senderId");

ALTER TABLE "FlashcardDeckShare" ADD CONSTRAINT "FlashcardDeckShare_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "FlashcardDeck"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlashcardDeckShare" ADD CONSTRAINT "FlashcardDeckShare_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FlashcardDeckShare" ADD CONSTRAINT "FlashcardDeckShare_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lms_web_runtime_v1') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."FlashcardDeckShare" TO lms_web_runtime_v1;
    END IF;
END $$;
