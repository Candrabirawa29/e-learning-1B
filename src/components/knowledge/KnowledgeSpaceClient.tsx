"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BookA,
  BookOpen,
  ChevronDown,
  Clock,
  FileText,
  FolderOpen,
  FolderPlus,
  Layers,
  Lightbulb,
  Loader2,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  archiveStudyDocumentAction,
  createStudyDocumentAction,
  deleteDocumentFolderAction,
  deleteStudyDocumentAction,
  fetchKnowledgeWorkspaceAction,
  saveDocumentFolderAction,
  toggleStudyDocumentFavoriteAction,
} from "@/actions/knowledge";
import { listGlossaryTerms } from "@/actions/glossary";
import { GlossaryPageClient } from "@/components/glossary/GlossaryPageClient";
import {
  DOCUMENT_TYPE_MAP,
  DOCUMENT_TYPE_OPTIONS,
  type StudyDocumentType,
} from "@/lib/knowledge/knowledge-logic";
import type {
  DocumentFolderDto,
  DocumentTagDto,
  KnowledgeOverviewStatsDto,
  StudyDocumentCardDto,
} from "@/lib/knowledge/knowledge-queries";
import type { GlossaryTermDto } from "@/types/glossary";

type HubTab =
  | "ALL"
  | "GLOSSARY"
  | "FAVORITES"
  | "ARCHIVED"
  | StudyDocumentType;

interface KnowledgeSpaceClientProps {
  courses: { id: string; name: string; code: string | null }[];
  initialStats: KnowledgeOverviewStatsDto;
  initialFolders: DocumentFolderDto[];
  initialTags: DocumentTagDto[];
  initialRecentDocs: StudyDocumentCardDto[];
  initialDocs: StudyDocumentCardDto[];
}

const HUB_TABS: { id: HubTab; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "NOTE", label: "Catatan" },
  { id: "SUMMARY", label: "Ringkasan" },
  { id: "GLOSSARY", label: "Kamus Istilah" },
  { id: "CHEAT_SHEET", label: "Cheat Sheet" },
  { id: "LECTURE_NOTE", label: "Catatan Kuliah" },
  { id: "STUDY_GUIDE", label: "Panduan Belajar" },
  { id: "IDEA", label: "Ide" },
  { id: "RESOURCE", label: "Referensi" },
  { id: "FAVORITES", label: "Favorit" },
  { id: "ARCHIVED", label: "Diarsipkan" },
];

