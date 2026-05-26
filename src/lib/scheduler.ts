// Experiment scheduler: builds probes, runs them through the adapter, extracts
// price, scores findings, saves run. PRD §13.

import { selectAdapter } from "./adapters";
import type { CaptureAdapter } from "./adapters/base";
import { buildAuditPlan } from "./audit-mode";
import { extractPrice } from "./price-extractor";
import { buildOvatProfiles } from "./probe-profiles";
import { scoreRun } from "./scoring";
import { saveRun } from "./store";
import { priceSynthetic } from "./synthetic-target";
import { nowIso } from "./utils";
import { sha256, shortId } from "./utils-server";
import type {
  CaptureMethod,
  EvidenceArtifact,
  Observation,
  ObservationStatus,
  ProbeProfile,
  RunMode,
  RunResult,
  Target,
  ToolTrace,
} from "./types";

export interface CreateRunInput {
  target_url: string;
  target_name?: string;
  target_type?: Target["target_type"];
  mode: RunMode;
  use_brightdata?: boolean;
  expected_currency?: string;
  expected_price_min?: number;
  expected_price_max?: number;
  uniform_synthetic?: boolean; // negative control mode
  preferred_capture?: "mcp" | "unlocker" | "browser";
  simulate_partial_failure?: boolean;
  /** For mode="audit_preview": number of randomised replicate blocks (1–5; default 3). */
  audit_blocks?: number;
  /** Append the 3 network-class probes (datacenter, mobile_4g, mobile_5g) to
   *  the OVAT matrix, making it a 14-probe audit of how the target prices
   *  across Bright Data proxy network classes. */
  include_network?: boolean;
}

/** Run the full pipeline end-to-end and return a saved RunResult.
 * Probes execute in parallel — wall-clock bounded by the slowest probe, not
 * the sum of all probes. Use createAndRunStreaming() if the caller wants
 * per-observation progress events. */
export async function createAndRunExperiment(input: CreateRunInput): Promise<RunResult> {
  return createAndRunStreaming(input, () => {});
}

/** Like createAndRunExperiment, but invokes onObservation(obs) as each probe
 * completes (in arbitrary order). Probes still execute concurrently. */
export async function createAndRunStreaming(
  input: CreateRunInput,
  onObservation: (obs: Observation) => void,
): Promise<RunResult> {
  const run_id = shortId("run");
  const target = buildTarget(input);

  const adapter: CaptureAdapter = selectAdapter({
    mode: input.mode,
    preferred: input.preferred_capture,
    uniform_synthetic: input.uniform_synthetic,
  });

  const baseProfiles = buildOvatProfiles({
    capture_method: adapter.capture_method,
    include_network: !!input.include_network,
  });

  // Audit-Grade Mode expands the matrix into N randomised replicate blocks
  // with interleaved controls (PRD §10.4). Triggered by either:
  //   • mode === "audit_preview"  (uses default 3 blocks unless overridden), or
  //   • audit_blocks > 1 in any mode (lets you audit-replicate synthetic or live)
  // Fast Mode runs the base 11 once.
  const blocks = input.audit_blocks ?? (input.mode === "audit_preview" ? 3 : 1);
  let profiles: ProbeProfile[];
  if (blocks > 1) {
    const plan = buildAuditPlan(baseProfiles, { blocks });
    profiles = plan.blocks.flatMap((b) => b.profiles);
  } else {
    profiles = baseProfiles;
  }

  // Per-probe timeout: live Browser API targets can be slow. Cap at 25s so a
  // single hung probe doesn't drag the whole run beyond ~30s. Synthetic/mock
  // adapters finish in <200ms so the timeout has no effect there.
  const perProbeTimeoutMs = adapter.capture_method === "browser_api" ? 25_000 : 15_000;

  const observations = await Promise.all(
    profiles.map(async (profile, index) => {
      const obs = await runOneProbe({
        adapter,
        profile,
        target,
        run_id,
        index,
        simulate_partial_failure: !!input.simulate_partial_failure,
        timeout_ms: perProbeTimeoutMs,
      });
      try { onObservation(obs); } catch { /* never let UI callback poison the run */ }
      return obs;
    })
  );

  // Sort by probe id so downstream consumers see deterministic ordering.
  observations.sort((a, b) => a.probe_profile_id.localeCompare(b.probe_profile_id, undefined, { numeric: true }));

  return finaliseRun(run_id, target, observations, input.mode);
}

