-- Non-destructive migration for Ruang Pengetahuan Sharing, Forking & Moderation
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'KNOWLEDGE_PUBLIC_MODERATED';
ALTER TYPE "DocumentVisibility" ADD VALUE IF NOT EXISTS 'PUBLIC';

CREATE TYPE "DocumentPublishStatus" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "study_documents"
  ADD COLUMN IF NOT EXISTS "forkedFromId" TEXT,
  ADD COLUMN IF NOT EXISTS "publishStatus" "DocumentPublishStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "shareSlug" TEXT,
  ADD COLUMN IF NOT EXISTS "allowFork" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "viewCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "copyCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reviewedById" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reviewNote" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "study_documents_shareSlug_key" ON "study_documents"("shareSlug");
CREATE INDEX IF NOT EXISTS "study_documents_visibility_publishStatus_archivedAt_idx" ON "study_documents"("visibility", "publishStatus", "archivedAt");

ALTER TABLE "study_documents"
  ADD CONSTRAINT "study_documents_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "study_documents"
  ADD CONSTRAINT "study_documents_forkedFromId_fkey"
  FOREIGN KEY ("forkedFromId") REFERENCES "study_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
