-- CreateTable
CREATE TABLE "riddance_guess" (
    "guildId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "suspectId" TEXT NOT NULL,
    "suspectName" TEXT NOT NULL,
    "correct" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "riddance_guess_pkey" PRIMARY KEY ("guildId","date","userId")
);

-- CreateIndex
CREATE INDEX "riddance_guess_date_correct_idx" ON "riddance_guess"("date", "correct");

-- CreateIndex
CREATE INDEX "riddance_guess_guildId_correct_idx" ON "riddance_guess"("guildId", "correct");
