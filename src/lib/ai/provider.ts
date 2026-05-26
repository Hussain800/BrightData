// Provider abstraction for the JACOBI Audit Copilot.
//
// Supports Gemini (Google) and Groq (Llama). Operator chooses via env:
//   JACOBI_AI_PROVIDER=gemini  (default if GEMINI_API_KEY set)
//   JACOBI_AI_PROVIDER=groq    (default if GROQ_API_KEY set)
//   JACOBI_AI_PROVIDER=mock    (no LLM — returns a deterministic templated answer)
//
// Model override:
//   JACOBI_GEMINI_MODEL=gemini-2.5-flash  (default — best free-tier balance)
//   JACOBI_GROQ_MODEL=llama-3.3-70b-versatile
//
// All errors and HTTP bodies are run through src/lib/sanitize.ts before
// being returned to the caller, so no key or URL leaks into stored runs.

import { sanitizeText } from "../sanitize";
import { JACOBI_SYSTEM_PROMPT, buildUserMessage } from "./jacobi-system-prompt";

export type ProviderName = "gemini" | "groq" | "mock";

export interface ProviderStatus {
  active: ProviderName;
  model: string;
  configured: boolean;
  available_providers: ProviderName[];
}

export function pickProvider(): ProviderName {
  const forced = (process.env.JACOBI_AI_PROVIDER || "").trim().toLowerCase() as ProviderName;
  if (forced === "gemini" || forced === "groq" || forced === "mock") return forced;
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GROQ_API_KEY) return "groq";
  return "mock";
}

export function providerStatus(): ProviderStatus {
  const active = pickProvider();
  const model =
    active === "gemini" ? (process.env.JACOBI_GEMINI_MODEL || "gemini-2.5-flash") :
    active === "groq"   ? (process.env.JACOBI_GROQ_MODEL   || "llama-3.3-70b-versatile") :
    "mock-template";
  const available: ProviderName[] = ["mock"];
  if (process.env.GEMINI_API_KEY) available.unshift("gemini");
  if (process.env.GROQ_API_KEY) available.unshift("groq");
  return {
    active,
    model,
    configured: active === "mock" ? true : (active === "gemini" ? !!process.env.GEMINI_API_KEY : !!process.env.GROQ_API_KEY),
    available_providers: available,
  };
}

/**
 * Stream tokens for one user question against the JACOBI Audit Copilot.
 * The context object is serialised inside the user message; the system
 * prompt is sent as a separate role so it can be cached.
 */
export async function* streamChat(
  question: string,
  context: object,
  signal?: AbortSignal,
): AsyncGenerator<string, void, void> {
  const provider = pickProvider();
  if (provider === "gemini") {
    yield* streamGemini(question, context, signal);
    return;
  }
  if (provider === "groq") {
    yield* streamGroq(question, context, signal);
    return;
  }
  yield* streamMock(question, context);
}

// ─────────────────────────────────────────────────────────────────────────
// Gemini
// ─────────────────────────────────────────────────────────────────────────

async function* streamGemini(question: string, context: object, signal?: AbortSignal): AsyncGenerator<string, void, void> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    yield "Gemini is selected but GEMINI_API_KEY is not set. Add it to .env.local or set JACOBI_AI_PROVIDER=mock.";
    return;
  }
  const model = process.env.JACOBI_GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${key}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: buildUserMessage(question, context) }] }],
    systemInstruction: { parts: [{ text: JACOBI_SYSTEM_PROMPT }] },
    generationConfig: { temperature: 0.3, maxOutputTokens: 1200, candidateCount: 1 },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT",        threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_HATE_SPEECH",        threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",  threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT",  threshold: "BLOCK_ONLY_HIGH" },
    ],
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    yield* geminiErrorMessage(res);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      const t = line.trim();
      if (!t || !t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const json = JSON.parse(payload) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("");
        if (text) yield text;
      } catch { /* skip */ }
    }
  }
}

