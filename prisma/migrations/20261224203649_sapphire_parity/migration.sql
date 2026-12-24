-- AlterTable
ALTER TABLE "auto_ban" ADD COLUMN     "createdOn" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "dm" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "makeCase" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "maxAgeDays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "namePatterns" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "roleId" TEXT,
ADD COLUMN     "tags" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "unverifiedBots" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "command_rule" ADD COLUMN     "cooldown" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "deleteInput" INTEGER,
ADD COLUMN     "deleteOutput" INTEGER,
ADD COLUMN     "ephemeral" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "mod_case" ADD COLUMN     "history" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "notes" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "proof" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "mod_config" ADD COLUMN     "locked" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "mod_report" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reporterName" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "messageUrl" TEXT,
    "channelId" TEXT,
    "messageId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "handledBy" TEXT,
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mod_report_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mod_report_guildId_status_idx" ON "mod_report"("guildId", "status");

-- CreateIndex
CREATE INDEX "mod_report_guildId_reporterId_idx" ON "mod_report"("guildId", "reporterId");
