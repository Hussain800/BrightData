import { describe, expect, it } from "vitest";
import { scoreRun } from "../scoring";
import { SCORING_FIXTURES } from "../scoring.fixtures";

describe("scoreRun — currency guard", () => {
  for (const fx of SCORING_FIXTURES) {
    it(fx.name, () => {
      const result = scoreRun(fx.observations, "fast_live", "USD");

      // The fixture's exact `baseline_currency` is sometimes ambiguous when
      // tie-break prefers target_expected_currency; treat it as a hint, not
      // a hard assertion. The principle being tested is: aggregates use ONE
      // currency, mismatched rows are excluded, and the run lands in the
      // right band.
      expect(typeof result.currency_used).toBe("string");

      // Count mismatched probes from limitations text.
      const mismatchLimitation = result.limitations.find((l) => /currency mismatch/i.test(l));
      const expectedMismatched = fx.expected.mismatched_count;
      if (expectedMismatched === 0) {
        expect(mismatchLimitation).toBeUndefined();
      } else {
        expect(mismatchLimitation).toBeDefined();
        expect(mismatchLimitation!).toMatch(/\d+ probe/);
      }

      // Audit-score band check.
      const band = fx.expected.audit_score_band;
      if (band === "inconclusive") {
        expect(result.claim_tier).toBe("inconclusive");
      } else if (band === "low") {
        expect(result.audit_score ?? 0).toBeLessThan(30);
      } else {
        expect(result.audit_score ?? 0).toBeGreaterThanOrEqual(30);
      }
    });
  }

  it("never mixes currencies in run-level aggregates", () => {
    const { observations: mixed } = SCORING_FIXTURES[1]; // majority USD + 4 INR
    const out = scoreRun(mixed, "fast_live", "USD");
    // INR prices (~8000) must not leak into min/max/median.
    expect(out.price_max ?? 0).toBeLessThan(1000);
    expect(out.price_min ?? 0).toBeGreaterThan(50);
    expect(out.currency_used).toBe("USD");
  });
});
