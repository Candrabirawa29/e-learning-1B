import { z } from "zod";

export type StudyDocumentType =
  | "NOTE"
  | "SUMMARY"
  | "CHEAT_SHEET"
  | "LECTURE_NOTE"
  | "STUDY_GUIDE"
  | "IDEA"
  | "RESOURCE";

export interface ProseMirrorNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: ProseMirrorNode[];
}

export const DOCUMENT_TYPE_OPTIONS: {
  value: StudyDocumentType;
  label: string;
  shortLabel: string;
  description: string;
  defaultTitle: string;
}[] = [
  {
    value: "NOTE",
    label: "Catatan Pribadi",
    shortLabel: "Catatan",
    description: "Kanvas bebas untuk mencatat pemikiran, poin belajar, atau catatan cepat.",
    defaultTitle: "Catatan Baru",
  },
  {
    value: "SUMMARY",
    label: "Ringkasan Materi",
    shortLabel: "Ringkasan",
    description: "Struktur terpandu untuk merangkum bab kuliah, konsep inti, dan contoh.",
    defaultTitle: "Ringkasan Materi",
  },
  {
    value: "LECTURE_NOTE",
    label: "Catatan Perkuliahan",
    shortLabel: "Kuliah",
    description: "Format khusus sesi kelas: pertemuan, topik, catatan materi, dan pertanyaan.",
    defaultTitle: "Catatan Perkuliahan",
  },
  {
    value: "CHEAT_SHEET",
    label: "Cheat Sheet",
    shortLabel: "Cheat Sheet",
    description: "Kumpulan rumus, sintaks kode, definisi singkat, dan referensi cepat.",
    defaultTitle: "Cheat Sheet Baru",
  },
  {
    value: "STUDY_GUIDE",
    label: "Panduan Belajar",
    shortLabel: "Panduan",
    description: "Roadmap persiapan ujian, target belajar, dan daftar materi yang harus dikuasai.",
    defaultTitle: "Panduan Belajar",
  },
  {
    value: "IDEA",
    label: "Kumpulan Ide",
    shortLabel: "Ide",
    description: "Eksplorasi ide proyek, hipotesis riset, atau catatan brainstorming.",
    defaultTitle: "Ide & Eksplorasi",
  },
  {
    value: "RESOURCE",
    label: "Referensi & Sumber",
    shortLabel: "Referensi",
    description: "Kurasi link dokumentasi, paper, buku, dan sumber belajar penting.",
    defaultTitle: "Kumpulan Referensi",
  },
];

export const DOCUMENT_TYPE_MAP: Record<StudyDocumentType, (typeof DOCUMENT_TYPE_OPTIONS)[number]> =
  Object.fromEntries(DOCUMENT_TYPE_OPTIONS.map((opt) => [opt.value, opt])) as Record<
    StudyDocumentType,
    (typeof DOCUMENT_TYPE_OPTIONS)[number]
  >;

function headingNode(level: 1 | 2 | 3, text: string): ProseMirrorNode {
  return {
    type: "heading",
    attrs: { level },
    content: text ? [{ type: "text", text }] : [],
  };
}

function paragraphNode(text: string = ""): ProseMirrorNode {
  return {
    type: "paragraph",
    content: text ? [{ type: "text", text }] : [],
  };
}

function bulletListNode(items: string[]): ProseMirrorNode {
  return {
    type: "bulletList",
    content: items.map((item) => ({
      type: "listItem",
      content: [paragraphNode(item)],
    })),
  };
}

function taskListNode(items: string[]): ProseMirrorNode {
  return {
    type: "taskList",
    content: items.map((item) => ({
      type: "taskItem",
      attrs: { checked: false },
      content: [paragraphNode(item)],
    })),
  };
}

