// Generates the three cached demo cases described in PRD §21.3.
// These run through the same pipeline as live captures, so the resulting
// RunResult shape is identical.

import { createAndRunExperiment } from "./scheduler";
import type { DemoScenario, RunResult } from "./types";

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "synthetic_positive",
    name: "Synthetic Positive Control",
    description:
      "Controlled target with known price differences across geo, device, session, and referrer. Validates the JACOBI pipeline end-to-end.",
    recommended: true,
    preview_audit_score: 92,
    preview_label: "synthetic positive",
  },
  {
    id: "network_discrimination",
    name: "Network-Class Discrimination",
    description:
      "Exercises the Bright Data signature feature: same target, same identity, varied across datacenter / residential / mobile-4G / mobile-5G proxies. Shows how a target dumps a loss-leader rate on datacenter, average on residential, and spikes on mobile.",
    recommended: true,
    preview_audit_score: 88,
    preview_label: "strong network signal",
  },
  {
    id: "uniform_negative",
    name: "Uniform Negative Control",
    description:
      "Controlled target that returns the same price for every probe identity. Demonstrates how JACOBI reports uniform pricing as a valid audit result.",
    preview_audit_score: 8,
    preview_label: "uniform",
  },
  {
    id: "partial_failure",
    name: "Partial-Failure / Bot Wall",
    description:
      "One probe is blocked by a verification page. JACOBI preserves the response, lowers confidence, and continues with the remaining probes.",
    preview_audit_score: 64,
    preview_label: "exploratory · partial",
  },
];

export async function buildScenarioRun(scenarioId: string): Promise<RunResult> {
  switch (scenarioId) {
    case "synthetic_positive":
      return createAndRunExperiment({
        target_url: "/synthetic/product/demo",
        target_name: "Aurora 14\" Travel Backpack — Demo SKU",
        target_type: "synthetic",
        mode: "synthetic",
        expected_currency: "USD",
        expected_price_min: 50,
        expected_price_max: 500,
      });
    case "network_discrimination":
      return createAndRunExperiment({
        target_url: "/synthetic/product/demo",
        target_name: "Bright Data Network-Class Audit — Demo SKU",
        target_type: "synthetic",
        mode: "synthetic",
        include_network: true,
        expected_currency: "USD",
        expected_price_min: 50,
        expected_price_max: 500,
      });
    case "uniform_negative":
      return createAndRunExperiment({
        target_url: "/synthetic/uniform/demo",
        target_name: "Uniform Pricing Demo Product",
        target_type: "synthetic",
        mode: "synthetic",
        uniform_synthetic: true,
        expected_currency: "USD",
        expected_price_min: 50,
        expected_price_max: 500,
      });
    case "partial_failure":
      return createAndRunExperiment({
        target_url: "/synthetic/product/demo",
        target_name: "Aurora 14\" Travel Backpack — Demo SKU (partial)",
        target_type: "synthetic",
        mode: "synthetic",
        simulate_partial_failure: true,
        expected_currency: "USD",
        expected_price_min: 50,
        expected_price_max: 500,
      });
    default:
      throw new Error(`Unknown scenario: ${scenarioId}`);
  }
}
