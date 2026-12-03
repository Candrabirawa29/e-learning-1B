"use server";

import { prisma } from "@/lib/prisma";
import { requireUser, assertCanMutate } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { DocumentType, Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  AutosaveStudyDocumentSchema,
  CreateStudyDocumentSchema,
  DOCUMENT_TYPE_MAP,
  FolderMutationSchema,
  UpdateDocumentMetadataSchema,
  computeDocumentMetrics,
  getStarterDocumentContent,
} from "@/lib/knowledge/knowledge-logic";
import {
  ListDocumentsQuery,
  getKnowledgeOverviewStats,
  getRecentlyAccessedDocuments,
  getUserFoldersAndTags,
  listUserStudyDocuments,
} from "@/lib/knowledge/knowledge-queries";

function revalidateKnowledgePaths(docId?: string) {
  revalidatePath("/home/kosakata");
  if (docId) {
    revalidatePath(`/home/kosakata/${docId}`);
  }
}

export async function fetchKnowledgeWorkspaceAction(query: ListDocumentsQuery) {
  const session = await requireUser();
  const userId = session.user!.id;

  const [stats, docsResult, foldersAndTags, recentDocs] = await Promise.all([
    getKnowledgeOverviewStats(userId),
    listUserStudyDocuments(userId, query),
    getUserFoldersAndTags(userId),
    getRecentlyAccessedDocuments(userId, 4),
  ]);

  return {
    stats,
    documents: docsResult,
    folders: foldersAndTags.folders,
    tags: foldersAndTags.tags,
    recentDocs,
  };
}

export async function createStudyDocumentAction(
  rawInput: z.infer<typeof CreateStudyDocumentSchema>
): Promise<{ success: boolean; documentId?: string; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = CreateStudyDocumentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Input tidak valid." };
  }

  const userId = session.user!.id;
  const data = parsed.data;

  if (data.courseId) {
    const allowedCourse = await prisma.course.findFirst({
      where: { id: data.courseId, ...visibleCoursesWhere(session) },
      select: { id: true },
    });
    if (!allowedCourse) {
      return { success: false, error: "Mata kuliah tidak ditemukan atau tidak dapat diakses." };
    }
  }

  if (data.folderId) {
    const ownedFolder = await prisma.documentFolder.findFirst({
      where: { id: data.folderId, ownerId: userId },
      select: { id: true },
    });
    if (!ownedFolder) {
      return { success: false, error: "Folder tidak ditemukan." };
    }
  }

  const starterContent = getStarterDocumentContent(data.type);
  const metrics = computeDocumentMetrics(starterContent);
  const defaultTitle = DOCUMENT_TYPE_MAP[data.type]?.defaultTitle || "Dokumen Baru";

  const created = await prisma.studyDocument.create({
    data: {
      ownerId: userId,
      title: data.title?.trim() || defaultTitle,
      type: data.type as DocumentType,
      courseId: data.courseId ?? null,
      folderId: data.folderId ?? null,
      content: starterContent as unknown as Prisma.InputJsonValue,
      plainText: metrics.plainText,
      excerpt: metrics.excerpt,
      wordCount: metrics.wordCount,
      visibility: "PRIVATE",
    },
    select: { id: true },
  });

  revalidateKnowledgePaths(created.id);
  return { success: true, documentId: created.id };
}

export async function autosaveStudyDocumentAction(
  rawInput: z.infer<typeof AutosaveStudyDocumentSchema>
): Promise<{
  success: boolean;
  version?: number;
  wordCount?: number;
  updatedAt?: string;
  conflict?: boolean;
  serverVersion?: number;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = AutosaveStudyDocumentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Konten tidak valid." };
  }

  const userId = session.user!.id;
  const { id, expectedVersion, title, content } = parsed.data;
  const metrics = computeDocumentMetrics(content);

  const updateRes = await prisma.studyDocument.updateMany({
    where: {
      id,
      ownerId: userId,
      version: expectedVersion,
    },
    data: {
      title,
      content: content as unknown as Prisma.InputJsonValue,
      plainText: metrics.plainText,
      excerpt: metrics.excerpt,
      wordCount: metrics.wordCount,
      version: { increment: 1 },
      lastAccessedAt: new Date(),
    },
  });

  if (updateRes.count === 0) {
    const existing = await prisma.studyDocument.findFirst({
      where: { id, ownerId: userId },
      select: { version: true },
    });

    if (!existing) {
      return { success: false, error: "Dokumen tidak ditemukan atau bukan milik Anda." };
    }

    return {
      success: false,
      conflict: true,
      serverVersion: existing.version,
      error: "Versi dokumen berubah di sesi lain. Muat ulang untuk menyinkronkan.",
    };
  }

  revalidateKnowledgePaths(id);
  return {
    success: true,
    version: expectedVersion + 1,
    wordCount: metrics.wordCount,
    updatedAt: new Date().toISOString(),
  };
}

