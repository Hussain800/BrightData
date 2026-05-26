// Build the structured context object the JACOBI Audit Copilot receives.
// Shape is locked by the user spec — schema-stable so the system prompt
// can rely on the field names.

import { getRun } from "../store";
import { sanitizeText } from "../sanitize";
import type { Observation, RunResult } from "../types";

export interface JacobiChatContext {
  app: "JACOBI";
  mode: "synthetic" | "cached" | "live";
  target: {
    url: string;
    label: string;
    target_type: string;
  };
  run: {
    id: string;
    status: string;
    created_at: string;
    baseline_currency: string;
    warnings: string[];
    limitations: string[];
  };
  observations_summary: {
    total: number;
    included: number;
    excluded: number;
    bot_detected: number;
    low_confidence: number;
    mixed_currency: number;
    failed: number;
    timeout: number;
  };
  observations: Array<{
    id: string;
    profile: string;
    factor: string;
    factor_state: string;
    network_class: string;
    tool_used: string;
    status: string;
    observed_price: number | null;
    currency: string | null;
    confidence: number | null;
    included_in_score: boolean;
    exclusion_reason: string | null;
    evidence_snippet: string;
    source_url: string;
    timestamp: string;
    hash: string;
  }>;
  findings: {
    price_differential_index: number | null;
    price_differential_pct: number | null;
    audit_score: number | null;
    label: string;
    factor_sensitivities: Array<{
      factor: string;
      delta_abs: number;
      delta_pct: number;
      audit_score: number;
      label: string;
    }>;
    score_breakdown: {
      // Best-effort: scoring engine emits per-factor effect/persistence/specificity/evidence.
      // We surface the strongest finding's components so the model can explain "why is the score X".
      effect: number;
      persistence: number;
      specificity: number;
      evidence_completeness: number;
    };
  };
  case_file_summary: string;
  allowed_claims: string[];
}

const ALLOWED_CLAIMS = [
  "exploratory audit only",
  "no legal conclusion",
  "evidence-backed observed differential only",
  "uniform pricing observed",
  "inconclusive — insufficient evidence",
  "mixed-currency observations excluded",
  "geo factor null variable when WS not templated",
  "network class null variable when class zones not configured",
];

/** Build the context object from a stored run. Returns null when the run id
 *  isn't found — caller (route) renders a "no active run" reply. */
export async function buildJacobiChatContext(runId: string | null | undefined): Promise<JacobiChatContext | null> {
  if (!runId) return null;
  const run = await getRun(runId);
  if (!run) return null;
  return runResultToContext(run);
}

/** Pure conversion — exported so tests can drive it without the store. */
export function runResultToContext(run: RunResult): JacobiChatContext {
  const mode: JacobiChatContext["mode"] =
    run.mode === "synthetic" ? "synthetic" :
    run.mode === "cached" ? "cached" : "live";

  // Partition observations by status / inclusion. Scoring excludes anything
  // not in {success, parse_low_confidence}, and currency guard excludes mixed.
  const baselineCurrency = inferBaselineCurrency(run);
  const summary = {
    total: run.observations.length,
    included: 0,
    excluded: 0,
    bot_detected: 0,
    low_confidence: 0,
    mixed_currency: 0,
    failed: 0,
    timeout: 0,
  };

  const observations = run.observations.map((o) => {
    const includedInScore = o.status === "success";
    const isMixedCurrency = o.currency && baselineCurrency && o.currency !== baselineCurrency;
    let exclusionReason: string | null = null;
    if (o.status === "blocked") { summary.bot_detected += 1; exclusionReason = "bot_detected"; }
    if (o.status === "failed") { summary.failed += 1; exclusionReason = exclusionReason || (o.error_code || "failed"); }
    if (o.status === "timeout") { summary.timeout += 1; exclusionReason = exclusionReason || "timeout"; }
    if (o.status === "parse_low_confidence") { summary.low_confidence += 1; }
    if (isMixedCurrency) { summary.mixed_currency += 1; if (!exclusionReason) exclusionReason = `currency_mismatch (${o.currency} != ${baselineCurrency})`; }
    if (includedInScore && !isMixedCurrency) summary.included += 1; else summary.excluded += 1;

    // Tool label — explicit per user spec.
    const toolMap: Record<string, string> = {
      "Bright Data MCP":   "Bright Data MCP",
      "Browser API":       "Bright Data Browser API",
      "SERP API":          "Bright Data SERP API",
      "Web Unlocker":      "Bright Data Web Unlocker (mock)",
      "Synthetic Adapter": "Synthetic",
      "Cached Snapshot":   "Cached",
      "Mock Adapter":      "Mock",
      "Web Scraper API":   "Bright Data Web Scraper API",
    };

    // Evidence snippet — short, sanitised, never raw HTML.
    const rawSnippet = o.evidence?.markdown || stripHtml(o.evidence?.html_snippet || "");
    const snippet = sanitizeText(rawSnippet.slice(0, 240)) || "";

    return {
      id: o.id,
      profile: o.probe_profile_id,
      factor: o.factor_under_test,
      factor_state: o.factor_state,
      network_class: o.network_class,
      tool_used: toolMap[o.brightdata_tool] || o.brightdata_tool,
      status: o.status,
      observed_price: o.observed_price ?? null,
      currency: o.currency ?? null,
      confidence: typeof o.parser_confidence === "number" ? Math.round(o.parser_confidence * 100) / 100 : null,
      included_in_score: includedInScore && !isMixedCurrency,
      exclusion_reason: exclusionReason,
      evidence_snippet: snippet,
      source_url: o.evidence?.source_url || "",
      timestamp: o.captured_at,
      hash: o.evidence?.markdown_hash || o.evidence?.html_hash || "",
    };
  });

  // Aggregate warnings from tool traces — geo / network / antibot advisories.
  const warningsSet = new Set<string>();
  for (const o of run.observations) {
    if (o.tool_trace?.warning) warningsSet.add(o.tool_trace.warning);
  }
  const warnings = Array.from(warningsSet);

  // Strongest finding drives the score_breakdown surfacing.
  const strongest = [...run.findings].sort((a, b) => Math.abs(b.delta_pct) - Math.abs(a.delta_pct))[0];

  return {
    app: "JACOBI",
    mode,
    target: {
      url: run.target.url,
      label: run.target.name,
      target_type: run.target.target_type,
    },
    run: {
      id: run.id,
      status: run.status,
      created_at: run.started_at,
      baseline_currency: baselineCurrency,
      warnings,
      limitations: run.limitations,
    },
    observations_summary: summary,
    observations,
    findings: {
      price_differential_index: run.price_differential_index ?? null,
      price_differential_pct: run.price_differential_pct ?? null,
      audit_score: run.audit_score ?? null,
      label: run.confidence_label,
      factor_sensitivities: run.findings.map((f) => ({
        factor: f.factor,
        delta_abs: f.delta_abs,
        delta_pct: f.delta_pct,
        audit_score: f.audit_score,
        label: f.confidence_label,
      })),
      score_breakdown: {
        effect: strongest?.effect_score ?? 0,
        persistence: strongest?.persistence_score ?? 0,
        specificity: strongest?.specificity_score ?? 0,
        evidence_completeness: strongest?.evidence_score ?? 0,
      },
    },
    case_file_summary: buildCaseFileSummary(run),
    allowed_claims: ALLOWED_CLAIMS,
  };
}

