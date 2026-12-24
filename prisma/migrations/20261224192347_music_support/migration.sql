-- CreateTable
CREATE TABLE "music_config" (
    "guildId" TEXT NOT NULL,
    "djRoleIds" JSONB NOT NULL DEFAULT '[]',
    "djMode" TEXT NOT NULL DEFAULT 'controls',
    "ownSkip" BOOLEAN NOT NULL DEFAULT true,
    "maxPerUser" INTEGER NOT NULL DEFAULT 0,
    "maxMinutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "music_config_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "music_block" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "byId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "music_block_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_topic" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" JSONB NOT NULL DEFAULT '[]',
    "description" TEXT NOT NULL DEFAULT '',
    "message" JSONB NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "roleIds" JSONB NOT NULL DEFAULT '[]',
    "everyone" BOOLEAN NOT NULL DEFAULT false,
    "deleteCommand" BOOLEAN NOT NULL DEFAULT true,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_topic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "music_block_guildId_kind_value_key" ON "music_block"("guildId", "kind", "value");

-- CreateIndex
CREATE UNIQUE INDEX "support_topic_guildId_name_key" ON "support_topic"("guildId", "name");
