import { test, describe } from "node:test";
import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildAiSystemInstruction,
  normalizePartnerConfig,
  hasUnlimitedAiQuota,
  isCasualGreeting,
  DEFAULT_AI_PARTNER_CONFIG,
} from "../src/lib/analytics/ai-persona";
import {
  getConfiguredProviders,
  parseOpenAiSseLine,
  runWithProviderFallback,
  toGeminiToolDeclarations,
  toOpenAiTools,
} from "../src/lib/analytics/ai-providers";
import {
  createEmptyAiMemory,
  formatAiMemoryForPrompt,
  hasAiMemoryContent,
  normalizeAiMemory,
  parseMemoryJsonResponse,
  shouldTriggerAutoMemoryUpdate,
} from "../src/lib/analytics/ai-memory";
import { planChatTruncation } from "../src/lib/analytics/ai-coach";
import { SafeMarkdown, normalizeLatexDelimiters } from "../src/components/glossary/SafeMarkdown";

describe("AI Study Analyst: Markdown/LaTeX, Mode Coach & Pacar, Unlimited Admin, Chat Persistence", () => {
  test("1. normalizeLatexDelimiters mengubah \\[...\\] & \\(...) menjadi $$...$$ & $...$ tanpa menyentuh code block", () => {
    const sample = [
      "Tren berada dalam rentang $\\pm$15%.",
      "Rumus rata-rata: \\( \\bar{x} = \\frac{1}{n} \\sum x_i \\).",
      "\\[ E = mc^2 \\]",
      "```latex",
      "\\[ jangan_diubah \\]",
      "```",
      "Inline code `\\(jangan\\)` tetap aman.",
    ].join("\n");

    const normalized = normalizeLatexDelimiters(sample);
    assert.ok(normalized.includes("$\\pm$15%"));
    assert.ok(normalized.includes("$\\bar{x} = \\frac{1}{n} \\sum x_i$"));
    assert.ok(normalized.includes("$$\nE = mc^2\n$$"));
    assert.ok(normalized.includes("\\[ jangan_diubah \\]"));
    assert.ok(normalized.includes("`\\(jangan\\)`"));
  });

  test("2. SafeMarkdown merender heading Markdown, bold, dan ekspresi LaTeX dengan KaTeX tanpa teks mentah", () => {
    const md = "### 1. Konsistensi & Streak\n* **Streak Saat Ini:** **26 hari** (rentang $\\pm$15%).";
    const html = renderToStaticMarkup(React.createElement(SafeMarkdown, { content: md }));

    assert.ok(html.includes("<h3"), "Heading Markdown harus dirender menjadi <h3>");
    assert.ok(html.includes("<strong>Streak Saat Ini:</strong>"), "Bold Markdown harus dirender menjadi <strong>");
    assert.ok(html.includes("class=\"katex\""), "Ekspresi LaTeX harus dirender oleh KaTeX");
    assert.ok(!html.includes("### 1."), "Sintaks mentah ### tidak boleh tersisa");
  });

  test("3. buildAiSystemInstruction mendukung mode COACH & PARTNER dengan konfigurasi kustom serta aturan keamanan", () => {
    const coachPrompt = buildAiSystemInstruction("COACH");
    assert.ok(coachPrompt.includes("AI Study Analyst / Coach"));
    assert.ok(coachPrompt.includes("BERDASARKAN DATA"));
    assert.ok(coachPrompt.includes("ISOLASI KEAMANAN"));

    const partnerPrompt = buildAiSystemInstruction("PARTNER", {
      partnerName: "Nana",
      gender: "CEWEK",
      userCall: "Kak Damar",
      personality: "TSUNDERE",
      languageStyle: "AKU_KAMU",
      affectionLevel: "HANGAT",
      emojiLevel: "SEDANG",
      customInstructions: "Ingatkan minum air saat belajar larut malam.",
    });

    assert.ok(partnerPrompt.includes("Nana"));
    assert.ok(partnerPrompt.includes("Kak Damar"));
    assert.ok(partnerPrompt.includes("tsundere"));
    assert.ok(partnerPrompt.includes("Ingatkan minum air saat belajar larut malam."));
    assert.ok(partnerPrompt.includes("BERDASARKAN DATA"), "Mode Pacar tetap wajib berbasis data asli");
    assert.ok(partnerPrompt.includes("ISOLASI KEAMANAN"), "Mode Pacar tetap wajib isolasi keamanan");
  });

  test("4. normalizePartnerConfig mengembalikan default aman jika input kosong/tidak valid", () => {
    assert.deepStrictEqual(normalizePartnerConfig(null), DEFAULT_AI_PARTNER_CONFIG);
    assert.deepStrictEqual(normalizePartnerConfig({ gender: "INVALID" }), DEFAULT_AI_PARTNER_CONFIG);
  });

  test("5. hasUnlimitedAiQuota hanya true untuk ADMIN aktif (dan false untuk MEMBER/PJ/View-As)", () => {
    assert.strictEqual(hasUnlimitedAiQuota({ realRole: "ADMIN", effectiveRole: "ADMIN" }), true);
    assert.strictEqual(hasUnlimitedAiQuota({ realRole: "ADMIN", effectiveRole: "MEMBER" }), false);
    assert.strictEqual(hasUnlimitedAiQuota({ realRole: "PJ", effectiveRole: "PJ" }), false);
    assert.strictEqual(hasUnlimitedAiQuota({ realRole: "MEMBER", effectiveRole: "MEMBER" }), false);
    assert.strictEqual(hasUnlimitedAiQuota(null), false);
  });

  test("6. StudyCoachChat tidak lagi memiliki tombol Pengaturan redundan dan memakai SafeMarkdown + endpoint persistensi DB", () => {
    const chatSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/analytics/StudyCoachChat.tsx"),
      "utf-8"
    );
    assert.ok(!chatSource.includes("openPreferenceDialog"), "Tombol Pengaturan duplikat harus dihapus");
    assert.ok(!chatSource.includes("scrollIntoView"), "Tidak boleh memakai scrollIntoView karena menarik scroll halaman utama");
    assert.ok(chatSource.includes("<SafeMarkdown"), "StudyCoachChat harus merender balasan dengan SafeMarkdown");
    assert.ok(chatSource.includes("DELETE"), "Reset harus menghapus riwayat tersimpan melalui DELETE /api/study-coach");
    assert.ok(chatSource.includes("PartnerConfigDialog"), "StudyCoachChat harus mendukung konfigurasi Mode Pacar");
  });

  test("7. getConfiguredProviders menyusun rantai fallback Gemini -> Groq -> OpenRouter sesuai env yang terpasang", () => {
    assert.deepStrictEqual(getConfiguredProviders({}), []);
    assert.deepStrictEqual(
      getConfiguredProviders({ GEMINI_API_KEY: "g", GROQ_API_KEY: "k", OPENROUTER_API_KEY: "o" }),
      ["gemini", "groq", "openrouter"]
    );
    assert.deepStrictEqual(
      getConfiguredProviders({ GROQ_API_KEY: "k", OPENROUTER_API_KEY: "o" }),
      ["groq", "openrouter"]
    );
  });

  test("8. toGeminiToolDeclarations dan toOpenAiTools menghasilkan jumlah & nama tool yang identik", () => {
    const geminiTools = toGeminiToolDeclarations().map((t) => t.name);
    const openAiTools = toOpenAiTools().map((t) => t.function.name);
    assert.deepStrictEqual(geminiTools, openAiTools);
    assert.strictEqual(geminiTools.length, 5);
  });

  test("9. parseOpenAiSseLine mengekstrak delta content dan mengabaikan [DONE] / baris kosong", () => {
    assert.strictEqual(parseOpenAiSseLine(""), null);
    assert.strictEqual(parseOpenAiSseLine("data: [DONE]"), null);
    assert.strictEqual(
      parseOpenAiSseLine('data: {"choices":[{"delta":{"content":"Halo "}}]}'),
      "Halo "
    );
    assert.strictEqual(parseOpenAiSseLine("data: {broken_json"), null);
  });

  test("10. runWithProviderFallback otomatis berpindah dari Gemini -> Groq -> OpenRouter jika terkena error/429", async () => {
    const called: string[] = [];
    const res1 = await runWithProviderFallback(["gemini", "groq", "openrouter"], async (p) => {
      called.push(p);
      if (p === "gemini") throw new Error("429 RESOURCE_EXHAUSTED");
      return { provider: p, kind: "text", text: "Balasan dari Groq" };
    });
    assert.deepStrictEqual(called, ["gemini", "groq"]);
    assert.strictEqual(res1.provider, "groq");

    const called2: string[] = [];
    const res2 = await runWithProviderFallback(["gemini", "groq", "openrouter"], async (p) => {
      called2.push(p);
      if (p !== "openrouter") throw new Error(`${p} quota exceeded`);
      return { provider: p, kind: "text", text: "Balasan dari OpenRouter" };
    });
    assert.deepStrictEqual(called2, ["gemini", "groq", "openrouter"]);
    assert.strictEqual(res2.provider, "openrouter");
  });

  test("11. normalizeAiMemory dan formatAiMemoryForPrompt memformat ringkasan gaya ChatGPT/Gemini dengan aman", () => {
    const empty = createEmptyAiMemory();
    assert.strictEqual(hasAiMemoryContent(empty), false);
    assert.strictEqual(formatAiMemoryForPrompt(empty), "");

    const mem = normalizeAiMemory({
      overview: "Mahasiswa Teknik Informatika UIN Jakarta lulusan SMK RPL; suka koreksi jujur dan hangat.",
      sections: [
        {
          id: "academics_tech",
          title: "Kuliah, Minat & Proyek",
          items: ["Fokus Next.js, Flutter, dan proyek akademik", "Ingin pendalaman psikologi mandiri"],
        },
      ],
    });
    assert.strictEqual(hasAiMemoryContent(mem), true);
    const formatted = formatAiMemoryForPrompt(mem);
    assert.ok(formatted.includes("MEMORI JANGKA PANJANG PENGGUNA"));
    assert.ok(formatted.includes("Teknik Informatika UIN Jakarta"));
    assert.ok(formatted.includes("Kuliah, Minat & Proyek"));
  });

  test("12. buildAiSystemInstruction menyertakan memori user pada Mode Coach maupun Mode Pacar", () => {
    const mem = {
      overview: "Suka latihan taekwondo malam dan butuh umpan balik jujur serta aplikatif.",
      sections: [
        {
          id: "values_style",
          title: "Nilai & Cara Berpikir",
          items: ["Tidak ingin selalu ditenangkan dengan 'gapapa' setelah gagal"],
        },
      ],
    };

    const coachSys = buildAiSystemInstruction("COACH", undefined, mem);
    const partnerSys = buildAiSystemInstruction("PARTNER", DEFAULT_AI_PARTNER_CONFIG, mem);

    assert.ok(coachSys.includes("taekwondo malam"));
    assert.ok(coachSys.includes("Tidak ingin selalu ditenangkan"));
    assert.ok(partnerSys.includes("taekwondo malam"));
    assert.ok(partnerSys.includes("ETIKA MEMORI PENGGUNA"));
  });

  test("13. parseMemoryJsonResponse mengekstrak JSON meski dibungkus code fence Markdown", () => {
    const fallback = createEmptyAiMemory();
    const raw =
      '```json\n{"overview":"Lulusan SMK RPL yang kuliah di UIN Jakarta.","sections":[{"id":"habits_routine","title":"Olahraga & Aktivitas","items":["Latihan taekwondo dan gym 4x seminggu"]}]}\n```';
    const parsed = parseMemoryJsonResponse(raw, fallback);
    assert.ok(parsed);
    assert.strictEqual(parsed.overview, "Lulusan SMK RPL yang kuliah di UIN Jakarta.");
    assert.strictEqual(parsed.sections[0].items[0], "Latihan taekwondo dan gym 4x seminggu");
  });

  test("14. shouldTriggerAutoMemoryUpdate hanya aktif untuk pesan bermakna atau berkala agar irit kuota", () => {
    assert.strictEqual(shouldTriggerAutoMemoryUpdate("halo", 1), false);
    assert.strictEqual(shouldTriggerAutoMemoryUpdate("cek tugas dong", 2), false);
    assert.strictEqual(
      shouldTriggerAutoMemoryUpdate("Tolong ingat aku latihan taekwondo tiap selasa dan kamis malam", 1),
      true
    );
    assert.strictEqual(
      shouldTriggerAutoMemoryUpdate(
        "Aku lulusan SMK RPL yang sekarang masuk Teknik Informatika UIN Jakarta dan suka belajar lewat proyek",
        2
      ),
      true
    );
  });

  test("15. isCasualGreeting mendeteksi sapaan singkat agar tidak memuntahkan data/memori sepihak", () => {
    assert.strictEqual(isCasualGreeting("halo coach"), true);
    assert.strictEqual(isCasualGreeting("Hai!"), true);
    assert.strictEqual(isCasualGreeting("selamat malam"), true);
    assert.strictEqual(isCasualGreeting("makasih banyak"), true);
    assert.strictEqual(isCasualGreeting("halo, gimana tren belajarku?"), false);
    assert.strictEqual(isCasualGreeting("cek deadline tugas dong"), false);
  });

  test("16. Mode COACH memblokir panggilan romantis meski memori menyinggung gaya pacar, dan menyembunyikan memori saat sapaan ringan", () => {
    const memoryWithSensitivity = {
      overview: "Suka gaya aku-kamu dalam konteks romantis dan pernah merasa insecure soal nilai.",
      sections: [],
    };
    const coachGreeting = buildAiSystemInstruction("COACH", undefined, memoryWithSensitivity, {
      isCasualGreeting: true,
    });
    assert.ok(coachGreeting.includes("TEGAS BUKAN MODE PACAR"));
    assert.ok(coachGreeting.includes('DILARANG KERAS memakai panggilan romantis ("sayang"'));
    assert.ok(coachGreeting.includes("INSTRUKSI SAPAAN RINGAN"));
    assert.ok(
      !coachGreeting.includes("[MEMORI JANGKA PANJANG PENGGUNA") &&
        !coachGreeting.includes("aku-kamu dalam konteks romantis"),
      "Memori sensitif tidak disuntikkan saat sapaan ringan"
    );

    const coachAnalysis = buildAiSystemInstruction("COACH", undefined, memoryWithSensitivity, {
      isCasualGreeting: false,
    });
    assert.ok(coachAnalysis.includes("ETIKA MEMORI PENGGUNA"));
    assert.ok(coachAnalysis.includes("KAPAN MENAMPILKAN DATA STATISTIK"));
  });

  test("17. planChatTruncation mode edit memperbarui pesan user target dan memangkas semua pesan setelahnya", () => {
    const timeline = [
      { id: "u1", role: "user" as const, content: "Halo coach" },
      { id: "a1", role: "assistant" as const, content: "Halo! Ada yang bisa dibantu?" },
      { id: "u2", role: "user" as const, content: "Bahas Matkul A dong" },
      { id: "a2", role: "assistant" as const, content: "Baik, ini ringkasan Matkul A" },
      { id: "u3", role: "user" as const, content: "Lanjut tips pomodoro" },
    ];

    const planMiddle = planChatTruncation(timeline, "u2", "edit", "  Bahas Matkul B saja  ");
    assert.strictEqual(planMiddle.ok, true);
    if (planMiddle.ok) {
      assert.strictEqual(planMiddle.prompt, "Bahas Matkul B saja");
      assert.deepStrictEqual(planMiddle.deleteIds, ["a2", "u3"]);
      assert.deepStrictEqual(
        planMiddle.contextMessages.map((m) => [m.id, m.content]),
        [
          ["u1", "Halo coach"],
          ["a1", "Halo! Ada yang bisa dibantu?"],
          ["u2", "Bahas Matkul B saja"],
        ]
      );
    }

    const planFirst = planChatTruncation(timeline, "u1", "edit", "Mulai ulang dari awal");
    assert.strictEqual(planFirst.ok, true);
    if (planFirst.ok) {
      assert.deepStrictEqual(planFirst.deleteIds, ["a1", "u2", "a2", "u3"]);
      assert.deepStrictEqual(planFirst.contextMessages, [
        { id: "u1", role: "user", content: "Mulai ulang dari awal" },
      ]);
    }
  });

  test("18. planChatTruncation mode retry menghapus jawaban asisten target + kelanjutannya dan memakai prompt user sebelumnya", () => {
    const timeline = [
      { id: "u1", role: "user" as const, content: "Bikinkan jadwal belajar" },
      { id: "a1", role: "assistant" as const, content: "Jawaban versi 1" },
      { id: "u2", role: "user" as const, content: "Buat lebih ringkas" },
      { id: "a2", role: "assistant" as const, content: "Jawaban ringkas versi 1" },
    ];

    const retryFirst = planChatTruncation(timeline, "a1", "retry");
    assert.strictEqual(retryFirst.ok, true);
    if (retryFirst.ok) {
      assert.strictEqual(retryFirst.prompt, "Bikinkan jadwal belajar");
      assert.deepStrictEqual(retryFirst.deleteIds, ["a1", "u2", "a2"]);
      assert.deepStrictEqual(retryFirst.contextMessages, [
        { id: "u1", role: "user", content: "Bikinkan jadwal belajar" },
      ]);
    }

    const retryLast = planChatTruncation(timeline, "a2", "retry");
    assert.strictEqual(retryLast.ok, true);
    if (retryLast.ok) {
      assert.strictEqual(retryLast.prompt, "Buat lebih ringkas");
      assert.deepStrictEqual(retryLast.deleteIds, ["a2"]);
      assert.strictEqual(retryLast.contextMessages.length, 3);
    }
  });

  test("19. planChatTruncation menolak target tidak valid & wiring UI/API Edit & Retry lengkap", () => {
    const timeline = [
      { id: "a0", role: "assistant" as const, content: "Pesan yatim tanpa user" },
      { id: "u1", role: "user" as const, content: "Halo" },
      { id: "a1", role: "assistant" as const, content: "Hai!" },
    ];

    assert.deepStrictEqual(planChatTruncation(timeline, "missing-id", "edit", "X"), {
      ok: false,
      reason: "NOT_FOUND",
    });
    assert.deepStrictEqual(planChatTruncation(timeline, "a1", "edit", "X"), {
      ok: false,
      reason: "INVALID_ROLE",
    });
    assert.deepStrictEqual(planChatTruncation(timeline, "u1", "retry"), {
      ok: false,
      reason: "INVALID_ROLE",
    });
    assert.deepStrictEqual(planChatTruncation(timeline, "a0", "retry"), {
      ok: false,
      reason: "MISSING_PRECEDING_USER",
    });

    const componentPath = path.join(process.cwd(), "src/components/analytics/StudyCoachChat.tsx");
    const routePath = path.join(process.cwd(), "src/app/api/study-coach/route.ts");
    const componentSource = fs.readFileSync(componentPath, "utf8");
    const routeSource = fs.readFileSync(routePath, "utf8");

    assert.ok(componentSource.includes("generateClientUuid"));
    assert.ok(componentSource.includes("handleStartEdit"));
    assert.ok(componentSource.includes("handleSubmitEdit"));
    assert.ok(componentSource.includes("handleRetryAnswer"));
    assert.ok(componentSource.includes("Coba lagi"));
    assert.ok(routeSource.includes("previewChatActionTarget"));
    assert.ok(routeSource.includes("applyChatEditOrRetryInDb"));
    assert.ok(routeSource.includes("validAssistantMsgId"));
  });

  test("20. SafeMarkdown menjaga tautan internal (/home/...) di tab yang sama tanpa target _blank, sedangkan link eksternal tetap _blank", () => {
    const md =
      "Coba [Ruang Napas](/home/breathing) atau [Ruang Fokus](/home/focus), atau baca [Docs](https://example.com).";
    const html = renderToStaticMarkup(React.createElement(SafeMarkdown, { content: md }));

    assert.ok(html.includes('href="/home/breathing"'));
    assert.ok(html.includes('href="/home/focus"'));
    assert.ok(!html.includes('href="/home/breathing" target="_blank"'));
    assert.ok(!html.includes('href="/home/focus" target="_blank"'));
    assert.ok(html.includes('href="https://example.com" target="_blank"'));
  });
});