export function KnowledgeSpaceClient({
  courses,
  initialStats,
  initialFolders,
  initialTags,
  initialRecentDocs,
  initialDocs,
}: KnowledgeSpaceClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<HubTab>("ALL");
  const [stats, setStats] = useState<KnowledgeOverviewStatsDto>(initialStats);
  const [folders, setFolders] = useState<DocumentFolderDto[]>(initialFolders);
  const [tags, setTags] = useState<DocumentTagDto[]>(initialTags);
  const [recentDocs, setRecentDocs] = useState<StudyDocumentCardDto[]>(initialRecentDocs);
  const [docs, setDocs] = useState<StudyDocumentCardDto[]>(initialDocs);
  const [matchingTerms, setMatchingTerms] = useState<GlossaryTermDto[]>([]);

  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [folderFilter, setFolderFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [sortBy, setSortBy] = useState<"updated_desc" | "created_desc" | "title_asc">("updated_desc");
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [creatingType, setCreatingType] = useState<StudyDocumentType | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Folder manager modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<StudyDocumentCardDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    if (activeTab === "GLOSSARY") return;

    setLoadingDocs(true);
    try {
      const workspace = await fetchKnowledgeWorkspaceAction({
        type:
          activeTab !== "ALL" && activeTab !== "FAVORITES" && activeTab !== "ARCHIVED"
            ? activeTab
            : "ALL",
        favoriteOnly: activeTab === "FAVORITES",
        archived: activeTab === "ARCHIVED",
        search: search.trim() || undefined,
        courseId: courseFilter || undefined,
        folderId: folderFilter || undefined,
        tag: tagFilter || undefined,
        sortBy,
      });

      setStats(workspace.stats);
      setFolders(workspace.folders);
      setTags(workspace.tags);
      setRecentDocs(workspace.recentDocs);
      setDocs(workspace.documents.items);

      if (activeTab === "ALL" && search.trim().length >= 2) {
        const termRes = await listGlossaryTerms({
          search: search.trim(),
          courseId: courseFilter || undefined,
          limit: 4,
          page: 1,
        });
        setMatchingTerms(termRes.items);
      } else {
        setMatchingTerms([]);
      }
    } finally {
      setLoadingDocs(false);
    }
  }, [activeTab, courseFilter, folderFilter, search, sortBy, tagFilter]);

  useEffect(() => {
    if (activeTab === "GLOSSARY") return;
    const timer = setTimeout(() => {
      void refreshWorkspace();
    }, 260);
    return () => clearTimeout(timer);
  }, [activeTab, search, courseFilter, folderFilter, tagFilter, sortBy, refreshWorkspace]);

  const handleCreateDocument = async (type: StudyDocumentType) => {
    setActionError(null);
    setCreatingType(type);
    try {
      const meta = DOCUMENT_TYPE_MAP[type];
      const res = await createStudyDocumentAction({
        title: meta.defaultTitle,
        type,
        courseId: courseFilter || null,
        folderId: folderFilter || null,
      });
      setCreateMenuOpen(false);
      if (res.success && res.documentId) {
        router.push(`/home/kosakata/${res.documentId}`);
      } else {
        setActionError(res.error || "Gagal membuat dokumen baru.");
      }
    } catch {
      setActionError("Terjadi kesalahan saat membuat dokumen baru.");
    } finally {
      setCreatingType(null);
    }
  };

  const handleToggleFavorite = async (doc: StudyDocumentCardDto) => {
    const nextFav = !doc.isFavorite;
    setDocs((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, isFavorite: nextFav } : d))
    );
    const res = await toggleStudyDocumentFavoriteAction(doc.id);
    if (!res.success) {
      setDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, isFavorite: !nextFav } : d))
      );
    } else {
      void refreshWorkspace();
    }
  };

  const handleToggleArchive = async (doc: StudyDocumentCardDto) => {
    const res = await archiveStudyDocumentAction(doc.id, doc.archivedAt === null);
    if (res.success) {
      void refreshWorkspace();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteStudyDocumentAction(deleteTarget.id);
    setDeleting(false);
    if (res.success) {
      setDeleteTarget(null);
      void refreshWorkspace();
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setFolderBusy(true);
    const res = await saveDocumentFolderAction({ name: newFolderName.trim() });
    setFolderBusy(false);
    if (res.success) {
      setNewFolderName("");
      void refreshWorkspace();
    }
  };

  const handleDeleteFolder = async (id: string) => {
    setFolderBusy(true);
    const res = await deleteDocumentFolderAction(id);
    setFolderBusy(false);
    if (res.success) {
      if (folderFilter === id) setFolderFilter("");
      void refreshWorkspace();
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Personal Knowledge & Learning Workspace
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Ruang Pengetahuan
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Bangun perpustakaan belajar pribadimu: catatan kuliah, ringkasan, cheat sheet,
            ide, dan kamus istilah dengan Leitner spaced repetition.
          </p>
        </div>

        <div className="relative flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("GLOSSARY")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <BookA className="h-4 w-4 text-indigo-500" />
            Kamus & Leitner
          </button>

          <button
            type="button"
            onClick={() => setCreateMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Buat Baru
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {createMenuOpen && (
            <div className="absolute right-0 top-12 z-30 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Pilih Tipe Dokumen
              </div>
              <div className="space-y-1">
                {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={creatingType !== null}
                    onClick={() => handleCreateDocument(opt.value)}
                    className="flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.description}
                      </div>
                    </div>
                    {creatingType === opt.value && (
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-indigo-600" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Error Notice */}
      {actionError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Dokumen</span>
            <FileText className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50">
            {stats.totalDocuments}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Istilah Kamus</span>
            <BookOpen className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50">
            {stats.totalGlossaryTerms}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Catatan & Kuliah</span>
            <NotebookPen className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50">
            {stats.totalNotes}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ringkasan Materi</span>
            <Layers className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50">
            {stats.totalSummaries}
          </div>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {HUB_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Glossary Tab -> Preserved Glossary + Leitner Workspace */}
      {activeTab === "GLOSSARY" ? (
        <GlossaryPageClient courses={courses} />
      ) : (
        <div className="space-y-6">
          {/* Recently Accessed Strip */}
          {activeTab === "ALL" && !search && recentDocs.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Baru Dibuka
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {recentDocs.slice(0, 4).map((rd) => {
                  const readingMin =
                    rd.wordCount > 0 ? Math.max(1, Math.ceil(rd.wordCount / 200)) : 0;
                  return (
                    <Link
                      key={rd.id}
                      href={`/home/kosakata/${rd.id}`}
                      className="group rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {DOCUMENT_TYPE_MAP[rd.type].label}
                        </span>
                        {rd.isFavorite && (
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        )}
                      </div>
                      <div className="mt-2 truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                        {rd.title}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        {rd.wordCount} kata · {readingMin} mnt
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari judul, isi catatan, atau istilah..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="">Semua Mata Kuliah</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code ? `${c.code} · ` : ""}
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="">Semua Folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.documentCount})
                </option>
              ))}
            </select>

            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="">Semua Tag</option>
              {tags.map((t) => (
                <option key={t.id} value={t.name}>
                  #{t.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "updated_desc" | "created_desc" | "title_asc"
                )
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="updated_desc">Terbaru Diubah</option>
              <option value="created_desc">Terbaru Dibuat</option>
              <option value="title_asc">Judul A–Z</option>
            </select>

            <button
              type="button"
              onClick={() => setFolderModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Kelola Folder
            </button>
          </div>

          {/* Universal Search Match Preview for Glossary Terms */}
          {matchingTerms.length > 0 && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/25">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                  Istilah Kamus yang Cocok ({matchingTerms.length})
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab("GLOSSARY")}
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Buka di Kamus Istilah →
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {matchingTerms.map((term) => (
                  <div
                    key={term.id}
                    className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs dark:border-indigo-900/50 dark:bg-slate-900"
                  >
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {term.term}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-slate-500">
                      {term.shortDefinition || term.body || "Istilah kamus"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Document Grid */}
          {loadingDocs ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              <span className="ml-2 text-sm text-slate-500">Memuat dokumen...</span>
            </div>
          ) : docs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
              <Lightbulb className="h-10 w-10 text-indigo-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                {search || courseFilter || folderFilter || tagFilter
                  ? "Tidak ada dokumen yang cocok"
                  : "Mulai Bangun Ruang Pengetahuanmu"}
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {search || courseFilter || folderFilter || tagFilter
                  ? "Coba ubah kata kunci pencarian atau reset filter yang aktif."
                  : "Buat catatan kuliah, ringkasan materi, cheat sheet rumus, atau panduan belajar pertamamu di sini."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateDocument("NOTE")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Buat Catatan Baru
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateDocument("SUMMARY")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Buat Ringkasan Materi
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {docs.map((doc) => {
                const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
                const readingMin =
                  doc.wordCount > 0 ? Math.max(1, Math.ceil(doc.wordCount / 200)) : 0;
                return (
                  <div
                    key={doc.id}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {typeMeta.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(doc)}
                            title={doc.isFavorite ? "Hapus favorit" : "Favoritkan"}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                doc.isFavorite ? "fill-amber-400 text-amber-400" : ""
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(doc)}
                            title={doc.archivedAt ? "Pulihkan" : "Arsipkan"}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {doc.archivedAt ? (
                              <ArchiveRestore className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(doc)}
                            title="Hapus dokumen"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <Link
                        href={`/home/kosakata/${doc.id}`}
                        className="mt-3 block text-base font-bold text-slate-900 group-hover:text-indigo-600 dark:text-slate-50 dark:group-hover:text-indigo-400"
                      >
                        {doc.title}
                      </Link>

                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {doc.excerpt || "Belum ada ringkasan isi."}
                      </p>
                    </div>

                    <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {(doc.course || doc.folder || doc.tags.length > 0) && (
                        <div className="flex flex-wrap gap-1.5">
                          {doc.course && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {doc.course.code || doc.course.name}
                            </span>
                          )}
                          {doc.folder && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              <FolderOpen className="h-2.5 w-2.5" />
                              {doc.folder.name}
                            </span>
                          )}
                          {doc.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {t}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          {doc.wordCount} kata · {readingMin} mnt baca
                        </span>
                        {doc.linkedTermsCount > 0 && (
                          <span>{doc.linkedTermsCount} istilah terkait</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Folder Manager Modal */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Kelola Folder Pengetahuan
              </h3>
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFolder} className="mt-4 flex gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Nama folder baru..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={folderBusy || !newFolderName.trim()}
                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                Tambah
              </button>
            </form>

            <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto">
              {folders.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  Belum ada folder yang dibuat.
                </p>
              ) : (
                folders.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 text-indigo-500" />
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {f.name}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({f.documentCount})
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={folderBusy}
                      onClick={() => handleDeleteFolder(f.id)}
                      title="Hapus folder (dokumen tetap aman)"
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hapus Dokumen?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Dokumen <strong>{deleteTarget.title}</strong> akan dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
