// Audit scoring engine. Conservative, exploratory. PRD §12.
// Never labels a result as legal discrimination.

import type { ClaimTier, Finding, Observation, RunMode } from "./types";
import { FACTORS } from "./probe-profiles";
import { clamp, mean, median, round, stdev } from "./utils";

export interface RunScoreSummary {
  control_baseline_price?: number;
  control_stability?: number; // 0..1 — higher = more stable controls
  price_min?: number;
  price_max?: number;
  price_median?: number;
  price_differential_index?: number;
  price_differential_pct?: number;
  audit_score?: number;
  confidence_label: string;
  claim_tier: ClaimTier;
  findings: Finding[];
  limitations: string[];
  alternative_explanations: string[];
  /**
   * Resolved baseline currency used for all numeric aggregates in this run.
   * Observations whose `currency` did not match are excluded from aggregates
   * and reported under `limitations`.
   *
   * TODO(orchestrator): the scheduler should propagate this onto
   * `run.target.expected_currency` (or a new `RunResult.currency` field)
   * so downstream renderers stop assuming the target's nominal currency.
   * scoreRun does not mutate the input run.
   */
  currency_used?: string;
}

const DEFAULT_ALT_EXPLANATIONS = [
  "Inventory changed during the run.",
  "Taxes, fees, or shipping were computed differently across identities.",
  "Currency conversion or locale formatting differed.",
  "Cache layer or CDN edge served different content.",
  "A/B test assignment differed for the tested identities.",
  "Parser selected the wrong candidate price.",
  "Target page content changed between captures.",
  "The website detected automation and altered the response.",
  "Geo-specific legal, shipping, or availability constraints applied.",
  "Membership, loyalty, or login state differed.",
];

/**
 * Pick the baseline currency for a run by taking the mode of non-null
 * `currency` values across successful observations.
 *
 * Tie-break order (stable):
 *   1. higher frequency wins
 *   2. matches `target_expected_currency` if provided
 *   3. alphabetical
 *
 * Falls back to `target_expected_currency` (or "USD") when no successful
 * observation carries a currency.
 */
function resolveBaselineCurrency(
  successful: Observation[],
  target_expected_currency?: string,
): string {
  const counts = new Map<string, number>();
  for (const o of successful) {
    const c = o.currency;
    if (!c) continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  if (counts.size === 0) return target_expected_currency ?? "USD";

  const entries = Array.from(counts.entries());
  entries.sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    if (target_expected_currency) {
      if (a[0] === target_expected_currency) return -1;
      if (b[0] === target_expected_currency) return 1;
    }
    return a[0].localeCompare(b[0]);
  });
  return entries[0][0];
}

