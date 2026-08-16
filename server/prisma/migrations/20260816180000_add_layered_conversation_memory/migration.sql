CREATE TABLE "room_memories" (
  "roomId" UUID NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "facts" JSONB NOT NULL DEFAULT '[]',
  "decisions" JSONB NOT NULL DEFAULT '[]',
  "openQuestions" JSONB NOT NULL DEFAULT '[]',
  "lastSummarizedSequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "room_memories_pkey" PRIMARY KEY ("roomId")
);

CREATE TABLE "memory_chunks" (
  "id" UUID NOT NULL,
  "roomId" UUID NOT NULL,
  "startSequence" INTEGER NOT NULL,
  "endSequence" INTEGER NOT NULL,
  "summary" TEXT NOT NULL,
  "keywords" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "memory_chunks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "character_memories" (
  "roomId" UUID NOT NULL,
  "characterId" UUID NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "lastSummarizedSequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "character_memories_pkey" PRIMARY KEY ("roomId", "characterId")
);

CREATE UNIQUE INDEX "memory_chunks_roomId_startSequence_endSequence_key"
ON "memory_chunks"("roomId", "startSequence", "endSequence");

CREATE INDEX "room_memories_updatedAt_idx" ON "room_memories"("updatedAt" DESC);
CREATE INDEX "memory_chunks_roomId_endSequence_idx" ON "memory_chunks"("roomId", "endSequence" DESC);
CREATE INDEX "character_memories_characterId_updatedAt_idx" ON "character_memories"("characterId", "updatedAt" DESC);

ALTER TABLE "room_memories"
ADD CONSTRAINT "room_memories_roomId_fkey"
FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "memory_chunks"
ADD CONSTRAINT "memory_chunks_roomId_fkey"
FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "character_memories"
ADD CONSTRAINT "character_memories_roomId_fkey"
FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "character_memories"
ADD CONSTRAINT "character_memories_characterId_fkey"
FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
