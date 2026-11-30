-- CreateTable
CREATE TABLE "breathing_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "patternKey" TEXT NOT NULL,
    "inhaleSec" INTEGER NOT NULL,
    "holdInSec" INTEGER NOT NULL,
    "exhaleSec" INTEGER NOT NULL,
    "holdOutSec" INTEGER NOT NULL,
    "cycles" INTEGER NOT NULL,
    "durationSec" INTEGER NOT NULL,
    "moodBefore" TEXT,
    "moodAfter" TEXT,
    "source" TEXT NOT NULL DEFAULT 'STANDALONE',
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "breathing_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "breathing_sessions_userId_completedAt_idx" ON "breathing_sessions"("userId", "completedAt");

-- AddForeignKey
ALTER TABLE "breathing_sessions" ADD CONSTRAINT "breathing_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