export function scoreRun(
  observations: Observation[],
  mode: RunMode,
  target_expected_currency?: string,
): RunScoreSummary {
  const successfulAll = observations.filter(
    (o) => o.status === "success" && typeof o.observed_price === "number",
  );

  // Resolve baseline currency from successful observations, then partition.
  const baseline_currency = resolveBaselineCurrency(successfulAll, target_expected_currency);
  const aligned = successfulAll.filter((o) => (o.currency ?? baseline_currency) === baseline_currency);
  const mismatched = successfulAll.filter((o) => (o.currency ?? baseline_currency) !== baseline_currency);

  // Aggregates use ONLY currency-aligned observations. Mixing currencies in a
  // mean/median produces nonsense numbers labelled with whichever currency the
  // renderer happened to pick (the bug this guard exists to prevent).
  const successful = aligned;
  const controls = successful.filter((o) => o.factor_under_test === "control");
  const controlPrices = controls.map((o) => o.observed_price as number);
  const allPrices = successful.map((o) => o.observed_price as number);

  const limitations: string[] = [];
  if (mismatched.length > 0) {
    const ids = mismatched.map((o) => o.probe_profile_id).join(", ");
    limitations.push(
      `${mismatched.length} probe(s) excluded due to currency mismatch with baseline ${baseline_currency} — affected probes: ${ids}`,
    );
  }

  const baseline = controlPrices.length > 0 ? median(controlPrices) : allPrices.length ? median(allPrices) : undefined;

  // Control stability: 1 - normalised stdev among controls, clipped to [0,1].
  let controlStability: number | undefined;
  if (controlPrices.length >= 2 && baseline && baseline > 0) {
    const sd = stdev(controlPrices);
    controlStability = clamp(1 - (sd / baseline) / 0.05, 0, 1); // ≥5% stdev → 0
  } else if (controlPrices.length < 2) {
    limitations.push("Fewer than 2 control observations — control stability not computed.");
  }

  if (successful.length === 0) {
    return {
      confidence_label: "inconclusive",
      claim_tier: "inconclusive",
      findings: [],
      limitations: [
        ...limitations,
        "No successful observations — cannot compute findings.",
      ],
      alternative_explanations: [],
      currency_used: baseline_currency,
    };
  }

  // Insufficient currency-aligned signal → suppress findings, mark inconclusive.
  if (successful.length < 6) {
    return {
      control_baseline_price: baseline,
      control_stability: controlStability,
      confidence_label: "inconclusive",
      claim_tier: "inconclusive",
      findings: [],
      limitations: [
        ...limitations,
        "Fewer than 6 currency-aligned observations — findings suppressed.",
      ],
      alternative_explanations: DEFAULT_ALT_EXPLANATIONS,
      currency_used: baseline_currency,
    };
  }

  // Success rate is reported against the full observation set so partial-failure
  // runs still surface, regardless of currency alignment.
  const successRate = successfulAll.length / Math.max(1, observations.length);
  if (successRate < 0.7) limitations.push(`Partial run: only ${Math.round(successRate * 100)}% of probes succeeded.`);

  const priceMin = Math.min(...allPrices);
  const priceMax = Math.max(...allPrices);
  const priceMedian = median(allPrices);
  const pdi = round(priceMax - priceMin);
  const pdiPct = baseline ? round(pdi / baseline, 4) : undefined;

  // Per-factor findings (uses high vs low/control medians).
  const findings: Finding[] = [];
  for (const factor of FACTORS) {
    const groupHigh = successful.filter((o) => o.factor_under_test === factor && o.factor_state === "high").map((o) => o.observed_price as number);
    const groupLow = successful.filter((o) => o.factor_under_test === factor && o.factor_state === "low").map((o) => o.observed_price as number);
    if (groupHigh.length === 0) continue; // no high observation for this factor

    const high_state_price = round(median(groupHigh));
    const low_state_price = groupLow.length > 0 ? round(median(groupLow)) : baseline;
    const baseline_price = baseline ?? high_state_price;

    const reference = low_state_price ?? baseline_price;
    const delta_abs = round(high_state_price - reference);
    const delta_pct = round(reference ? delta_abs / reference : 0, 4);

    const effect_score = clamp(Math.abs(delta_pct) / 0.10, 0, 1); // 10% delta = full effect score
    // Persistence: in Fast Mode there is only one replicate per group.
    // For controls and groupHigh together, count how many points agree in sign vs reference.
    const all = [...groupHigh, ...groupLow];
    const positives = all.filter((p) => Math.sign(p - reference) === Math.sign(delta_abs) && Math.abs((p - reference) / reference) >= 0.01).length;
    const persistence_score = all.length > 0 ? clamp(positives / all.length, 0, 1) : 0;

    const specificity_score = controlStability ?? 0.5;
    const evidence_score = evidenceCompleteness([...groupHigh.map((_, i) => successful.find((o) => o.factor_under_test === factor && o.factor_state === "high")!), ...groupLow.map((_, i) => successful.find((o) => o.factor_under_test === factor && o.factor_state === "low")!)]);

    const audit_score = round(
      100 *
        (0.4 * effect_score + 0.25 * persistence_score + 0.2 * specificity_score + 0.15 * evidence_score),
      1
    );

    const confidence_label = labelForFactor(effect_score, persistence_score, specificity_score, mode);

    findings.push({
      factor,
      baseline_price,
      high_state_price,
      low_state_price: low_state_price === baseline_price ? undefined : low_state_price,
      delta_abs,
      delta_pct,
      effect_score: round(effect_score, 2),
      persistence_score: round(persistence_score, 2),
      specificity_score: round(specificity_score, 2),
      evidence_score: round(evidence_score, 2),
      audit_score,
      confidence_label,
      currency: baseline_currency,
      alternative_explanations: DEFAULT_ALT_EXPLANATIONS,
    });
  }

  // Run-level audit score: weighted average of strongest finding + uniform fallback.
  let overallAuditScore = findings.length > 0
    ? round(mean(findings.map((f) => f.audit_score).slice().sort((a, b) => b - a).slice(0, Math.min(2, findings.length))), 1)
    : 0;

  // Uniform pricing handler — if all factor deltas are tiny, label as uniform
  // and gate the run-level score by effect strength so quality of measurement
  // cannot mask the absence of a finding.
  const maxAbsDelta = findings.length ? Math.max(...findings.map((f) => Math.abs(f.delta_pct))) : 0;
  if (maxAbsDelta < 0.01) {
    limitations.push("Observed price spread under 1% — treated as uniform pricing for this run.");
    overallAuditScore = round(maxAbsDelta * 100 * 5, 1); // 0% delta → 0; 1% delta → 5
  }

  const claim_tier: ClaimTier =
    mode === "synthetic" ? "synthetic" :
    successful.length >= 9 && (controlStability ?? 0) > 0.5 && overallAuditScore >= 51 ? "exploratory" :
    successful.length < 6 ? "inconclusive" :
    "exploratory";

  const confidence_label = runConfidenceLabel(overallAuditScore, controlStability, successful.length, mode);

  if (mode === "synthetic") limitations.push("Synthetic positive-control target — pipeline validation only, not a real-world finding.");
  if (controlStability !== undefined && controlStability < 0.5) limitations.push("Control prices varied — confidence downgraded.");
  if (mode === "fast_live" || mode === "audit_preview") limitations.push("Fast Mode is exploratory. Audit-grade evidence requires repeated replicate blocks.");

  return {
    control_baseline_price: baseline,
    control_stability: controlStability,
    price_min: round(priceMin),
    price_max: round(priceMax),
    price_median: round(priceMedian),
    price_differential_index: pdi,
    price_differential_pct: pdiPct,
    audit_score: overallAuditScore,
    confidence_label,
    claim_tier,
    findings,
    limitations,
    alternative_explanations: DEFAULT_ALT_EXPLANATIONS,
    currency_used: baseline_currency,
  };
}

