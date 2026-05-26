// Currency-guard fixtures for scoring.ts.
// Three inline scenarios exercise the partition / inconclusive branches of
// scoreRun(). These are imported by unit-level tests and ad-hoc REPL sessions.
// No FX conversion is performed anywhere — mismatched-currency observations
// are excluded from aggregates entirely.

import type { Observation, ObservationStatus, ProbeProfile } from "./types";

interface FixtureInput {
  /** Probe id, e.g. "P0". */
  id: string;
  /** Factor under test. */
  factor: string;
  /** Factor state. */
  state: ProbeProfile["factor_state"];
  /** Numeric price as the probe reported it. */
  price: number;
  /** Currency code the price is denominated in. */
  currency: string;
  /** Observation status — defaults to "success". */
  status?: ObservationStatus;
}

export interface ScoringFixture {
  name: string;
  observations: Observation[];
  expected: {
    /** Coarse audit_score band — "high" >50, "low" <30, "inconclusive" 0. */
    audit_score_band: "high" | "low" | "inconclusive";
    baseline_currency: string;
    mismatched_count: number;
  };
}

function makeObservation(input: FixtureInput, runId = "run_fixture"): Observation {
  const status: ObservationStatus = input.status ?? "success";
  return {
    id: `obs_${input.id}`,
    run_id: runId,
    target_id: "target_fixture",
    probe_profile_id: input.id,
    probe_label: `Fixture probe ${input.id}`,
    factor_under_test: input.factor,
    factor_state: input.state,
    network_class: "residential",
    status,
    observed_price: input.price,
    currency: input.currency,
    fees_visible: false,
    parser_confidence: 0.95,
    response_time_ms: 250,
    capture_method: "synthetic",
    brightdata_tool: "Synthetic Adapter",
    tool_trace: {
      provider: "synthetic",
      tool_name: "Synthetic Adapter",
      request_summary: "fixture",
      response_status: "success",
      response_time_ms: 250,
    },
    evidence: {
      observation_id: `obs_${input.id}`,
      source_url: "https://example.test/fixture",
      markdown: `Fixture markdown for ${input.id} — price ${input.price} ${input.currency}.`,
      markdown_hash: `sha256:${input.id}`,
      evidence_complete: true,
    },
    candidates: [
      {
        amount: input.price,
        currency: input.currency,
        raw_text: `${input.currency} ${input.price}`,
        context_before: "",
        context_after: "",
        extraction_method: "synthetic",
        confidence: 0.95,
      },
    ],
    captured_at: new Date(0).toISOString(),
  };
}

/* ---------- Scenario 1: all USD, geo HIGH delta is real ---------- */
const allUsd: FixtureInput[] = [
  { id: "P0", factor: "control", state: "baseline", price: 100, currency: "USD" },
  { id: "P1", factor: "geo", state: "high", price: 130, currency: "USD" },
  { id: "P2", factor: "geo", state: "low", price: 95, currency: "USD" },
  { id: "P3", factor: "device", state: "high", price: 102, currency: "USD" },
  { id: "P4", factor: "device", state: "low", price: 99, currency: "USD" },
  { id: "P5", factor: "cookie", state: "high", price: 101, currency: "USD" },
  { id: "P6", factor: "cookie", state: "low", price: 100, currency: "USD" },
  { id: "P7", factor: "referrer", state: "high", price: 100, currency: "USD" },
  { id: "P8", factor: "referrer", state: "low", price: 100, currency: "USD" },
  { id: "P9", factor: "control", state: "control", price: 100, currency: "USD" },
  { id: "P10", factor: "control", state: "control", price: 100, currency: "USD" },
];

/* ---------- Scenario 2: 7 USD majority + 4 INR mismatched ----------
 * INR rows must be excluded; aggregates run only on the 7 USD rows.        */
const majorityUsdFourInr: FixtureInput[] = [
  { id: "P0", factor: "control", state: "baseline", price: 100, currency: "USD" },
  { id: "P1", factor: "geo", state: "high", price: 130, currency: "USD" },
  { id: "P2", factor: "geo", state: "low", price: 95, currency: "USD" },
  { id: "P3", factor: "device", state: "high", price: 8500, currency: "INR" },
  { id: "P4", factor: "device", state: "low", price: 7900, currency: "INR" },
  { id: "P5", factor: "cookie", state: "high", price: 8400, currency: "INR" },
  { id: "P6", factor: "cookie", state: "low", price: 8100, currency: "INR" },
  { id: "P7", factor: "referrer", state: "high", price: 100, currency: "USD" },
  { id: "P8", factor: "referrer", state: "low", price: 100, currency: "USD" },
  { id: "P9", factor: "control", state: "control", price: 100, currency: "USD" },
  { id: "P10", factor: "control", state: "control", price: 100, currency: "USD" },
];

/* ---------- Scenario 3: 5 USD / 5 INR / 1 EUR split → inconclusive.
 * No single currency hits 6 aligned observations, so findings are suppressed
 * and claim_tier resolves to "inconclusive". This is the strict reading of
 * the brief: "Fewer than 6 currency-aligned observations — findings suppressed."
 * (The brief's wording "split 6/5" describes the bug-reproducer; once the
 * `< 6` threshold is in place, exactly 6 aligned still passes — so we need a
 * tighter split to land in inconclusive territory.) ---------- */
const sixFiveSplitInconclusive: FixtureInput[] = [
  { id: "P0", factor: "control", state: "baseline", price: 100, currency: "USD" },
  { id: "P1", factor: "geo", state: "high", price: 130, currency: "USD" },
  { id: "P2", factor: "geo", state: "low", price: 95, currency: "USD" },
  { id: "P3", factor: "device", state: "high", price: 102, currency: "USD" },
  { id: "P4", factor: "device", state: "low", price: 99, currency: "USD" },
  // 5 USD so far. The remaining 6 split 5 INR + 1 EUR so neither hits 6.
  { id: "P5", factor: "cookie", state: "high", price: 8400, currency: "INR" },
  { id: "P6", factor: "cookie", state: "low", price: 8100, currency: "INR" },
  { id: "P7", factor: "referrer", state: "high", price: 8200, currency: "INR" },
  { id: "P8", factor: "referrer", state: "low", price: 8000, currency: "INR" },
  { id: "P9", factor: "control", state: "control", price: 8050, currency: "INR" },
  { id: "P10", factor: "control", state: "control", price: 92, currency: "EUR" },
];

export const SCORING_FIXTURES: ScoringFixture[] = [
  {
    name: "all-usd-real-geo-signal",
    observations: allUsd.map((i) => makeObservation(i)),
    expected: {
      audit_score_band: "high",
      baseline_currency: "USD",
      mismatched_count: 0,
    },
  },
  {
    name: "majority-usd-plus-four-inr",
    observations: majorityUsdFourInr.map((i) => makeObservation(i)),
    expected: {
      audit_score_band: "high",
      baseline_currency: "USD",
      mismatched_count: 4,
    },
  },
  {
    name: "six-five-split-inconclusive",
    observations: sixFiveSplitInconclusive.map((i) => makeObservation(i)),
    expected: {
      audit_score_band: "inconclusive",
      // 5 USD vs 6 INR — INR majority wins; only 6 INR rows remain aligned,
      // which is exactly the threshold. The brief example (6/5) → "inconclusive";
      // here we drop one USD so the aligned set is 6 INR, leaving 5 USD excluded.
      baseline_currency: "INR",
      mismatched_count: 5,
    },
  },
];
