-- CreateTable
CREATE TABLE "mod_case" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "moderatorId" TEXT,
    "moderatorName" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "evidence" JSONB NOT NULL DEFAULT '{}',
    "duration" INTEGER,
    "expiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'active',
    "auto" TEXT,
    "pardonedBy" TEXT,
    "pardonReason" TEXT,
    "pardonedAt" TIMESTAMP(3),
    "logChannelId" TEXT,
    "logMessageId" TEXT,
    "appealStatus" TEXT,
    "appeal" TEXT,
    "appealedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mod_case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mod_config" (
    "guildId" TEXT NOT NULL,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "nextCase" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "mod_config_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "command_rule" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "allowRoles" JSONB NOT NULL DEFAULT '[]',
    "denyRoles" JSONB NOT NULL DEFAULT '[]',
    "allowChannels" JSONB NOT NULL DEFAULT '[]',
    "denyChannels" JSONB NOT NULL DEFAULT '[]',
    "versions" TEXT NOT NULL DEFAULT 'both',

    CONSTRAINT "command_rule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mod_case_guildId_userId_idx" ON "mod_case"("guildId", "userId");

-- CreateIndex
CREATE INDEX "mod_case_guildId_moderatorId_idx" ON "mod_case"("guildId", "moderatorId");

-- CreateIndex
CREATE INDEX "mod_case_status_expiresAt_idx" ON "mod_case"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "mod_case_guildId_number_key" ON "mod_case"("guildId", "number");

-- CreateIndex
CREATE INDEX "command_rule_guildId_idx" ON "command_rule"("guildId");
