-- CreateTable
CREATE TABLE "server_premium" (
    "guildId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "server_premium_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "staff_role" (
    "guildId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_role_pkey" PRIMARY KEY ("guildId","roleId")
);

-- CreateTable
CREATE TABLE "staff_config" (
    "guildId" TEXT NOT NULL,
    "teamPermissions" JSONB,
    "ownerOnly" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "staff_config_pkey" PRIMARY KEY ("guildId")
);

-- CreateIndex
CREATE INDEX "server_premium_accountId_idx" ON "server_premium"("accountId");

-- AddForeignKey
ALTER TABLE "server_premium" ADD CONSTRAINT "server_premium_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "tutla_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