function inferBaselineCurrency(run: RunResult): string {
  const counts = new Map<string, number>();
  for (const o of run.observations) {
    if (o.status !== "success" || !o.currency) continue;
    counts.set(o.currency, (counts.get(o.currency) ?? 0) + 1);
  }
  if (counts.size === 0) return run.target.expected_currency;
  const entries = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    if (a[0] === run.target.expected_currency) return -1;
    if (b[0] === run.target.expected_currency) return 1;
    return a[0].localeCompare(b[0]);
  });
  return entries[0][0];
}

function buildCaseFileSummary(run: RunResult): string {
  const cur = run.target.expected_currency;
  const pdi = run.price_differential_index !== undefined ? `${cur} ${run.price_differential_index}` : "—";
  const pct = run.price_differential_pct !== undefined ? (run.price_differential_pct * 100).toFixed(1) + "%" : "—";
  return `${run.target.name} · mode=${run.mode} · ${run.successful_observations}/${run.total_observations} probes ok · PDI ${pdi} (${pct}) · audit_score ${run.audit_score ?? "—"}/100 · ${run.confidence_label}`;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Internal tools the chatbot route exposes. The current architecture serves
 *  the entire context inline (no tool-calling round-trip), but exposing these
 *  helpers means the chatbot route or a future tool-calling provider can
 *  fetch focused slices on demand without re-running the context builder. */
export const internalTools = {
  async get_current_run(runId: string | null | undefined): Promise<JacobiChatContext | null> {
    return buildJacobiChatContext(runId);
  },
  async get_observation(runId: string, observationId: string): Promise<JacobiChatContext["observations"][number] | null> {
    const ctx = await buildJacobiChatContext(runId);
    if (!ctx) return null;
    return ctx.observations.find((o) => o.id === observationId) ?? null;
  },
  async get_case_file(runId: string): Promise<string | null> {
    const ctx = await buildJacobiChatContext(runId);
    return ctx?.case_file_summary ?? null;
  },
  async explain_score(runId: string): Promise<JacobiChatContext["findings"] | null> {
    const ctx = await buildJacobiChatContext(runId);
    return ctx?.findings ?? null;
  },
  async list_warnings(runId: string): Promise<{ warnings: string[]; limitations: string[] } | null> {
    const ctx = await buildJacobiChatContext(runId);
    if (!ctx) return null;
    return { warnings: ctx.run.warnings, limitations: ctx.run.limitations };
  },
};

/** Observation pruner — keeps the context small. When a run has 33+ probes
 *  (audit-grade mode), we'd blow the input-token budget. Truncate observations
 *  beyond `limit`, preserving controls and high-state probes preferentially. */
export function pruneContext(ctx: JacobiChatContext, limit = 18): JacobiChatContext {
  if (ctx.observations.length <= limit) return ctx;
  // Priority: keep all controls + all probes whose factor_state ∈ {high, low}.
  const priority = ctx.observations.filter((o) => o.factor === "control" || o.factor_state === "high" || o.factor_state === "low");
  const rest = ctx.observations.filter((o) => !priority.includes(o));
  const kept = [...priority.slice(0, limit), ...rest.slice(0, Math.max(0, limit - priority.length))].slice(0, limit);
  return { ...ctx, observations: kept };
}

/** Pseudo-Observation type-only re-export so tests can construct fixtures
 *  without depending on the full Observation shape. */
export type { Observation };