export async function updateStudyDocumentMetadataAction(
  rawInput: z.infer<typeof UpdateDocumentMetadataSchema>
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = UpdateDocumentMetadataSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Metadata tidak valid." };
  }

  const userId = session.user!.id;
  const data = parsed.data;

  const existing = await prisma.studyDocument.findFirst({
    where: { id: data.id, ownerId: userId },
    select: { id: true },
  });
  if (!existing) {
    return { success: false, error: "Dokumen tidak ditemukan." };
  }

  if (data.courseId) {
    const allowedCourse = await prisma.course.findFirst({
      where: { id: data.courseId, ...visibleCoursesWhere(session) },
      select: { id: true },
    });
    if (!allowedCourse) {
      return { success: false, error: "Mata kuliah tidak ditemukan." };
    }
  }

  if (data.folderId) {
    const ownedFolder = await prisma.documentFolder.findFirst({
      where: { id: data.folderId, ownerId: userId },
      select: { id: true },
    });
    if (!ownedFolder) {
      return { success: false, error: "Folder tidak ditemukan." };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.studyDocument.update({
      where: { id: existing.id },
      data: {
        ...(data.type !== undefined ? { type: data.type as DocumentType } : {}),
        ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
        ...(data.folderId !== undefined ? { folderId: data.folderId } : {}),
        ...(data.excerpt !== undefined ? { excerpt: data.excerpt } : {}),
      },
    });

    if (data.tags !== undefined) {
      const normalizedNames = Array.from(
        new Set(data.tags.map((t) => t.trim()).filter(Boolean))
      );

      await tx.documentTagRelation.deleteMany({
        where: { documentId: existing.id },
      });

      for (const name of normalizedNames) {
        const tag = await tx.documentTag.upsert({
          where: { ownerId_name: { ownerId: userId, name } },
          create: { ownerId: userId, name },
          update: {},
          select: { id: true },
        });
        await tx.documentTagRelation.create({
          data: { documentId: existing.id, tagId: tag.id },
        });
      }
    }
  });

  revalidateKnowledgePaths(existing.id);
  return { success: true };
}

export async function toggleStudyDocumentFavoriteAction(
  docId: string
): Promise<{ success: boolean; isFavorite?: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const doc = await prisma.studyDocument.findFirst({
    where: { id: docId, ownerId: userId },
    select: { id: true, isFavorite: true },
  });
  if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };

  const updated = await prisma.studyDocument.update({
    where: { id: doc.id },
    data: { isFavorite: !doc.isFavorite },
    select: { isFavorite: true },
  });

  revalidateKnowledgePaths(doc.id);
  return { success: true, isFavorite: updated.isFavorite };
}

export async function archiveStudyDocumentAction(
  docId: string,
  archive: boolean
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const res = await prisma.studyDocument.updateMany({
    where: { id: docId, ownerId: session.user!.id },
    data: { archivedAt: archive ? new Date() : null },
  });

  if (res.count === 0) return { success: false, error: "Dokumen tidak ditemukan." };
  revalidateKnowledgePaths(docId);
  return { success: true };
}

export async function deleteStudyDocumentAction(
  docId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const res = await prisma.studyDocument.deleteMany({
    where: { id: docId, ownerId: session.user!.id },
  });

  if (res.count === 0) return { success: false, error: "Dokumen tidak ditemukan." };
  revalidateKnowledgePaths();
  return { success: true };
}