async function* geminiErrorMessage(res: Response): AsyncGenerator<string, void, void> {
  if (res.status === 429) {
    yield "Gemini quota exhausted. The free tier has very low daily limits — try again in a minute, switch to a smaller model via JACOBI_GEMINI_MODEL, or set JACOBI_AI_PROVIDER=groq if you have a Groq key.";
    return;
  }
  if (res.status === 401 || res.status === 403) {
    yield "Gemini auth rejected. Check GEMINI_API_KEY in .env.local — the Generative Language API must be enabled for your Google Cloud project.";
    return;
  }
  if (res.status === 404) {
    yield `Gemini model not found. Try setting JACOBI_GEMINI_MODEL to a model your key has access to (e.g. gemini-2.5-flash, gemini-2.5-flash-lite, gemini-2.5-pro).`;
    return;
  }
  const txt = sanitizeText(await res.text().catch(() => ""));
  yield `Gemini API error ${res.status}. ${(txt || "").slice(0, 200)}`;
}

// ─────────────────────────────────────────────────────────────────────────
// Groq — Llama via OpenAI-compatible chat API
// ─────────────────────────────────────────────────────────────────────────

async function* streamGroq(question: string, context: object, signal?: AbortSignal): AsyncGenerator<string, void, void> {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    yield "Groq is selected but GROQ_API_KEY is not set. Add it to .env.local or set JACOBI_AI_PROVIDER=mock.";
    return;
  }
  const model = process.env.JACOBI_GROQ_MODEL || "llama-3.3-70b-versatile";
  const url = "https://api.groq.com/openai/v1/chat/completions";

  const body = {
    model,
    stream: true,
    temperature: 0.3,
    max_tokens: 1200,
    messages: [
      { role: "system", content: JACOBI_SYSTEM_PROMPT },
      { role: "user", content: buildUserMessage(question, context) },
    ],
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    if (res.status === 429) { yield "Groq rate-limited — try again shortly."; return; }
    if (res.status === 401 || res.status === 403) { yield "Groq auth rejected. Check GROQ_API_KEY."; return; }
    const txt = sanitizeText(await res.text().catch(() => ""));
    yield `Groq API error ${res.status}. ${(txt || "").slice(0, 200)}`;
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      const t = line.trim();
      if (!t || !t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const json = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.delta?.content;
        if (text) yield text;
      } catch { /* skip */ }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Mock — deterministic, no network. Used in dev/demo without keys.
// ─────────────────────────────────────────────────────────────────────────

async function* streamMock(question: string, context: object): AsyncGenerator<string, void, void> {
  const q = question.toLowerCase();
  const ctx = context as { run?: { id?: string }; findings?: { audit_score?: number | null; label?: string }; observations_summary?: { included?: number; excluded?: number; mixed_currency?: number; bot_detected?: number }; mode?: string };
  const score = ctx.findings?.audit_score ?? "—";
  const label = ctx.findings?.label ?? "—";
  const inc = ctx.observations_summary?.included ?? 0;
  const exc = ctx.observations_summary?.excluded ?? 0;
  const mixed = ctx.observations_summary?.mixed_currency ?? 0;
  const blocked = ctx.observations_summary?.bot_detected ?? 0;
  const mode = ctx.mode ?? "demo";

  const lines = [
    "**Mock provider — no LLM key configured.**",
    "",
    `**Direct answer.** Run \`${ctx.run?.id ?? "?"}\` (mode: ${mode}) landed at audit_score ${score}/100 with confidence "${label}".`,
    `**Evidence.** ${inc} included observations, ${exc} excluded; ${blocked} bot-blocked, ${mixed} mixed-currency.`,
  ];
  if (q.includes("discrim") || q.includes("illegal") || q.includes("prove")) {
    lines.push("");
    lines.push("**Caveats.** JACOBI does not produce legal conclusions. The current evidence supports an *exploratory observed price differential* only — that is the entire claim. The Copilot will not characterise this run as anything beyond an exploratory signal.");
  }
  if (q.includes("geo")) {
    lines.push("");
    lines.push(`**Geo caveat.** If the run has \`geo_not_differentiated\` in warnings, geo-attributed differentials are noise.`);
  }
  if (q.includes("spread") || q.includes("huge") || q.includes("big")) {
    lines.push("");
    lines.push(`**Spread caveat.** Mixed-currency observations (${mixed}) are excluded from the spread; check the limitations field.`);
  }
  lines.push("");
  lines.push("**Next step.** Set `GEMINI_API_KEY` or `GROQ_API_KEY` in `.env.local` for real analyst commentary; or run `JACOBI_AI_PROVIDER=mock` deliberately to keep this offline mode.");

  for (const line of lines) {
    yield line + "\n";
    await new Promise((r) => setTimeout(r, 20)); // typewriter feel
  }
}
