-- Store rules and reusable knowledge separately from the room's general background.
ALTER TABLE "chat_rooms"
ADD COLUMN "sharedRules" TEXT,
ADD COLUMN "sharedKnowledge" TEXT;

-- Per-character probability of joining after the first AI response.
ALTER TABLE "room_characters"
ADD COLUMN "followUpChance" DOUBLE PRECISION NOT NULL DEFAULT 0.45;
