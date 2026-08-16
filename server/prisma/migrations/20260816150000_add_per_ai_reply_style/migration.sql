CREATE TYPE "ChatReplyStyle" AS ENUM ('COMPACT', 'NATURAL', 'QUICK', 'DETAILED');

ALTER TABLE "room_characters"
ADD COLUMN "replyStyle" "ChatReplyStyle" NOT NULL DEFAULT 'NATURAL';
