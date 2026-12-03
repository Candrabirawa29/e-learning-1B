-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('NOTE', 'SUMMARY', 'CHEAT_SHEET', 'LECTURE_NOTE', 'STUDY_GUIDE', 'IDEA', 'RESOURCE');

-- CreateEnum
CREATE TYPE "DocumentVisibility" AS ENUM ('PRIVATE', 'WORKSPACE');

-- CreateTable
CREATE TABLE "document_folders" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_tags" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_documents" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "courseId" TEXT,
    "folderId" TEXT,
    "title" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL DEFAULT 'NOTE',
    "content" JSONB NOT NULL,
    "plainText" TEXT NOT NULL DEFAULT '',
    "excerpt" TEXT,
    "visibility" "DocumentVisibility" NOT NULL DEFAULT 'PRIVATE',
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastAccessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_tag_relations" (
    "documentId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "document_tag_relations_pkey" PRIMARY KEY ("documentId","tagId")
);

-- CreateTable
CREATE TABLE "document_term_links" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_term_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_links" (
    "id" TEXT NOT NULL,
    "sourceDocId" TEXT NOT NULL,
    "targetDocId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "document_folders_ownerId_idx" ON "document_folders"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "document_folders_ownerId_name_key" ON "document_folders"("ownerId", "name");

-- CreateIndex
CREATE INDEX "document_tags_ownerId_idx" ON "document_tags"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "document_tags_ownerId_name_key" ON "document_tags"("ownerId", "name");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_archivedAt_updatedAt_idx" ON "study_documents"("ownerId", "archivedAt", "updatedAt");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_type_idx" ON "study_documents"("ownerId", "type");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_folderId_idx" ON "study_documents"("ownerId", "folderId");

-- CreateIndex
CREATE INDEX "study_documents_ownerId_isFavorite_idx" ON "study_documents"("ownerId", "isFavorite");

-- CreateIndex
CREATE INDEX "study_documents_courseId_idx" ON "study_documents"("courseId");

-- CreateIndex
CREATE INDEX "document_tag_relations_tagId_idx" ON "document_tag_relations"("tagId");

-- CreateIndex
CREATE INDEX "document_term_links_termId_idx" ON "document_term_links"("termId");

-- CreateIndex
CREATE UNIQUE INDEX "document_term_links_documentId_termId_key" ON "document_term_links"("documentId", "termId");

-- CreateIndex
CREATE INDEX "document_links_targetDocId_idx" ON "document_links"("targetDocId");

-- CreateIndex
CREATE UNIQUE INDEX "document_links_sourceDocId_targetDocId_key" ON "document_links"("sourceDocId", "targetDocId");

-- AddForeignKey
ALTER TABLE "document_folders" ADD CONSTRAINT "document_folders_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_tags" ADD CONSTRAINT "document_tags_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_documents" ADD CONSTRAINT "study_documents_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "document_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_tag_relations" ADD CONSTRAINT "document_tag_relations_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_tag_relations" ADD CONSTRAINT "document_tag_relations_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "document_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_term_links" ADD CONSTRAINT "document_term_links_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_term_links" ADD CONSTRAINT "document_term_links_termId_fkey" FOREIGN KEY ("termId") REFERENCES "glossary_terms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_links" ADD CONSTRAINT "document_links_sourceDocId_fkey" FOREIGN KEY ("sourceDocId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_links" ADD CONSTRAINT "document_links_targetDocId_fkey" FOREIGN KEY ("targetDocId") REFERENCES "study_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
