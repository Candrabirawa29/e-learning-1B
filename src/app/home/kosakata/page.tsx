import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { canPublishDirectly } from "@/lib/knowledge/knowledge-logic";
import {
  getKnowledgeOverviewStats,
  getModerationQueueDocuments,
  getRecentlyAccessedDocuments,
  getUserFoldersAndTags,
  listUserStudyDocuments,
} from "@/lib/knowledge/knowledge-queries";
import { KnowledgeSpaceClient } from "@/components/knowledge/KnowledgeSpaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ruang Pengetahuan | Kelas 1-B",
  description:
    "Personal Knowledge & Learning Workspace: catatan kuliah, ringkasan, cheat sheet, dan kamus istilah Leitner.",
};

export default async function KosakataPage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const canModerate = canPublishDirectly(session.realRole) && !session.isViewAs;

  const [courses, stats, { folders, tags }, recentDocs, docsResult, moderationQueue] =
    await Promise.all([
      prisma.course.findMany({
        where: {
          ...visibleCoursesWhere(session, { includeArchived: false }),
        },
        select: { id: true, name: true, code: true, kind: true },
        orderBy: { name: "asc" },
      }),
      getKnowledgeOverviewStats(userId),
      getUserFoldersAndTags(userId),
      getRecentlyAccessedDocuments(userId, 4),
      listUserStudyDocuments(userId, { archived: false }),
      canModerate ? getModerationQueueDocuments() : Promise.resolve(null),
    ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <KnowledgeSpaceClient
        courses={courses}
        initialStats={stats}
        initialFolders={folders}
        initialTags={tags}
        initialRecentDocs={recentDocs}
        initialDocs={docsResult.items}
        canModerate={canModerate}
        initialPendingModerationCount={moderationQueue?.pending.length ?? 0}
      />
    </div>
  );
}