function evidenceCompleteness(obs: Observation[]): number {
  if (obs.length === 0) return 0;
  let sum = 0;
  for (const o of obs) {
    let s = 0;
    if (o.evidence?.markdown || o.evidence?.html_snippet) s += 0.3;
    if (o.evidence?.markdown_hash || o.evidence?.html_hash) s += 0.2;
    if (typeof o.observed_price === "number") s += 0.2;
    if (o.tool_trace) s += 0.1;
    if (typeof o.parser_confidence === "number" && o.parser_confidence >= 0.7) s += 0.2;
    sum += Math.min(1, s);
  }
  return sum / obs.length;
}

function labelForFactor(effect: number, persistence: number, specificity: number, mode: RunMode): string {
  if (mode === "synthetic") return "synthetic positive control";
  if (effect < 0.05) return "uniform";
  if (effect < 0.15) return "weak signal";
  if (effect < 0.4 || specificity < 0.5) return "moderate signal";
  if (persistence >= 0.5 && specificity >= 0.5) return "strong exploratory signal";
  return "moderate signal";
}

function runConfidenceLabel(score: number, stab: number | undefined, n: number, mode: RunMode): string {
  if (mode === "synthetic") return "synthetic";
  if (n < 6) return "inconclusive";
  if ((stab ?? 0) < 0.4) return "low confidence";
  if (score >= 76) return "strong exploratory";
  if (score >= 51) return "exploratory";
  if (score >= 21) return "weak exploratory";
  return "uniform / weak";
}