interface OneProbeArgs {
  adapter: CaptureAdapter;
  profile: ProbeProfile;
  target: Target;
  run_id: string;
  index: number;
  simulate_partial_failure: boolean;
  timeout_ms?: number;
}

async function runOneProbe(args: OneProbeArgs): Promise<Observation> {
  const { adapter, profile, target, run_id, index, simulate_partial_failure, timeout_ms } = args;
  const obs_id = shortId("obs");
  const startedIso = nowIso();

  // Optionally fail probe index 4 to simulate a bot wall / parse failure.
  if (simulate_partial_failure && index === 4) {
    const tool_trace: ToolTrace = {
      provider: "synthetic",
      tool_name: adapter.name,
      request_summary: `GET ${target.url} via ${adapter.name}`,
      response_status: "blocked",
      response_time_ms: 1842,
    };
    return blockedObservation(run_id, obs_id, target, profile, tool_trace, adapter.capture_method);
  }

  const capture = await adapter.capture({ url: target.url, profile, timeout_ms });
  const tool_trace: ToolTrace = {
    provider: capture.provider,
    tool_name: capture.tool_name,
    request_summary: `GET ${target.url} via ${capture.tool_name}`,
    response_status: capture.status,
    response_time_ms: capture.response_time_ms,
    bd_request_id: capture.bd_request_id,
    error: capture.error_message,
    routed_country: capture.routed_country,
    routed_network_class: capture.routed_network_class,
    warning: capture.geo_warning,
  };

  if (capture.status !== "success") {
    const status: ObservationStatus =
      capture.status === "blocked" ? "blocked" :
      capture.status === "timeout" ? "timeout" : "failed";

    return {
      id: obs_id,
      run_id,
      target_id: target.id,
      probe_profile_id: profile.id,
      probe_label: profile.label,
      factor_under_test: profile.factor_under_test,
      factor_state: profile.factor_state,
      network_class: profile.network_class,
      status,
      observed_price: undefined,
      currency: target.expected_currency,
      fees_visible: false,
      parser_confidence: undefined,
      response_time_ms: capture.response_time_ms,
      capture_method: adapter.capture_method,
      brightdata_tool: capture.tool_name,
      tool_trace,
      evidence: buildEvidenceArtifact(obs_id, capture, target),
      candidates: [],
      error_code: capture.error_code,
      error_message: capture.error_message,
      captured_at: nowIso(),
    };
  }

  // Synthetic adapter already provides exact price in raw_json — we still run
  // it through the extractor to demonstrate the extraction pipeline.
  const extract = extractPrice(
    {
      markdown: capture.markdown,
      html: capture.html,
      raw_json: capture.raw_json,
    },
    {
      expected_min: target.expected_price_min,
      expected_max: target.expected_price_max,
      expected_currency: target.expected_currency,
    }
  );

  const obs: Observation = {
    id: obs_id,
    run_id,
    target_id: target.id,
    probe_profile_id: profile.id,
    probe_label: profile.label,
    factor_under_test: profile.factor_under_test,
    factor_state: profile.factor_state,
    network_class: profile.network_class,
    status: extract.best ? (extract.confidence < 0.5 ? "parse_low_confidence" : "success") : "parse_low_confidence",
    observed_price: extract.best?.amount,
    currency: extract.best?.currency || target.expected_currency,
    fees_visible: false,
    parser_confidence: extract.confidence,
    response_time_ms: capture.response_time_ms,
    capture_method: adapter.capture_method,
    brightdata_tool: capture.tool_name,
    tool_trace,
    evidence: buildEvidenceArtifact(obs_id, capture, target),
    candidates: extract.candidates,
    error_code: extract.best ? undefined : "no_price_found",
    captured_at: nowIso(),
  };

  // Synthetic safety net — guarantee a price when in synthetic mode.
  if (!obs.observed_price && adapter.capture_method === "synthetic") {
    const synth = priceSynthetic(profile);
    obs.observed_price = synth.amount;
    obs.parser_confidence = 0.99;
    obs.status = "success";
    obs.error_code = undefined;
  }

  void startedIso;
  return obs;
}

