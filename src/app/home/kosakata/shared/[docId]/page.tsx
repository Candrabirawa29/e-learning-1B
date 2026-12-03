import { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getSharedStudyDocumentDetail } from "@/lib/knowledge/knowledge-queries";
import { SharedDocumentViewClient } from "@/components/knowledge/SharedDocumentViewClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Baca Catatan Bersama | Ruang Pengetahuan",
  description: "Tampilan baca-saja catatan yang dibagikan di Ruang Pengetahuan Kelas 1-B.",
};

interface WorkspaceSharedDocPageProps {
  params: Promise<{ docId: string }>;
}

export default async function WorkspaceSharedDocumentPage({
  params,
}: WorkspaceSharedDocPageProps) {
  const { docId } = await params;
  const session = await requireUser();
  const viewer = { userId: session.user!.id, realRole: session.realRole };

  const doc = await getSharedStudyDocumentDetail(docId, viewer, {
    incrementView: true,
  });

  if (!doc) {
    notFound();
  }

  return (
    <SharedDocumentViewClient
      doc={doc}
      mode="workspace"
      viewerUserId={session.user!.id}
      backHref="/home/kosakata"
      backLabel="Kembali ke Ruang Pengetahuan"
    />
  );
}
