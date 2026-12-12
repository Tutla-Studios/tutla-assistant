-- DropTable
DROP TABLE "feed_subscription";

-- CreateTable
CREATE TABLE "tutla_account" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "premiumTier" INTEGER NOT NULL DEFAULT 0,
    "permissionLevel" INTEGER NOT NULL DEFAULT 0,
    "discordId" TEXT,
    "discordUsername" TEXT,
    "discordAvatarUrl" TEXT,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tutla_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "server_setting" (
    "guildId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "server_setting_pkey" PRIMARY KEY ("guildId","key")
);

-- CreateTable
CREATE TABLE "server_team_member" (
    "guildId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "server_team_member_pkey" PRIMARY KEY ("guildId","accountId")
);

-- CreateTable
CREATE TABLE "changelog_entry" (
    "id" SERIAL NOT NULL,
    "version" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "changelog_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tutla_account_discordId_key" ON "tutla_account"("discordId");

-- CreateIndex
CREATE INDEX "server_setting_key_idx" ON "server_setting"("key");

-- CreateIndex
CREATE INDEX "server_team_member_accountId_idx" ON "server_team_member"("accountId");

-- AddForeignKey
ALTER TABLE "server_team_member" ADD CONSTRAINT "server_team_member_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "tutla_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

