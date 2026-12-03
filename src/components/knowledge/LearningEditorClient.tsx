"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Star,
  Tag,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import {
  archiveStudyDocumentAction,
  autosaveStudyDocumentAction,
  deleteStudyDocumentAction,
  linkRelatedDocumentAction,
  linkTermToDocumentAction,
  toggleStudyDocumentFavoriteAction,
  unlinkRelatedDocumentAction,
  unlinkTermFromDocumentAction,
  updateStudyDocumentMetadataAction,
} from "@/actions/knowledge";
import {
  computeDocumentMetrics,
  DOCUMENT_TYPE_MAP,
  DOCUMENT_TYPE_OPTIONS,
  type StudyDocumentType,
} from "@/lib/knowledge/knowledge-logic";
import type {
  DocumentFolderDto,
  StudyDocumentDetailDto,
} from "@/lib/knowledge/knowledge-queries";
import { createKnowledgeEditorExtensions } from "./KnowledgeEditorExtensions";
import { EditorToolbar } from "./EditorToolbar";
import {
  filterSlashCommands,
  SlashCommandMenu,
  type SlashCommandItem,
} from "./SlashCommandMenu";

type SaveStatus = "saved" | "saving" | "unsaved" | "error" | "offline" | "conflict";

interface LearningEditorClientProps {
  initialDoc: StudyDocumentDetailDto;
  courses: { id: string; name: string; code: string | null }[];
  folders: DocumentFolderDto[];
  availableTerms: { id: string; term: string; shortDefinition: string | null }[];
  availableDocs: { id: string; title: string; type: StudyDocumentType }[];
}

