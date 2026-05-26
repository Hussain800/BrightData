// Lightweight in-memory + JSON store for runs and evidence.
// Persists run results to data/runs/<id>.json on the server.

import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import type { CaseFile, EvidenceArtifact, RunResult } from "./types";

const DATA_DIR = path.resolve(process.cwd(), "data");
const RUNS_DIR = path.join(DATA_DIR, "runs");
const ARTIFACTS_DIR = path.join(DATA_DIR, "artifacts");

function ensureDirs() {
  for (const d of [DATA_DIR, RUNS_DIR, ARTIFACTS_DIR]) {
    if (!fsSync.existsSync(d)) fsSync.mkdirSync(d, { recursive: true });
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __jacobi_store: {
    runs: Map<string, RunResult>;
    cases: Map<string, CaseFile>;
    evidence: Map<string, EvidenceArtifact>;
  } | undefined;
}

function store() {
  if (!global.__jacobi_store) {
    global.__jacobi_store = {
      runs: new Map(),
      cases: new Map(),
      evidence: new Map(),
    };
  }
  return global.__jacobi_store!;
}

export async function saveRun(run: RunResult): Promise<void> {
  store().runs.set(run.id, run);
  for (const obs of run.observations) {
    store().evidence.set(obs.id, obs.evidence);
  }
  try {
    ensureDirs();
    await fs.writeFile(path.join(RUNS_DIR, `${run.id}.json`), JSON.stringify(run, null, 2), "utf8");
    // PRD §18.5 — write the per-observation evidence folder layout. This is
    // best-effort: serverless runtimes (Vercel) have a read-only filesystem
    // outside /tmp, so we never crash a run on a write failure.
    await writeEvidenceArtifacts(run).catch(() => undefined);
  } catch {
    // Non-fatal: in serverless runtimes disk may be read-only.
  }
}

/**
 * Lay out per-observation evidence files at
 *   data/artifacts/{run_id}/{observation_id}/
 *     ├ screenshot.png        (decoded from data URL; PNG only — SVG placeholders skipped)
 *     ├ page.html             (raw html from the adapter, if present)
 *     ├ page.md               (markdown extract)
 *     ├ raw_response.json     (adapter's structured payload, if any)
 *     ├ extracted_price.json  ({ amount, currency, parser_confidence, candidates })
 *     ├ probe_profile.json    (the probe identity that drove this capture)
 *     ├ tool_trace.json       (Bright Data tool + timings + warnings)
 *     └ hashes.json           (SHA-256 for each of the files above)
 *
 * PRD §18.5 exact spec. Hashes are computed AFTER write so a downstream
 * reviewer can verify the artefact wasn't tampered with.
 */
async function writeEvidenceArtifacts(run: RunResult): Promise<void> {
  for (const obs of run.observations) {
    const dir = path.join(ARTIFACTS_DIR, run.id, obs.id);
    try {
      await fs.mkdir(dir, { recursive: true });
    } catch {
      continue;
    }

    const writes: Array<Promise<void>> = [];

    // probe_profile.json
    writes.push(
      fs.writeFile(
        path.join(dir, "probe_profile.json"),
        JSON.stringify(
          {
            id: obs.probe_profile_id,
            label: obs.probe_label,
            factor_under_test: obs.factor_under_test,
            factor_state: obs.factor_state,
            capture_method: obs.capture_method,
          },
          null,
          2,
        ),
        "utf8",
      ),
    );

    // tool_trace.json
    writes.push(
      fs.writeFile(path.join(dir, "tool_trace.json"), JSON.stringify(obs.tool_trace, null, 2), "utf8"),
    );

    // extracted_price.json
    writes.push(
      fs.writeFile(
        path.join(dir, "extracted_price.json"),
        JSON.stringify(
          {
            amount: obs.observed_price ?? null,
            currency: obs.currency ?? null,
            parser_confidence: obs.parser_confidence ?? null,
            candidates: obs.candidates,
            status: obs.status,
            error_code: obs.error_code,
          },
          null,
          2,
        ),
        "utf8",
      ),
    );

    // page.md
    if (obs.evidence.markdown) {
      writes.push(fs.writeFile(path.join(dir, "page.md"), obs.evidence.markdown, "utf8"));
    }

    // page.html
    if (obs.evidence.html_snippet) {
      writes.push(fs.writeFile(path.join(dir, "page.html"), obs.evidence.html_snippet, "utf8"));
    }

    // raw_response.json
    if (obs.evidence.raw_json) {
      writes.push(
        fs.writeFile(path.join(dir, "raw_response.json"), JSON.stringify(obs.evidence.raw_json, null, 2), "utf8"),
      );
    }

    // screenshot.png — only write if we have a real PNG data URL (Browser API
    // captures). SVG placeholders are skipped — they're not real evidence and
    // would pollute the artefact folder.
    const su = obs.evidence.screenshot_data_url;
    if (su && su.startsWith("data:image/png;base64,")) {
      const b64 = su.slice("data:image/png;base64,".length);
      writes.push(fs.writeFile(path.join(dir, "screenshot.png"), Buffer.from(b64, "base64")));
    }

    await Promise.all(writes);

    // hashes.json — recompute from disk so an adversarial reviewer can verify.
    const filesOnDisk = await fs.readdir(dir);
    const hashes: Record<string, string> = {};
    for (const f of filesOnDisk) {
      if (f === "hashes.json") continue;
      try {
        const buf = await fs.readFile(path.join(dir, f));
        hashes[f] = "sha256:" + (await sha256Hex(buf));
      } catch {
        /* skip */
      }
    }
    await fs.writeFile(path.join(dir, "hashes.json"), JSON.stringify(hashes, null, 2), "utf8");
  }
}

async function sha256Hex(input: Buffer): Promise<string> {
  // node:crypto without a top-level import — keep this module client-safe by
  // hiding the import behind a dynamic call (server-only execution path).
  const { createHash } = await import("node:crypto");
  const h = createHash("sha256");
  h.update(input);
  return h.digest("hex");
}

export async function getRun(id: string): Promise<RunResult | undefined> {
  const cached = store().runs.get(id);
  if (cached) return cached;
  try {
    ensureDirs();
    const raw = await fs.readFile(path.join(RUNS_DIR, `${id}.json`), "utf8");
    const parsed = JSON.parse(raw) as RunResult;
    store().runs.set(id, parsed);
    for (const obs of parsed.observations) {
      store().evidence.set(obs.id, obs.evidence);
    }
    return parsed;
  } catch {
    return undefined;
  }
}

export async function listRuns(): Promise<RunResult[]> {
  return Array.from(store().runs.values()).sort((a, b) =>
    a.started_at < b.started_at ? 1 : -1
  );
}

export async function getEvidence(obsId: string): Promise<EvidenceArtifact | undefined> {
  return store().evidence.get(obsId);
}

export async function saveCaseFile(c: CaseFile): Promise<void> {
  store().cases.set(c.id, c);
}

export async function getCaseFile(id: string): Promise<CaseFile | undefined> {
  return store().cases.get(id);
}

export function getCaseFilesForRun(runId: string): CaseFile[] {
  return Array.from(store().cases.values()).filter((c) => c.run_id === runId);
}
