-- AlterTable
ALTER TABLE "study_preferences" ADD COLUMN "aiMemoryEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "aiMemory" JSONB;