export function getStarterDocumentContent(type: StudyDocumentType): ProseMirrorNode {
  switch (type) {
    case "SUMMARY":
      return {
        type: "doc",
        content: [
          headingNode(2, "Tujuan Pembelajaran"),
          bulletListNode(["Apa yang ingin dipahami dari materi ini?"]),
          headingNode(2, "Konsep Utama"),
          bulletListNode(["Konsep inti #1", "Konsep inti #2"]),
          headingNode(2, "Penjelasan Materi"),
          paragraphNode(""),
          headingNode(2, "Contoh Penerapan"),
          paragraphNode(""),
          headingNode(2, "Kesimpulan"),
          paragraphNode(""),
          headingNode(2, "Referensi"),
          bulletListNode(["Buku / slide / tautan rujukan"]),
        ],
      };

    case "LECTURE_NOTE":
      return {
        type: "doc",
        content: [
          headingNode(2, "Informasi Pertemuan"),
          bulletListNode([
            "Mata Kuliah: ",
            "Pertemuan ke-: ",
            "Tanggal: ",
            "Topik Utama: ",
          ]),
          headingNode(2, "Catatan Materi"),
          paragraphNode(""),
          headingNode(2, "Pertanyaan yang Masih Muncul"),
          taskListNode(["Hal yang perlu ditanyakan atau dicek ulang"]),
          headingNode(2, "Kesimpulan Kuliah"),
          paragraphNode(""),
        ],
      };

    case "CHEAT_SHEET":
      return {
        type: "doc",
        content: [
          headingNode(2, "Konsep / Rumus Inti"),
          paragraphNode("Gunakan blok kode (/code) atau rumus matematika (/math) di bawah ini."),
          headingNode(2, "Penjelasan Singkat"),
          bulletListNode(["Kapan dipakai:", "Catatan penting / batasan:"]),
          headingNode(2, "Contoh Penggunaan"),
          paragraphNode(""),
          headingNode(2, "Referensi Cepat"),
          bulletListNode([""]),
        ],
      };

    case "STUDY_GUIDE":
      return {
        type: "doc",
        content: [
          headingNode(2, "Target Belajar"),
          paragraphNode(""),
          headingNode(2, "Checklist Penguasaan Materi"),
          taskListNode(["Topik 1: pahami konsep dasar", "Topik 2: latihan soal"]),
          headingNode(2, "Catatan Strategi Ujian / Praktik"),
          paragraphNode(""),
        ],
      };

    case "IDEA":
      return {
        type: "doc",
        content: [
          headingNode(2, "Latar Belakang Ide"),
          paragraphNode(""),
          headingNode(2, "Gagasan Utama & Langkah Eksplorasi"),
          bulletListNode(["Poin eksplorasi 1", "Poin eksplorasi 2"]),
        ],
      };

    case "RESOURCE":
      return {
        type: "doc",
        content: [
          headingNode(2, "Daftar Sumber Belajar"),
          bulletListNode(["Judul sumber — catatan singkat mengapa berguna"]),
          headingNode(2, "Rangkuman Poin Kunci"),
          paragraphNode(""),
        ],
      };

    case "NOTE":
    default:
      return {
        type: "doc",
        content: [paragraphNode("")],
      };
  }
}

/**
 * Mengekstrak teks polos dari struktur ProseMirror JSON untuk pencarian database, cuplikan kartu,
 * jumlah kata, dan estimasi waktu baca.
 */
export function extractPlainTextFromProseMirror(doc: unknown): string {
  if (!doc || typeof doc !== "object") return "";
  const chunks: string[] = [];

  const walk = (node: ProseMirrorNode) => {
    if (!node || typeof node !== "object") return;
    if (typeof node.text === "string") {
      chunks.push(node.text);
    }
    if (
      (node.type === "mathInline" || node.type === "mathBlock") &&
      typeof node.attrs?.latex === "string"
    ) {
      chunks.push(node.attrs.latex);
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
    if (
      node.type === "paragraph" ||
      node.type === "heading" ||
      node.type === "listItem" ||
      node.type === "taskItem" ||
      node.type === "blockquote" ||
      node.type === "codeBlock" ||
      node.type === "tableRow"
    ) {
      chunks.push("\n");
    } else if (node.type === "tableCell" || node.type === "tableHeader") {
      chunks.push(" ");
    }
  };

  walk(doc as ProseMirrorNode);
  return chunks
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function computeDocumentMetrics(doc: unknown, maxExcerptLen = 180): {
  plainText: string;
  excerpt: string | null;
  wordCount: number;
  readingTimeMinutes: number;
} {
  const plainText = extractPlainTextFromProseMirror(doc);
  const words = plainText ? plainText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const readingTimeMinutes = wordCount > 0 ? Math.max(1, Math.ceil(wordCount / 200)) : 0;

  if (!plainText) {
    return { plainText: "", excerpt: null, wordCount: 0, readingTimeMinutes: 0 };
  }

  const singleLine = plainText.replace(/\s+/g, " ").trim();
  const excerpt =
    singleLine.length <= maxExcerptLen
      ? singleLine
      : `${singleLine.slice(0, maxExcerptLen - 3).trimEnd()}...`;

  return { plainText, excerpt, wordCount, readingTimeMinutes };
}

export const CreateStudyDocumentSchema = z.object({
  title: z.string().trim().min(1, "Judul tidak boleh kosong").max(160, "Judul maksimal 160 karakter").optional(),
  type: z.enum([
    "NOTE",
    "SUMMARY",
    "CHEAT_SHEET",
    "LECTURE_NOTE",
    "STUDY_GUIDE",
    "IDEA",
    "RESOURCE",
  ]),
  courseId: z.string().uuid().nullable().optional(),
  folderId: z.string().uuid().nullable().optional(),
});

export const AutosaveStudyDocumentSchema = z.object({
  id: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  title: z.string().trim().min(1, "Judul tidak boleh kosong").max(160),
  content: z.record(z.string(), z.unknown()),
});

export const UpdateDocumentMetadataSchema = z.object({
  id: z.string().uuid(),
  type: z
    .enum(["NOTE", "SUMMARY", "CHEAT_SHEET", "LECTURE_NOTE", "STUDY_GUIDE", "IDEA", "RESOURCE"])
    .optional(),
  courseId: z.string().uuid().nullable().optional(),
  folderId: z.string().uuid().nullable().optional(),
  excerpt: z.string().trim().max(300).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
});

export const FolderMutationSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Nama folder wajib diisi").max(60),
  color: z.string().trim().max(24).nullable().optional(),
});