function buildEvidenceArtifact(
  obs_id: string,
  capture: { markdown?: string; html?: string; screenshot_data_url?: string; raw_json?: Record<string, unknown>; url: string; final_url?: string },
  target: Target,
): EvidenceArtifact {
  return {
    observation_id: obs_id,
    screenshot_data_url: capture.screenshot_data_url || generatePlaceholderScreenshot(target.name, capture.url),
    markdown: capture.markdown,
    html_snippet: capture.html ? capture.html.slice(0, 4000) : undefined,
    raw_json: capture.raw_json,
    page_title: target.name,
    source_url: capture.url,
    final_url: capture.final_url,
    markdown_hash: capture.markdown ? sha256(capture.markdown) : undefined,
    html_hash: capture.html ? sha256(capture.html) : undefined,
    raw_json_hash: capture.raw_json ? sha256(JSON.stringify(capture.raw_json)) : undefined,
    screenshot_hash: capture.screenshot_data_url ? sha256(capture.screenshot_data_url) : undefined,
    evidence_complete: Boolean(capture.markdown || capture.html),
  };
}

function blockedObservation(run_id: string, obs_id: string, target: Target, profile: ProbeProfile, tool_trace: ToolTrace, capture_method: CaptureMethod): Observation {
  return {
    id: obs_id,
    run_id,
    target_id: target.id,
    probe_profile_id: profile.id,
    probe_label: profile.label,
    factor_under_test: profile.factor_under_test,
    factor_state: profile.factor_state,
    network_class: profile.network_class,
    status: "blocked",
    fees_visible: false,
    capture_method,
    brightdata_tool: tool_trace.tool_name,
    response_time_ms: tool_trace.response_time_ms,
    currency: target.expected_currency,
    parser_confidence: 0,
    tool_trace,
    evidence: {
      observation_id: obs_id,
      source_url: target.url,
      page_title: "Block / verification page",
      markdown: "_Target served a block / verification page for this probe. Evidence preserved._",
      evidence_complete: true,
      screenshot_data_url: generatePlaceholderScreenshot("BLOCKED", target.url, true),
    },
    candidates: [],
    error_code: "bot_wall",
    error_message: "Target returned a block / verification page.",
    captured_at: nowIso(),
  };
}

function buildTarget(input: CreateRunInput): Target {
  const id = shortId("target");
  const isSynthetic = input.mode === "synthetic" || input.target_url.startsWith("/synthetic");
  return {
    id,
    name: input.target_name ?? (isSynthetic ? "Aurora 14\" Travel Backpack — Demo SKU" : input.target_url),
    url: isSynthetic ? "/synthetic/product/demo" : input.target_url,
    domain: safeDomain(input.target_url),
    target_type: input.target_type ?? (isSynthetic ? "synthetic" : "retail"),
    expected_currency: input.expected_currency ?? "USD",
    expected_price_min: input.expected_price_min ?? 1,
    expected_price_max: input.expected_price_max ?? 10000,
    created_at: nowIso(),
  };
}