export async function saveDocumentFolderAction(
  rawInput: z.infer<typeof FolderMutationSchema>
): Promise<{ success: boolean; folder?: { id: string; name: string; color: string | null }; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = FolderMutationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Nama folder tidak valid." };
  }

  const userId = session.user!.id;
  const { id, name, color } = parsed.data;

  try {
    if (id) {
      const existing = await prisma.documentFolder.findFirst({
        where: { id, ownerId: userId },
        select: { id: true },
      });
      if (!existing) return { success: false, error: "Folder tidak ditemukan." };
      const updated = await prisma.documentFolder.update({
        where: { id: existing.id },
        data: { name, color: color ?? null },
        select: { id: true, name: true, color: true },
      });
      revalidateKnowledgePaths();
      return { success: true, folder: updated };
    }

    const created = await prisma.documentFolder.create({
      data: { ownerId: userId, name, color: color ?? null },
      select: { id: true, name: true, color: true },
    });
    revalidateKnowledgePaths();
    return { success: true, folder: created };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "P2002") {
      return { success: false, error: "Folder dengan nama tersebut sudah ada." };
    }
    throw err;
  }
}

export async function deleteDocumentFolderAction(
  folderId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  // Penghapusan folder otomatis menyetel folderId = null pada StudyDocument (ON DELETE SET NULL)
  const res = await prisma.documentFolder.deleteMany({
    where: { id: folderId, ownerId: session.user!.id },
  });

  if (res.count === 0) return { success: false, error: "Folder tidak ditemukan." };
  revalidateKnowledgePaths();
  return { success: true };
}

export async function linkTermToDocumentAction(params: {
  documentId: string;
  termId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const [doc, term] = await Promise.all([
    prisma.studyDocument.findFirst({
      where: { id: params.documentId, ownerId: userId },
      select: { id: true },
    }),
    prisma.glossaryTerm.findFirst({
      where: { id: params.termId, userId },
      select: { id: true },
    }),
  ]);

  if (!doc || !term) {
    return { success: false, error: "Dokumen atau istilah tidak ditemukan." };
  }

  await prisma.documentTermLink.upsert({
    where: { documentId_termId: { documentId: doc.id, termId: term.id } },
    create: { documentId: doc.id, termId: term.id },
    update: {},
  });

  revalidateKnowledgePaths(doc.id);
  return { success: true };
}

export async function unlinkTermFromDocumentAction(params: {
  documentId: string;
  termId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const doc = await prisma.studyDocument.findFirst({
    where: { id: params.documentId, ownerId: session.user!.id },
    select: { id: true },
  });
  if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };

  await prisma.documentTermLink.deleteMany({
    where: { documentId: doc.id, termId: params.termId },
  });

  revalidateKnowledgePaths(doc.id);
  return { success: true };
}

export async function linkRelatedDocumentAction(params: {
  sourceDocId: string;
  targetDocId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  if (params.sourceDocId === params.targetDocId) {
    return { success: false, error: "Tidak dapat menautkan dokumen ke dirinya sendiri." };
  }

  const userId = session.user!.id;
  const ownedDocs = await prisma.studyDocument.findMany({
    where: {
      ownerId: userId,
      id: { in: [params.sourceDocId, params.targetDocId] },
    },
    select: { id: true },
  });

  if (ownedDocs.length !== 2) {
    return { success: false, error: "Dokumen sumber atau target tidak ditemukan." };
  }

  await prisma.documentLink.upsert({
    where: {
      sourceDocId_targetDocId: {
        sourceDocId: params.sourceDocId,
        targetDocId: params.targetDocId,
      },
    },
    create: {
      sourceDocId: params.sourceDocId,
      targetDocId: params.targetDocId,
    },
    update: {},
  });

  revalidateKnowledgePaths(params.sourceDocId);
  return { success: true };
}

export async function unlinkRelatedDocumentAction(params: {
  sourceDocId: string;
  targetDocId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const doc = await prisma.studyDocument.findFirst({
    where: { id: params.sourceDocId, ownerId: userId },
    select: { id: true },
  });
  if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };

  await prisma.documentLink.deleteMany({
    where: {
      OR: [
        { sourceDocId: params.sourceDocId, targetDocId: params.targetDocId },
        { sourceDocId: params.targetDocId, targetDocId: params.sourceDocId },
      ],
    },
  });

  revalidateKnowledgePaths(params.sourceDocId);
  return { success: true };
}
