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

-- Feed subscriptions become the "feed_channel" server setting. A server has one feed channel now, so
-- the newest subscription wins.
INSERT INTO "server_setting" ("guildId", "key", "value", "updatedAt")
SELECT DISTINCT ON ("guildId") "guildId", 'feed_channel', to_jsonb("channelId"), "createdAt"
FROM "feed_subscription"
WHERE "guildId" IS NOT NULL
ORDER BY "guildId", "createdAt" DESC;

-- DropTable
DROP TABLE "feed_subscription";

-- The release notes that used to live in changelog.md
INSERT INTO "changelog_entry" ("version", "body") VALUES ('2', '# Update V2
Note: *Wow one year of development!*

## ADDED
- 30+ New Commands
- / commands
- User Install Commands
- Advanced/Better Purge
- Database Reset
- TOS
- Subscribing to Tutla Feed
- Config (`data/config.json`)
- Updated `requirements.txt`

## Removed
- Several commands due to incompatibility or uselessness (such as `.react` and more)

## Backend Changes
- Usage of `discord.py` Cogs instead of my custom `Module` code in `modules/Module.py`
- Usage of the new `user_install` commands
- Group Cogs have been put in the `AdvancedCogs` directory and normal user install commands in the `Cogs` category

## BUG FIXES
- Most bugs (we haven''t made a list unlike last time)
- **Many new bugs expected due to brand new backend**

## MODDING
- ClickCrystalsMod Updated
- Removed EMod
- Nothing else???!

## What remains the same?
- The 100 other commands
- Most Mods
- Modding
- *The outputs are all the same, all that''s changed is how you use it and where you use it.*

**Many changed not listed here**
**Docs to be updated**');
