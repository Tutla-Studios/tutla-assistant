-- CreateTable
CREATE TABLE "server_logging" (
    "guildId" TEXT NOT NULL,
    "channelId" TEXT,
    "events" JSONB NOT NULL DEFAULT '{}',
    "ignoredChannels" JSONB NOT NULL DEFAULT '[]',
    "largeAvatars" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "server_logging_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "server_greeting" (
    "guildId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "channelId" TEXT,
    "message" JSONB NOT NULL,
    "dm" JSONB,
    "roleIds" JSONB NOT NULL DEFAULT '[]',
    "bots" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "server_greeting_pkey" PRIMARY KEY ("guildId","kind")
);

-- CreateTable
CREATE TABLE "auto_response" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "match" TEXT NOT NULL DEFAULT 'contains',
    "message" JSONB NOT NULL,
    "reply" BOOLEAN NOT NULL DEFAULT true,
    "deleteTrigger" BOOLEAN NOT NULL DEFAULT false,
    "cooldown" INTEGER NOT NULL DEFAULT 0,
    "channelIds" JSONB NOT NULL DEFAULT '[]',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auto_response_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_embed" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "message" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_embed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "starboard" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "emojiKey" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 3,
    "mode" TEXT NOT NULL DEFAULT 'board',
    "size" INTEGER NOT NULL DEFAULT 3,
    "message" JSONB NOT NULL,
    "entry" TEXT NOT NULL,
    "selfStar" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "starboard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "starred_message" (
    "starboardId" INTEGER NOT NULL,
    "messageId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "values" JSONB NOT NULL,
    "logMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "starred_message_pkey" PRIMARY KEY ("starboardId","messageId")
);

-- CreateIndex
CREATE INDEX "auto_response_guildId_idx" ON "auto_response"("guildId");

-- CreateIndex
CREATE UNIQUE INDEX "saved_embed_guildId_name_key" ON "saved_embed"("guildId", "name");

-- CreateIndex
CREATE INDEX "starboard_guildId_idx" ON "starboard"("guildId");

-- CreateIndex
CREATE INDEX "starred_message_starboardId_count_idx" ON "starred_message"("starboardId", "count");

-- CreateIndex
CREATE INDEX "starred_message_messageId_idx" ON "starred_message"("messageId");

-- AddForeignKey
ALTER TABLE "starred_message" ADD CONSTRAINT "starred_message_starboardId_fkey" FOREIGN KEY ("starboardId") REFERENCES "starboard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

