-- AlterTable
ALTER TABLE "staff_config" ADD COLUMN     "settings" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "state" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "staff_role" ADD COLUMN     "approval" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "branch" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "keepAt" INTEGER,
ADD COLUMN     "ladder" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "parentIds" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "promoteAt" INTEGER,
ADD COLUMN     "quota" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "rank" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "staff_stat" (
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "metric" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "staff_stat_pkey" PRIMARY KEY ("guildId","userId","day","metric")
);

-- CreateTable
CREATE TABLE "staff_member" (
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "since" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loaUntil" TIMESTAMP(3),
    "loaReason" TEXT,
    "loaPending" BOOLEAN NOT NULL DEFAULT false,
    "probationUntil" TIMESTAMP(3),
    "onboardedAt" TIMESTAMP(3),
    "lastActiveAt" TIMESTAMP(3),
    "remindedFor" TEXT,
    "adminNotes" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "staff_member_pkey" PRIMARY KEY ("guildId","userId")
);

-- CreateTable
CREATE TABLE "staff_event" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT,
    "actorId" TEXT,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_suggestion" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fromRoleId" TEXT,
    "toRoleIds" JSONB NOT NULL DEFAULT '[]',
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "channelId" TEXT,
    "messageId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_suggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_task" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "roleId" TEXT,
    "dueAt" TIMESTAMP(3),
    "doneBy" JSONB NOT NULL DEFAULT '[]',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_review" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_shift" (
    "id" SERIAL NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "start" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end" TIMESTAMP(3),

    CONSTRAINT "staff_shift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "staff_stat_guildId_day_idx" ON "staff_stat"("guildId", "day");

-- CreateIndex
CREATE INDEX "staff_event_guildId_createdAt_idx" ON "staff_event"("guildId", "createdAt");

-- CreateIndex
CREATE INDEX "staff_event_guildId_userId_idx" ON "staff_event"("guildId", "userId");

-- CreateIndex
CREATE INDEX "staff_suggestion_guildId_status_idx" ON "staff_suggestion"("guildId", "status");

-- CreateIndex
CREATE INDEX "staff_suggestion_guildId_userId_idx" ON "staff_suggestion"("guildId", "userId");

-- CreateIndex
CREATE INDEX "staff_task_guildId_idx" ON "staff_task"("guildId");

-- CreateIndex
CREATE INDEX "staff_review_guildId_userId_idx" ON "staff_review"("guildId", "userId");

-- CreateIndex
CREATE INDEX "staff_shift_guildId_end_idx" ON "staff_shift"("guildId", "end");

-- CreateIndex
CREATE INDEX "staff_shift_guildId_userId_idx" ON "staff_shift"("guildId", "userId");
