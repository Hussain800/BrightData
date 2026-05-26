#!/usr/bin/env node
// Tiny smoke test — runs each demo scenario through the scheduler and
// verifies basic invariants. Doesn't need the dev server.

import { register } from "node:module";
import { pathToFileURL } from "node:url";

// This script is invoked via `npm run smoke` after `next build` — we shell
// out to a dynamic require of the compiled JS path. For simplicity we
// reimplement it in TS via tsx in CI; here we just hit the dev server.

const BASE = process.env.JACOBI_BASE || "http://localhost:3000";

async function main() {
  const scenarios = ["synthetic_positive", "uniform_negative", "partial_failure"];
  for (const s of scenarios) {
    process.stdout.write(`▶ scenario ${s} … `);
    const res = await fetch(`${BASE}/api/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scenario: s }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(data)}`);
    const r = data.run;
    if (!r) throw new Error("no run in response");
    if (r.observations.length !== 11) throw new Error(`expected 11 observations, got ${r.observations.length}`);
    if (s === "synthetic_positive" && (r.audit_score ?? 0) < 50) throw new Error(`synth audit score too low: ${r.audit_score}`);
    if (s === "uniform_negative" && (r.audit_score ?? 100) > 30) throw new Error(`uniform audit score too high: ${r.audit_score}`);
    if (s === "partial_failure" && r.failed_observations < 1) throw new Error(`expected ≥1 failed obs in partial-failure scenario`);
    process.stdout.write(`ok (audit=${r.audit_score}, ok=${r.successful_observations}/${r.total_observations})\n`);
  }

  console.log("\nAll smoke tests passed.");
}

main().catch((e) => {
  console.error("smoke test failed:", e.message);
  process.exit(1);
});

// silence "unused"
void register; void pathToFileURL;
