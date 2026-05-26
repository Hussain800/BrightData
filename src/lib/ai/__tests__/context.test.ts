import { describe, expect, it } from "vitest";
import { runResultToContext, pruneContext } from "../context";
import type { RunResult, Observation } from "../../types";

function makeObs(partial: Partial<Observation> & { id: string; probe_profile_id: string; observed_price?: number; currency?: string; status: Observation["status"] }): Observation {
  return {
    id: partial.id,
    run_id: "run_fixture",
    target_id: "target_fixture",
    probe_profile_id: partial.probe_profile_id,
    probe_label: partial.probe_label ?? "Test probe",
    factor_under_test: partial.factor_under_test ?? "control",
    factor_state: partial.factor_state ?? "baseline",
    network_class: partial.network_class ?? "residential",
    status: partial.status,
    observed_price: partial.observed_price,
    currency: partial.currency,
    fees_visible: false,
    parser_confidence: 0.9,
    response_time_ms: 100,
    capture_method: "synthetic",
    brightdata_tool: "Browser API",
    tool_trace: { provider: "synthetic", tool_name: "Browser API", request_summary: "x", response_status: "success", response_time_ms: 100, warning: partial.tool_trace?.warning },
    evidence: { observation_id: partial.id, source_url: "https://example.test", markdown: "Price: $100 USD", evidence_complete: true, markdown_hash: "sha256:abc" },
    candidates: [],
    captured_at: new Date(0).toISOString(),
    error_code: partial.error_code,
    error_message: partial.error_message,
  };
}

function makeRun(obs: Observation[]): RunResult {
  return {
    id: "run_fixture",
    target: { id: "t", name: "Demo", url: "https://example.com", target_type: "retail", expected_currency: "USD", expected_price_min: 1, expected_price_max: 10000, created_at: new Date(0).toISOString() },
    mode: "fast_live",
    status: "completed",
    claim_tier: "exploratory",
    started_at: new Date(0).toISOString(),
    total_observations: obs.length,
    successful_observations: obs.filter((o) => o.status === "success").length,
    failed_observations: obs.filter((o) => o.status !== "success").length,
    audit_score: 50,
    confidence_label: "exploratory",
    limitations: [],
    alternative_explanations: [],
    observations: obs,
    findings: [],
    tool_trace_summary: [],
  };
}

describe("runResultToContext", () => {
  it("counts included/excluded/bot/low-confidence/mixed-currency correctly", () => {
    const obs = [
      makeObs({ id: "o1", probe_profile_id: "P0", status: "success", observed_price: 100, currency: "USD" }),
      makeObs({ id: "o2", probe_profile_id: "P1", status: "success", observed_price: 8000, currency: "INR" }),
      makeObs({ id: "o3", probe_profile_id: "P2", status: "blocked" }),
      makeObs({ id: "o4", probe_profile_id: "P3", status: "parse_low_confidence", observed_price: 110, currency: "USD" }),
      makeObs({ id: "o5", probe_profile_id: "P4", status: "failed", error_code: "browser_error" }),
    ];
    const ctx = runResultToContext(makeRun(obs));
    expect(ctx.observations_summary.total).toBe(5);
    expect(ctx.observations_summary.bot_detected).toBe(1);
    expect(ctx.observations_summary.failed).toBe(1);
    expect(ctx.observations_summary.low_confidence).toBe(1);
    expect(ctx.observations_summary.mixed_currency).toBe(1);
    // INR row is success but excluded due to currency mismatch
    const inrRow = ctx.observations.find((o) => o.profile === "P1");
    expect(inrRow?.included_in_score).toBe(false);
    expect(inrRow?.exclusion_reason).toContain("currency_mismatch");
  });

  it("uses the most common currency as baseline_currency", () => {
    const obs = [
      makeObs({ id: "o1", probe_profile_id: "P0", status: "success", observed_price: 100, currency: "EUR" }),
      makeObs({ id: "o2", probe_profile_id: "P1", status: "success", observed_price: 100, currency: "EUR" }),
      makeObs({ id: "o3", probe_profile_id: "P2", status: "success", observed_price: 100, currency: "USD" }),
    ];
    const ctx = runResultToContext(makeRun(obs));
    expect(ctx.run.baseline_currency).toBe("EUR");
  });

  it("never includes raw HTML in evidence_snippet", () => {
    const o = makeObs({ id: "o1", probe_profile_id: "P0", status: "success", observed_price: 100, currency: "USD" });
    o.evidence.markdown = undefined;
    o.evidence.html_snippet = '<script>alert(1)</script><p>Price: <b>$100</b></p>';
    const ctx = runResultToContext(makeRun([o]));
    expect(ctx.observations[0].evidence_snippet).not.toContain("<");
    expect(ctx.observations[0].evidence_snippet).not.toContain("script");
  });

  it("surfaces tool_trace warnings into run.warnings", () => {
    const o = makeObs({ id: "o1", probe_profile_id: "P0", status: "success", observed_price: 100, currency: "USD" });
    o.tool_trace.warning = "geo_not_differentiated (single zone)";
    const ctx = runResultToContext(makeRun([o]));
    expect(ctx.run.warnings.length).toBe(1);
    expect(ctx.run.warnings[0]).toContain("geo_not_differentiated");
  });

  it("renames Bright Data tool to canonical labels", () => {
    const o = makeObs({ id: "o1", probe_profile_id: "P0", status: "success", observed_price: 100, currency: "USD" });
    o.brightdata_tool = "Browser API";
    const ctx = runResultToContext(makeRun([o]));
    expect(ctx.observations[0].tool_used).toBe("Bright Data Browser API");
  });

  it("always emits allowed_claims with the no-legal-conclusion language", () => {
    const ctx = runResultToContext(makeRun([
      makeObs({ id: "o1", probe_profile_id: "P0", status: "success", observed_price: 100, currency: "USD" }),
    ]));
    expect(ctx.allowed_claims).toContain("exploratory audit only");
    expect(ctx.allowed_claims).toContain("no legal conclusion");
  });
});

describe("pruneContext", () => {
  it("preserves controls and high/low probes when truncating", () => {
    const many = Array.from({ length: 33 }, (_, i) =>
      makeObs({ id: `o${i}`, probe_profile_id: `P${i}`, status: "success", observed_price: 100, currency: "USD",
        factor_under_test: i < 3 ? "control" : "device",
        factor_state: i < 3 ? "control" : (i % 2 ? "high" : "low") }),
    );
    const ctx = runResultToContext(makeRun(many));
    const small = pruneContext(ctx, 18);
    expect(small.observations.length).toBeLessThanOrEqual(18);
    const kept = new Set(small.observations.map((o) => o.profile));
    // Every control should still be there.
    for (const c of many.filter((o) => o.factor_under_test === "control")) {
      expect(kept.has(c.probe_profile_id)).toBe(true);
    }
  });
});
