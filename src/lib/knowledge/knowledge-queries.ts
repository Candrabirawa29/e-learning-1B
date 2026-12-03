import { prisma } from "@/lib/prisma";
import { DocumentType, Prisma } from "@prisma/client";
import { StudyDocumentType } from "./knowledge-logic";

export interface DocumentFolderDto {
  id: string;
  name: string;
  color: string | null;
  documentCount: number;
}

export interface DocumentTagDto {
  id: string;
  name: string;
}

export interface StudyDocumentCardDto {
  id: string;
  title: string;
  type: StudyDocumentType;
  excerpt: string | null;
  wordCount: number;
  isFavorite: boolean;
  version: number;
  courseId: string | null;
  course: { id: string; name: string; code: string | null } | null;
  folderId: string | null;
  folder: { id: string; name: string; color: string | null } | null;
  tags: string[];
  linkedTermsCount: number;
  linkedDocsCount: number;
  lastAccessedAt: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudyDocumentDetailDto extends StudyDocumentCardDto {
  content: unknown;
  plainText: string;
  linkedTerms: { id: string; term: string; shortDefinition: string | null }[];
  linkedDocuments: { id: string; title: string; type: StudyDocumentType }[];
}

export interface KnowledgeOverviewStatsDto {
  totalDocuments: number;
  totalNotes: number;
  totalSummaries: number;
  totalGlossaryTerms: number;
  linkedCoursesCount: number;
}

export interface ListDocumentsQuery {
  search?: string;
  type?: StudyDocumentType | "ALL";
  courseId?: string;
  folderId?: string;
  tag?: string;
  favoriteOnly?: boolean;
  archived?: boolean;
  sortBy?: "updated_desc" | "created_desc" | "title_asc" | "title_desc";
  page?: number;
  limit?: number;
}

function serializeCard(doc: {
  id: string;
  title: string;
  type: DocumentType;
  excerpt: string | null;
  wordCount: number;
  isFavorite: boolean;
  version: number;
  courseId: string | null;
  course: { id: string; name: string; code: string | null } | null;
  folderId: string | null;
  folder: { id: string; name: string; color: string | null } | null;
  tagLinks: { tag: { name: string } }[];
  _count: { termLinks: number; outgoingLinks: number; incomingLinks: number };
  lastAccessedAt: Date;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): StudyDocumentCardDto {
  return {
    id: doc.id,
    title: doc.title,
    type: doc.type as StudyDocumentType,
    excerpt: doc.excerpt,
    wordCount: doc.wordCount,
    isFavorite: doc.isFavorite,
    version: doc.version,
    courseId: doc.courseId,
    course: doc.course,
    folderId: doc.folderId,
    folder: doc.folder,
    tags: doc.tagLinks.map((tl) => tl.tag.name).sort((a, b) => a.localeCompare(b)),
    linkedTermsCount: doc._count.termLinks,
    linkedDocsCount: doc._count.outgoingLinks + doc._count.incomingLinks,
    lastAccessedAt: doc.lastAccessedAt.toISOString(),
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function getKnowledgeOverviewStats(
  userId: string
): Promise<KnowledgeOverviewStatsDto> {
  const [totalDocuments, totalNotes, totalSummaries, totalGlossaryTerms, docCourses, termCourses] =
    await Promise.all([
      prisma.studyDocument.count({ where: { ownerId: userId, archivedAt: null } }),
      prisma.studyDocument.count({
        where: { ownerId: userId, archivedAt: null, type: DocumentType.NOTE },
      }),
      prisma.studyDocument.count({
        where: { ownerId: userId, archivedAt: null, type: DocumentType.SUMMARY },
      }),
      prisma.glossaryTerm.count({ where: { userId, archivedAt: null } }),
      prisma.studyDocument.findMany({
        where: { ownerId: userId, archivedAt: null, courseId: { not: null } },
        distinct: ["courseId"],
        select: { courseId: true },
      }),
      prisma.glossaryTerm.findMany({
        where: { userId, archivedAt: null, courseId: { not: null } },
        distinct: ["courseId"],
        select: { courseId: true },
      }),
    ]);

  const courseIds = new Set<string>();
  for (const r of docCourses) if (r.courseId) courseIds.add(r.courseId);
  for (const r of termCourses) if (r.courseId) courseIds.add(r.courseId);

  return {
    totalDocuments,
    totalNotes,
    totalSummaries,
    totalGlossaryTerms,
    linkedCoursesCount: courseIds.size,
  };
}

export async function getUserFoldersAndTags(userId: string): Promise<{
  folders: DocumentFolderDto[];
  tags: DocumentTagDto[];
}> {
  const [foldersRaw, tagsRaw] = await Promise.all([
    prisma.documentFolder.findMany({
      where: { ownerId: userId },
      include: {
        _count: { select: { documents: { where: { archivedAt: null } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.documentTag.findMany({
      where: { ownerId: userId },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    folders: foldersRaw.map((f) => ({
      id: f.id,
      name: f.name,
      color: f.color,
      documentCount: f._count.documents,
    })),
    tags: tagsRaw.map((t) => ({ id: t.id, name: t.name })),
  };
}

export async function getRecentlyAccessedDocuments(
  userId: string,
  limit = 4
): Promise<StudyDocumentCardDto[]> {
  const docs = await prisma.studyDocument.findMany({
    where: { ownerId: userId, archivedAt: null },
    orderBy: [{ lastAccessedAt: "desc" }, { updatedAt: "desc" }],
    take: limit,
    include: {
      course: { select: { id: true, name: true, code: true } },
      folder: { select: { id: true, name: true, color: true } },
      tagLinks: { include: { tag: { select: { name: true } } } },
      _count: { select: { termLinks: true, outgoingLinks: true, incomingLinks: true } },
    },
  });

  return docs.map(serializeCard);
}

export async function listUserStudyDocuments(
  userId: string,
  query: ListDocumentsQuery
): Promise<{
  items: StudyDocumentCardDto[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const page = Math.max(1, query.page || 1);
  const limit = Math.min(36, Math.max(6, query.limit || 12));

  const where: Prisma.StudyDocumentWhereInput = {
    ownerId: userId,
    archivedAt: query.archived ? { not: null } : null,
  };

  if (query.type && query.type !== "ALL") {
    where.type = query.type as DocumentType;
  }
  if (query.courseId && query.courseId !== "all") {
    where.courseId = query.courseId;
  }
  if (query.folderId === "__none__") {
    where.folderId = null;
  } else if (query.folderId && query.folderId !== "all") {
    where.folderId = query.folderId;
  }
  if (query.favoriteOnly) {
    where.isFavorite = true;
  }
  if (query.tag && query.tag !== "all") {
    where.tagLinks = {
      some: {
        tag: {
          ownerId: userId,
          name: query.tag,
        },
      },
    };
  }

  if (query.search && query.search.trim().length > 0) {
    const s = query.search.trim();
    where.OR = [
      { title: { contains: s, mode: "insensitive" } },
      { plainText: { contains: s, mode: "insensitive" } },
      { excerpt: { contains: s, mode: "insensitive" } },
      {
        tagLinks: {
          some: {
            tag: { name: { contains: s, mode: "insensitive" } },
          },
        },
      },
    ];
  }

  let orderBy: Prisma.StudyDocumentOrderByWithRelationInput[];
  switch (query.sortBy) {
    case "created_desc":
      orderBy = [{ createdAt: "desc" }];
      break;
    case "title_asc":
      orderBy = [{ title: "asc" }];
      break;
    case "title_desc":
      orderBy = [{ title: "desc" }];
      break;
    case "updated_desc":
    default:
      orderBy = [{ updatedAt: "desc" }];
      break;
  }

  const [total, rows] = await Promise.all([
    prisma.studyDocument.count({ where }),
    prisma.studyDocument.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        course: { select: { id: true, name: true, code: true } },
        folder: { select: { id: true, name: true, color: true } },
        tagLinks: { include: { tag: { select: { name: true } } } },
        _count: { select: { termLinks: true, outgoingLinks: true, incomingLinks: true } },
      },
    }),
  ]);

  return {
    items: rows.map(serializeCard),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getOwnedStudyDocumentDetail(
  userId: string,
  docId: string,
  options?: { touchAccess?: boolean }
): Promise<StudyDocumentDetailDto | null> {
  const doc = await prisma.studyDocument.findFirst({
    where: { id: docId, ownerId: userId },
    include: {
      course: { select: { id: true, name: true, code: true } },
      folder: { select: { id: true, name: true, color: true } },
      tagLinks: { include: { tag: { select: { name: true } } } },
      termLinks: {
        include: {
          term: { select: { id: true, term: true, shortDefinition: true, archivedAt: true } },
        },
      },
      outgoingLinks: {
        include: {
          targetDoc: { select: { id: true, title: true, type: true, archivedAt: true } },
        },
      },
      incomingLinks: {
        include: {
          sourceDoc: { select: { id: true, title: true, type: true, archivedAt: true } },
        },
      },
      _count: { select: { termLinks: true, outgoingLinks: true, incomingLinks: true } },
    },
  });

  if (!doc) return null;

  if (options?.touchAccess) {
    await prisma.studyDocument
      .update({
        where: { id: doc.id },
        data: { lastAccessedAt: new Date() },
      })
      .catch(() => {});
  }

  const linkedDocMap = new Map<string, { id: string; title: string; type: StudyDocumentType }>();
  for (const out of doc.outgoingLinks) {
    if (!out.targetDoc.archivedAt) {
      linkedDocMap.set(out.targetDoc.id, {
        id: out.targetDoc.id,
        title: out.targetDoc.title,
        type: out.targetDoc.type as StudyDocumentType,
      });
    }
  }
  for (const inc of doc.incomingLinks) {
    if (!inc.sourceDoc.archivedAt) {
      linkedDocMap.set(inc.sourceDoc.id, {
        id: inc.sourceDoc.id,
        title: inc.sourceDoc.title,
        type: inc.sourceDoc.type as StudyDocumentType,
      });
    }
  }

  const card = serializeCard(doc);

  return {
    ...card,
    content: doc.content,
    plainText: doc.plainText,
    linkedTerms: doc.termLinks
      .filter((tl) => !tl.term.archivedAt)
      .map((tl) => ({
        id: tl.term.id,
        term: tl.term.term,
        shortDefinition: tl.term.shortDefinition,
      })),
    linkedDocuments: Array.from(linkedDocMap.values()),
  };
}

/**
 * Helper aman untuk integrasi AI Study Coach di masa depan:
 * Hanya membaca teks dokumen apabila user adalah pemilik sah DAN aiConsent aktif.
 */
export async function getDocumentContextForAi(userId: string, docId: string) {
  const [pref, doc] = await Promise.all([
    prisma.studyPreference.findUnique({ where: { userId }, select: { aiConsent: true } }),
    prisma.studyDocument.findFirst({
      where: { id: docId, ownerId: userId, archivedAt: null },
      select: { id: true, title: true, type: true, plainText: true, wordCount: true },
    }),
  ]);

  if (!pref?.aiConsent || !doc) return null;
  return doc;
}