export function LearningEditorClient({
  initialDoc,
  courses,
  folders,
  availableTerms,
  availableDocs,
}: LearningEditorClientProps) {
  const router = useRouter();
  const [doc, setDoc] = useState<StudyDocumentDetailDto>(initialDoc);
  const [title, setTitle] = useState(initialDoc.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [distractionFree, setDistractionFree] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  // Metrics
  const [wordCount, setWordCount] = useState(initialDoc.wordCount);
  const [readingTimeMinutes, setReadingTimeMinutes] = useState(
    initialDoc.wordCount > 0 ? Math.max(1, Math.ceil(initialDoc.wordCount / 200)) : 0
  );

  // Metadata panel state
  const [metaType, setMetaType] = useState<StudyDocumentType>(initialDoc.type);
  const [metaCourseId, setMetaCourseId] = useState<string>(initialDoc.courseId ?? "");
  const [metaFolderId, setMetaFolderId] = useState<string>(initialDoc.folderId ?? "");
  const [metaExcerpt, setMetaExcerpt] = useState<string>(initialDoc.excerpt ?? "");
  const [metaTags, setMetaTags] = useState<string[]>(initialDoc.tags);
  const [tagDraft, setTagDraft] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);

  // Knowledge Connections state
  const [selectedTermId, setSelectedTermId] = useState("");
  const [selectedDocId, setSelectedDocId] = useState("");
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Slash command menu state
  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    rangeFrom: number;
    selectedIndex: number;
    position: { top: number; left: number };
  }>({
    open: false,
    query: "",
    rangeFrom: 0,
    selectedIndex: 0,
    position: { top: 0, left: 0 },
  });

  const versionRef = useRef<number>(initialDoc.version);
  const titleRef = useRef<string>(initialDoc.title);
  const contentRef = useRef<Record<string, unknown>>(
    (initialDoc.content as Record<string, unknown>) ?? { type: "doc", content: [] }
  );
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slashStateRef = useRef(slashState);

  useEffect(() => {
    slashStateRef.current = slashState;
  }, [slashState]);

  const extensions = useMemo(
    () =>
      createKnowledgeEditorExtensions(
        "Mulai menulis catatan, ringkasan, atau ketik '/' untuk menyisipkan blok..."
      ),
    []
  );

  const performAutosave = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSaveStatus("offline");
      return;
    }
    setSaveStatus("saving");
    try {
      const res = await autosaveStudyDocumentAction({
        id: doc.id,
        title: titleRef.current.trim() || "Dokumen Tanpa Judul",
        content: contentRef.current,
        expectedVersion: versionRef.current,
      });

      if (!res.success) {
        if (res.conflict) {
          setSaveStatus("conflict");
        } else {
          setSaveStatus("error");
        }
        return;
      }

      if (typeof res.version === "number") {
        versionRef.current = res.version;
      }
      if (typeof res.wordCount === "number") {
        setWordCount(res.wordCount);
        setReadingTimeMinutes(
          res.wordCount > 0 ? Math.max(1, Math.ceil(res.wordCount / 200)) : 0
        );
      }
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  }, [doc.id]);

  const scheduleAutosave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus((prev) => (prev === "conflict" ? "conflict" : "unsaved"));
    saveTimerRef.current = setTimeout(() => {
      void performAutosave();
    }, 900);
  }, [performAutosave]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: initialDoc.content as Record<string, unknown>,
    editorProps: {
      attributes: {
        class:
          "prose prose-slate dark:prose-invert max-w-none min-h-[520px] focus:outline-none px-1 py-2 prose-headings:scroll-mt-20 prose-a:text-indigo-600 dark:prose-a:text-indigo-400",
      },
      handleKeyDown: (view, event) => {
        const cur = slashStateRef.current;
        if (!cur.open) return false;

        const filtered = filterSlashCommands(cur.query);
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex: filtered.length ? (prev.selectedIndex + 1) % filtered.length : 0,
          }));
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex: filtered.length
              ? (prev.selectedIndex - 1 + filtered.length) % filtered.length
              : 0,
          }));
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          setSlashState((prev) => ({ ...prev, open: false, query: "" }));
          return true;
        }
        if (event.key === "Enter") {
          const item = filtered[cur.selectedIndex];
          if (item) {
            event.preventDefault();
            const to = view.state.selection.from;
            const tr = view.state.tr.delete(cur.rangeFrom, to);
            view.dispatch(tr);
            setSlashState((prev) => ({ ...prev, open: false, query: "" }));
            if (editor) {
              item.run(editor, {
                openImageDialog: () => setImageDialogOpen(true),
              });
            }
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as Record<string, unknown>;
      contentRef.current = json;
      const metrics = computeDocumentMetrics(json);
      setWordCount(metrics.wordCount);
      setReadingTimeMinutes(metrics.readingTimeMinutes);
      scheduleAutosave();

      const { from } = ed.state.selection;
      const $from = ed.state.selection.$from;
      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        "\ufffc"
      );
      const match = /(?:^|\s)\/([a-zA-Z0-9_-]*)$/.exec(textBefore);
      if (match) {
        const slashOffsetInParent = textBefore.lastIndexOf("/");
        const rangeFrom = from - ($from.parentOffset - slashOffsetInParent);
        const coords = ed.view.coordsAtPos(from);
        setSlashState((prev) => ({
          open: true,
          query: match[1] ?? "",
          rangeFrom,
          selectedIndex: prev.open ? prev.selectedIndex : 0,
          position: {
            top: Math.min(coords.bottom + 8, window.innerHeight - 310),
            left: Math.min(coords.left, window.innerWidth - 300),
          },
        }));
      } else if (slashStateRef.current.open) {
        setSlashState((prev) => ({ ...prev, open: false, query: "" }));
      }
    },
  });

  const handleSelectSlashItem = useCallback(
    (item: SlashCommandItem) => {
      if (!editor) return;
      const to = editor.state.selection.from;
      editor
        .chain()
        .focus()
        .deleteRange({ from: slashState.rangeFrom, to })
        .run();
      setSlashState((prev) => ({ ...prev, open: false, query: "" }));
      item.run(editor, {
        openImageDialog: () => setImageDialogOpen(true),
      });
    },
    [editor, slashState.rangeFrom]
  );

  useEffect(() => {
    const handleOnline = () => {
      if (saveStatus === "offline" || saveStatus === "error") {
        void performAutosave();
      }
    };
    const handleOffline = () => {
      setSaveStatus("offline");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [performAutosave, saveStatus]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === "unsaved" || saveStatus === "saving") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    titleRef.current = value;
    scheduleAutosave();
  };

  const handleToggleFavorite = async () => {
    const nextFav = !doc.isFavorite;
    setDoc((prev) => ({ ...prev, isFavorite: nextFav }));
    const res = await toggleStudyDocumentFavoriteAction(doc.id);
    if (!res.success) {
      setDoc((prev) => ({ ...prev, isFavorite: !nextFav }));
    }
  };

  const handleToggleArchive = async () => {
    const nextArchive = doc.archivedAt === null;
    const res = await archiveStudyDocumentAction(doc.id, nextArchive);
    if (res.success) {
      setDoc((prev) => ({
        ...prev,
        archivedAt: nextArchive ? new Date().toISOString() : null,
      }));
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteStudyDocumentAction(doc.id);
    if (res.success) {
      router.push("/home/kosakata");
      router.refresh();
      return;
    }
    setDeleting(false);
    setConfirmDeleteOpen(false);
  };

  const handleAddTag = () => {
    const clean = tagDraft.trim().toLowerCase();
    if (!clean) return;
    if (!metaTags.includes(clean) && metaTags.length < 12) {
      setMetaTags((prev) => [...prev, clean]);
    }
    setTagDraft("");
  };

  const handleSaveMetadata = async () => {
    setSavingMeta(true);
    setMetaNotice(null);
    const res = await updateStudyDocumentMetadataAction({
      id: doc.id,
      type: metaType,
      courseId: metaCourseId || null,
      folderId: metaFolderId || null,
      excerpt: metaExcerpt.trim() || null,
      tags: metaTags,
    });
    setSavingMeta(false);
    if (res.success) {
      const courseObj = courses.find((c) => c.id === metaCourseId) ?? null;
      const folderObj = folders.find((f) => f.id === metaFolderId) ?? null;
      setDoc((prev) => ({
        ...prev,
        type: metaType,
        courseId: metaCourseId || null,
        course: courseObj,
        folderId: metaFolderId || null,
        folder: folderObj
          ? { id: folderObj.id, name: folderObj.name, color: folderObj.color }
          : null,
        excerpt: metaExcerpt.trim() || null,
        tags: metaTags,
      }));
      setMetaNotice("Metadata tersimpan.");
      setTimeout(() => setMetaNotice(null), 2500);
    } else {
      setMetaNotice(res.error ?? "Gagal menyimpan metadata.");
    }
  };

  const handleLinkTerm = async () => {
    if (!selectedTermId) return;
    setLinkingBusy(true);
    const res = await linkTermToDocumentAction({
      documentId: doc.id,
      termId: selectedTermId,
    });
    setLinkingBusy(false);
    if (res.success) {
      const termObj = availableTerms.find((t) => t.id === selectedTermId);
      if (termObj && !doc.linkedTerms.some((lt) => lt.id === termObj.id)) {
        setDoc((prev) => ({
          ...prev,
          linkedTerms: [...prev.linkedTerms, termObj],
        }));
      }
      setSelectedTermId("");
    }
  };

  const handleUnlinkTerm = async (termId: string) => {
    setLinkingBusy(true);
    const res = await unlinkTermFromDocumentAction({
      documentId: doc.id,
      termId,
    });
    setLinkingBusy(false);
    if (res.success) {
      setDoc((prev) => ({
        ...prev,
        linkedTerms: prev.linkedTerms.filter((t) => t.id !== termId),
      }));
    }
  };

  const handleLinkDoc = async () => {
    if (!selectedDocId) return;
    setLinkingBusy(true);
    const res = await linkRelatedDocumentAction({
      sourceDocId: doc.id,
      targetDocId: selectedDocId,
    });
    setLinkingBusy(false);
    if (res.success) {
      const target = availableDocs.find((d) => d.id === selectedDocId);
      if (target && !doc.linkedDocuments.some((rd) => rd.id === target.id)) {
        setDoc((prev) => ({
          ...prev,
          linkedDocuments: [...prev.linkedDocuments, target],
        }));
      }
      setSelectedDocId("");
    }
  };

  const handleUnlinkDoc = async (targetDocId: string) => {
    setLinkingBusy(true);
    const res = await unlinkRelatedDocumentAction({
      sourceDocId: doc.id,
      targetDocId,
    });
    setLinkingBusy(false);
    if (res.success) {
      setDoc((prev) => ({
        ...prev,
        linkedDocuments: prev.linkedDocuments.filter((d) => d.id !== targetDocId),
      }));
    }
  };

  const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
  const unlinkedTerms = availableTerms.filter(
    (t) => !doc.linkedTerms.some((lt) => lt.id === t.id)
  );
  const unlinkedDocs = availableDocs.filter(
    (d) => d.id !== doc.id && !doc.linkedDocuments.some((rd) => rd.id === d.id)
  );

  return (
    <div
      className={
        distractionFree
          ? "fixed inset-0 z-40 overflow-y-auto bg-white px-4 py-6 dark:bg-slate-950 sm:px-8"
          : "space-y-4 pb-12"
      }
    >
      {/* Top Bar */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/home/kosakata"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ruang Pengetahuan
          </Link>

          <div className="hidden items-center gap-1.5 text-xs text-slate-400 sm:flex">
            {doc.folder?.name && (
              <>
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="max-w-[140px] truncate">{doc.folder.name}</span>
                <span>/</span>
              </>
            )}
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {typeMeta.label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Save Status Badge */}
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {saveStatus === "saved" && (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tersimpan
              </span>
            )}
            {saveStatus === "saving" && (
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Menyimpan...
              </span>
            )}
            {saveStatus === "unsaved" && (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Clock className="h-3.5 w-3.5" />
                Belum disimpan
              </span>
            )}
            {saveStatus === "offline" && (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            )}
            {saveStatus === "error" && (
              <button
                type="button"
                onClick={() => void performAutosave()}
                className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Gagal menyimpan · Coba lagi
              </button>
            )}
            {saveStatus === "conflict" && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                Versi berubah · Muat ulang
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleFavorite}
            title={doc.isFavorite ? "Hapus dari favorit" : "Tandai favorit"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              doc.isFavorite
                ? "border-amber-200 bg-amber-50 text-amber-500 dark:border-amber-900/60 dark:bg-amber-950/40"
                : "border-slate-200 text-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            <Star className={`h-4 w-4 ${doc.isFavorite ? "fill-amber-400" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setDistractionFree((prev) => !prev)}
            title={distractionFree ? "Keluar dari mode fokus" : "Mode bebas gangguan"}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {distractionFree ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {distractionFree ? "Normal" : "Mode Fokus"}
            </span>
          </button>

          {!distractionFree && (
            <button
              type="button"
              onClick={() => setPanelOpen((prev) => !prev)}
              title="Panel metadata & koneksi"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {panelOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span className="hidden lg:inline">Info & Koneksi</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleArchive}
            title={doc.archivedAt ? "Pulihkan dari arsip" : "Arsipkan dokumen"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {doc.archivedAt ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            title="Hapus dokumen"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Editor + Collapsible Metadata Grid */}
      <div
        className={`mx-auto grid max-w-6xl gap-6 ${
          !distractionFree && panelOpen ? "lg:grid-cols-[1fr_320px]" : "grid-cols-1"
        }`}
      >
        {/* Editor Surface */}
        <div className="space-y-3">
          <div className="sticky top-2 z-20">
            <EditorToolbar
              editor={editor}
              imageDialogOpen={imageDialogOpen}
              onImageDialogOpenChange={setImageDialogOpen}
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-8 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:px-10">
            <input
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Judul dokumen..."
              className="mb-4 w-full border-none bg-transparent text-3xl font-bold tracking-tight text-slate-900 placeholder:text-slate-300 focus:outline-none dark:text-slate-50 dark:placeholder:text-slate-600"
            />

            <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>{wordCount} kata</span>
              <span>~{readingTimeMinutes} menit baca</span>
              {doc.course?.name && (
                <span>
                  Mata Kuliah: {doc.course.code ? `${doc.course.code} · ` : ""}
                  {doc.course.name}
                </span>
              )}
              <span className="text-slate-400">Ketik `/` untuk perintah blok</span>
            </div>

            <EditorContent editor={editor} />
          </div>
        </div>

        {/* Metadata & Knowledge Connections Sidebar */}
        {!distractionFree && panelOpen && (
          <aside className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Metadata Dokumen
                </h2>
                {metaNotice && (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    {metaNotice}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Tipe Konten
                </label>
                <select
                  value={metaType}
                  onChange={(e) => setMetaType(e.target.value as StudyDocumentType)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Mata Kuliah
                </label>
                <select
                  value={metaCourseId}
                  onChange={(e) => setMetaCourseId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Umum / Tanpa Mata Kuliah</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code ? `${c.code} · ` : ""}
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Folder
                </label>
                <select
                  value={metaFolderId}
                  onChange={(e) => setMetaFolderId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Tanpa Folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Ringkasan Singkat
                </label>
                <textarea
                  rows={2}
                  value={metaExcerpt}
                  onChange={(e) => setMetaExcerpt(e.target.value)}
                  placeholder="Ringkasan singkat isi dokumen..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <Tag className="h-3.5 w-3.5" /> Tag
                </label>
                <div className="flex flex-wrap gap-1">
                  {metaTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => setMetaTags((prev) => prev.filter((t) => t !== tag))}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Tambah tag lalu Enter"
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={savingMeta}
                onClick={handleSaveMetadata}
                className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {savingMeta ? "Menyimpan Metadata..." : "Simpan Metadata"}
              </button>
            </div>

            {/* Linked Glossary Terms */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <BookOpen className="h-4 w-4 text-indigo-500" />
                Istilah Terkait ({doc.linkedTerms.length})
              </div>

              {doc.linkedTerms.length > 0 ? (
                <ul className="space-y-1.5">
                  {doc.linkedTerms.map((term) => (
                    <li
                      key={term.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {term.term}
                        </div>
                        {term.shortDefinition && (
                          <div className="truncate text-[10px] text-slate-400">
                            {term.shortDefinition}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={linkingBusy}
                        onClick={() => handleUnlinkTerm(term.id)}
                        className="text-slate-400 hover:text-rose-500"
                        title="Putuskan tautan istilah"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">
                  Belum ada istilah kamus yang ditautkan ke dokumen ini.
                </p>
              )}

              {unlinkedTerms.length > 0 && (
                <div className="flex gap-1.5">
                  <select
                    value={selectedTermId}
                    onChange={(e) => setSelectedTermId(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Pilih istilah...</option>
                    {unlinkedTerms.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.term}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedTermId || linkingBusy}
                    onClick={handleLinkTerm}
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
                  >
                    Tautkan
                  </button>
                </div>
              )}
            </div>

            {/* Related Documents */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Link2 className="h-4 w-4 text-emerald-500" />
                Dokumen Terkait ({doc.linkedDocuments.length})
              </div>

              {doc.linkedDocuments.length > 0 ? (
                <ul className="space-y-1.5">
                  {doc.linkedDocuments.map((rd) => (
                    <li
                      key={rd.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <Link
                        href={`/home/kosakata/${rd.id}`}
                        className="flex min-w-0 items-center gap-1.5 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{rd.title}</span>
                      </Link>
                      <button
                        type="button"
                        disabled={linkingBusy}
                        onClick={() => handleUnlinkDoc(rd.id)}
                        className="text-slate-400 hover:text-rose-500"
                        title="Putuskan tautan dokumen"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">
                  Hubungkan catatan atau ringkasan lain yang saling berkaitan.
                </p>
              )}

              {unlinkedDocs.length > 0 && (
                <div className="flex gap-1.5">
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Pilih dokumen...</option>
                    {unlinkedDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedDocId || linkingBusy}
                    onClick={handleLinkDoc}
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
                  >
                    Hubungkan
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Slash Command Floating Menu */}
      <SlashCommandMenu
        open={slashState.open}
        query={slashState.query}
        selectedIndex={slashState.selectedIndex}
        position={slashState.position}
        onSelect={handleSelectSlashItem}
        onHoverIndex={(idx) =>
          setSlashState((prev) => ({ ...prev, selectedIndex: idx }))
        }
      />

      {/* Delete Confirmation Modal */}
      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hapus Dokumen Ini?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Dokumen <strong>{title || "Tanpa Judul"}</strong> akan dihapus permanen.
              Istilah kamus yang pernah ditautkan tidak akan ikut terhapus.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
