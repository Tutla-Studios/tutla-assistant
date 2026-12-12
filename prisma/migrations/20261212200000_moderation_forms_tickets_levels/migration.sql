-- Staff now comes from the permission level of the Tutla account.
ALTER TABLE "discord_user" DROP COLUMN "adminLevel";

-- CreateTable
CREATE TABLE "auto_delete_rule" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "channelIds" JSONB NOT NULL DEFAULT '[]',
    "swears" BOOLEAN NOT NULL DEFAULT false,
    "nonAscii" BOOLEAN NOT NULL DEFAULT false,
    "words" JSONB NOT NULL DEFAULT '[]',
    "regex" TEXT,
    "delay" INTEGER NOT NULL DEFAULT 0,
    "warning" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auto_delete_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_delete" (
    "messageId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pending_delete_pkey" PRIMARY KEY ("messageId")
);

-- CreateTable
CREATE TABLE "auto_ban" (
    "guildId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "action" TEXT NOT NULL DEFAULT 'ban',
    "minAgeDays" INTEGER NOT NULL DEFAULT 0,
    "noAvatar" BOOLEAN NOT NULL DEFAULT false,
    "randomName" BOOLEAN NOT NULL DEFAULT false,
    "words" JSONB NOT NULL DEFAULT '[]',
    "regex" TEXT,
    "needed" INTEGER NOT NULL DEFAULT 2,
    "channelId" TEXT,

    CONSTRAINT "auto_ban_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "auto_message" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "channelId" TEXT NOT NULL,
    "message" JSONB NOT NULL,
    "minutes" INTEGER NOT NULL,
    "replace" BOOLEAN NOT NULL DEFAULT false,
    "skipQuiet" BOOLEAN NOT NULL DEFAULT false,
    "nextAt" TIMESTAMP(3) NOT NULL,
    "lastMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auto_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auto_role" (
    "guildId" TEXT NOT NULL,
    "roleIds" JSONB NOT NULL DEFAULT '[]',
    "botRoleIds" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "auto_role_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "reaction_role" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "message" JSONB NOT NULL,
    "style" TEXT NOT NULL DEFAULT 'buttons',
    "mode" TEXT NOT NULL DEFAULT 'toggle',
    "options" JSONB NOT NULL,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reaction_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "style" TEXT NOT NULL DEFAULT 'modal',
    "questions" JSONB NOT NULL,
    "submissionChannelId" TEXT NOT NULL,
    "application" BOOLEAN NOT NULL DEFAULT false,
    "roleIds" JSONB NOT NULL DEFAULT '[]',
    "reviewerRoleIds" JSONB NOT NULL DEFAULT '[]',
    "pingReviewers" BOOLEAN NOT NULL DEFAULT false,
    "requiredRoleIds" JSONB NOT NULL DEFAULT '[]',
    "cooldownDays" INTEGER NOT NULL DEFAULT 0,
    "acceptMessage" JSONB NOT NULL,
    "rejectMessage" JSONB NOT NULL,
    "channelId" TEXT,
    "message" JSONB NOT NULL,
    "button" TEXT NOT NULL,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_submission" (
    "id" SERIAL NOT NULL,
    "formId" INTEGER NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "answers" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "reviewerName" TEXT,
    "channelId" TEXT,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),

    CONSTRAINT "form_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_session" (
    "userId" TEXT NOT NULL,
    "formId" INTEGER NOT NULL,
    "course" BOOLEAN NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "answers" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "form_session_pkey" PRIMARY KEY ("userId","formId")
);

-- CreateTable
CREATE TABLE "ticket_panel" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "channelId" TEXT NOT NULL,
    "message" JSONB NOT NULL,
    "style" TEXT NOT NULL DEFAULT 'dropdown',
    "options" JSONB NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'thread',
    "categoryId" TEXT,
    "staffRoleIds" JSONB NOT NULL DEFAULT '[]',
    "pingStaff" BOOLEAN NOT NULL DEFAULT true,
    "askReason" BOOLEAN NOT NULL DEFAULT false,
    "openMessage" JSONB NOT NULL,
    "limit" INTEGER NOT NULL DEFAULT 1,
    "transcriptChannelId" TEXT,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_panel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "giveaway" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT,
    "prize" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "winners" INTEGER NOT NULL DEFAULT 1,
    "hostId" TEXT,
    "hostName" TEXT NOT NULL,
    "requiredRoleIds" JSONB NOT NULL DEFAULT '[]',
    "endsAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "winnerIds" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "giveaway_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "giveaway_entry" (
    "giveawayId" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "giveaway_entry_pkey" PRIMARY KEY ("giveawayId","userId")
);

-- CreateTable
CREATE TABLE "level_config" (
    "guildId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "minXp" INTEGER NOT NULL DEFAULT 15,
    "maxXp" INTEGER NOT NULL DEFAULT 25,
    "cooldown" INTEGER NOT NULL DEFAULT 60,
    "voiceXp" INTEGER NOT NULL DEFAULT 0,
    "announce" TEXT NOT NULL DEFAULT 'same',
    "channelId" TEXT,
    "message" JSONB NOT NULL,
    "rewards" JSONB NOT NULL DEFAULT '[]',
    "stack" BOOLEAN NOT NULL DEFAULT true,
    "ignoredChannels" JSONB NOT NULL DEFAULT '[]',
    "ignoredRoles" JSONB NOT NULL DEFAULT '[]',
    "boosts" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "level_config_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "member_level" (
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "messages" INTEGER NOT NULL DEFAULT 0,
    "voiceMinutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "member_level_pkey" PRIMARY KEY ("guildId","userId")
);

-- CreateIndex
CREATE INDEX "auto_delete_rule_guildId_idx" ON "auto_delete_rule"("guildId");

-- CreateIndex
CREATE INDEX "pending_delete_dueAt_idx" ON "pending_delete"("dueAt");

-- CreateIndex
CREATE INDEX "auto_message_guildId_idx" ON "auto_message"("guildId");

-- CreateIndex
CREATE INDEX "auto_message_enabled_nextAt_idx" ON "auto_message"("enabled", "nextAt");

-- CreateIndex
CREATE INDEX "reaction_role_guildId_idx" ON "reaction_role"("guildId");

-- CreateIndex
CREATE INDEX "form_guildId_idx" ON "form"("guildId");

-- CreateIndex
CREATE INDEX "form_submission_guildId_createdAt_idx" ON "form_submission"("guildId", "createdAt");

-- CreateIndex
CREATE INDEX "form_submission_formId_userId_idx" ON "form_submission"("formId", "userId");

-- CreateIndex
CREATE INDEX "form_submission_handledAt_idx" ON "form_submission"("handledAt");

-- CreateIndex
CREATE INDEX "ticket_panel_guildId_idx" ON "ticket_panel"("guildId");

-- CreateIndex
CREATE INDEX "giveaway_guildId_idx" ON "giveaway"("guildId");

-- CreateIndex
CREATE INDEX "giveaway_endedAt_endsAt_idx" ON "giveaway"("endedAt", "endsAt");

-- CreateIndex
CREATE INDEX "member_level_guildId_xp_idx" ON "member_level"("guildId", "xp");

-- AddForeignKey
ALTER TABLE "form_submission" ADD CONSTRAINT "form_submission_formId_fkey" FOREIGN KEY ("formId") REFERENCES "form"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_session" ADD CONSTRAINT "form_session_formId_fkey" FOREIGN KEY ("formId") REFERENCES "form"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "giveaway_entry" ADD CONSTRAINT "giveaway_entry_giveawayId_fkey" FOREIGN KEY ("giveawayId") REFERENCES "giveaway"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Roles for new members were part of the welcome message. They only worked while that was on.
INSERT INTO "auto_role" ("guildId", "roleIds")
SELECT "guildId", "roleIds" FROM "server_greeting" WHERE "kind" = 'welcome' AND "enabled" AND jsonb_array_length("roleIds") > 0;
ALTER TABLE "server_greeting" DROP COLUMN "roleIds";