function safeDomain(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

/** Finalise: compute scoring, summaries, persist run. */
export async function finaliseRun(
  run_id: string,
  target: Target,
  observations: Observation[],
  mode: RunMode,
): Promise<RunResult> {
  const score = scoreRun(observations, mode, target.expected_currency);
  const successCount = observations.filter((o) => o.status === "success").length;
  const failedCount = observations.length - successCount;

  // Surface a single run-level limitation if no probes were actually routed
  // through different countries. Without this, the "geo factor" in the audit
  // is a null variable and findings about geography should not be trusted.
  const anyNotDifferentiated = observations.some(
    (o) => o.tool_trace?.warning?.startsWith("geo_not_differentiated"),
  );
  if (anyNotDifferentiated && !score.limitations.some((l) => /geo_not_differentiated|single-zone/i.test(l))) {
    score.limitations.push(
      "Bright Data WS URL has no {country} placeholder — every probe shared a single exit geography. The `geo` factor is a null variable in this run; treat any geo-attributed differential as noise.",
    );
  }

  const result: RunResult = {
    id: run_id,
    target,
    mode,
    status: failedCount === 0 ? "completed" : failedCount > observations.length * 0.3 ? "partial_failure" : "completed",
    claim_tier: score.claim_tier,
    started_at: nowIso(),
    finished_at: nowIso(),
    total_observations: observations.length,
    successful_observations: successCount,
    failed_observations: failedCount,
    control_stability: score.control_stability,
    control_baseline_price: score.control_baseline_price,
    price_min: score.price_min,
    price_max: score.price_max,
    price_median: score.price_median,
    price_differential_index: score.price_differential_index,
    price_differential_pct: score.price_differential_pct,
    audit_score: score.audit_score,
    confidence_label: score.confidence_label,
    limitations: score.limitations,
    alternative_explanations: score.alternative_explanations,
    observations,
    findings: score.findings,
    tool_trace_summary: summariseTraces(observations),
  };

  await saveRun(result);
  return result;
}

function summariseTraces(obs: Observation[]) {
  const map = new Map<string, { count: number; total_ms: number; ok: number }>();
  for (const o of obs) {
    const k = o.brightdata_tool;
    const cur = map.get(k) ?? { count: 0, total_ms: 0, ok: 0 };
    cur.count += 1;
    cur.total_ms += o.response_time_ms ?? 0;
    if (o.status === "success") cur.ok += 1;
    map.set(k, cur);
  }
  return Array.from(map.entries()).map(([tool_name, v]) => ({
    tool_name: tool_name as Observation["brightdata_tool"],
    count: v.count,
    avg_response_time_ms: Math.round(v.total_ms / Math.max(1, v.count)),
    success_rate: v.ok / Math.max(1, v.count),
  }));
}

/** Generate an SVG screenshot placeholder when no real screenshot exists. */
export function generatePlaceholderScreenshot(label: string, url: string, blocked = false): string {
  const safeLabel = (label || "Captured Page").slice(0, 60).replace(/[<>&]/g, "");
  const safeUrl = (url || "").slice(0, 80).replace(/[<>&]/g, "");
  const bg = blocked ? "#3b0d12" : "#0f141c";
  const accent = blocked ? "#ef4444" : "#22d3ee";
  const subtitle = blocked ? "Block / verification page captured" : "JACOBI evidence placeholder";
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <rect width="640" height="360" fill="${bg}"/>
  <rect x="0" y="0" width="640" height="40" fill="#0a0e14"/>
  <circle cx="22" cy="20" r="6" fill="#ef4444"/>
  <circle cx="42" cy="20" r="6" fill="#f59e0b"/>
  <circle cx="62" cy="20" r="6" fill="#10b981"/>
  <rect x="90" y="10" width="520" height="20" rx="6" fill="#131a24"/>
  <text x="100" y="25" font-family="ui-monospace, monospace" font-size="12" fill="#94a3b8">${safeUrl}</text>
  <rect x="40" y="80" width="560" height="40" rx="6" fill="#131a24"/>
  <text x="56" y="106" font-family="-apple-system, Inter, sans-serif" font-size="18" fill="${accent}" font-weight="700">${safeLabel}</text>
  <rect x="40" y="140" width="200" height="80" rx="6" fill="#1a2230"/>
  <text x="56" y="170" font-family="-apple-system, sans-serif" font-size="12" fill="#64748b">PRICE</text>
  <text x="56" y="200" font-family="ui-monospace, monospace" font-size="22" fill="#e5e7eb" font-weight="700">${blocked ? "—" : "$ ---.--"}</text>
  <rect x="260" y="140" width="340" height="80" rx="6" fill="#1a2230"/>
  <text x="276" y="170" font-family="-apple-system, sans-serif" font-size="12" fill="#64748b">DETAILS</text>
  <text x="276" y="195" font-family="-apple-system, sans-serif" font-size="13" fill="#cbd5e1">${subtitle}</text>
  <text x="40" y="320" font-family="-apple-system, sans-serif" font-size="11" fill="#64748b">JACOBI · evidence preserved · public web only</text>
</svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64");
}
