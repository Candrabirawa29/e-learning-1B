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
  DEFAULT_AI_PARTNER_CONFIG,
} from "../src/lib/analytics/ai-persona";
import {
  getConfiguredProviders,
  parseOpenAiSseLine,
  runWithProviderFallback,
  toGeminiToolDeclarations,
  toOpenAiTools,
} from "../src/lib/analytics/ai-providers";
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
});
