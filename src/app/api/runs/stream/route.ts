import { NextRequest } from "next/server";
import { buildScenarioRun } from "@/lib/demo-fixtures";
import { logEnvOnce } from "@/lib/env";
import { log } from "@/lib/log";
import { clientKeyFromHeaders, rateCheck, rateRelease } from "@/lib/rate-limit";
import { createAndRunStreaming } from "@/lib/scheduler";
import type { Observation, RunMode, RunResult } from "@/lib/types";

// Boot env validation runs once per cold start.
logEnvOnce();

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface StreamRequestBody {
  scenario?: string;
  target_url?: string;
  target_name?: string;
  target_type?: string;
  mode?: RunMode;
  use_brightdata?: boolean;
  preferred_capture?: "browser" | "mcp" | "unlocker";
  expected_currency?: string;
  expected_price_min?: number;
  expected_price_max?: number;
  uniform_synthetic?: boolean;
  simulate_partial_failure?: boolean;
  audit_blocks?: number;
  include_network?: boolean;
}

/**
 * NDJSON stream. Each line is one of:
 *   {"type":"start","run_id":"...","total":11,"target":{...}}
 *   {"type":"observation","obs":{...}}    // emitted as each probe completes
 *   {"type":"complete","run":{...}}       // final RunResult with findings + scores
 *   {"type":"error","message":"..."}
 *
 * The client reads response.body with a ReadableStream reader, splits on
 * "\n", and parses each line as JSON.
 */
export async function POST(req: NextRequest) {
  let body: StreamRequestBody;
  try {
    body = (await req.json()) as StreamRequestBody;
  } catch {
    return new Response(
      JSON.stringify({ type: "error", message: "invalid_json" }) + "\n",
      { status: 400, headers: { "Content-Type": "application/x-ndjson" } }
    );
  }

  // Rate-limit + single-flight per client. Demo scenarios are cheap (synthetic
  // adapter) but live captures hit Bright Data — protect against abuse.
  const clientKey = clientKeyFromHeaders(req.headers);
  const isLive = !body.scenario && body.mode === "fast_live";
  if (isLive) {
    const decision = rateCheck(clientKey);
    if (!decision.ok) {
      return new Response(
        JSON.stringify({ type: "error", message: decision.reason, retry_after_ms: decision.retry_after_ms }) + "\n",
        {
          status: 429,
          headers: {
            "Content-Type": "application/x-ndjson",
            "Retry-After": String(Math.ceil(decision.retry_after_ms / 1000)),
          },
        },
      );
    }
  }
  log.info("run.start", {
    scenario: body.scenario,
    mode: body.mode,
    has_target_url: !!body.target_url,
    audit_blocks: body.audit_blocks,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {
          /* stream closed by client */
        }
      };

      try {
        // Demo scenarios route through the same streaming pipeline.
        if (body.scenario) {
          // The scenario builder uses synthetic mode under the hood. We can
          // run it through createAndRunStreaming by translating to inputs.
          // The simplest path: call buildScenarioRun() — it's fast — then
          // emit observations as if they had streamed. For real streaming,
          // route synthetic scenarios through createAndRunStreaming too.
          const run = await buildScenarioRun(body.scenario);
          send({ type: "start", run_id: run.id, total: run.total_observations, target: run.target });
          for (const obs of run.observations) {
            send({ type: "observation", obs });
            // Tiny pause so the UI gets a visible cascade.
            await sleep(70);
          }
          send({ type: "complete", run });
          controller.close();
          return;
        }

        if (!body.target_url) {
          send({ type: "error", message: "target_url_required" });
          controller.close();
          return;
        }

        // Emit start before kicking off — gives the UI a run_id and total count.
        const startedAt = Date.now();
        send({
          type: "start",
          target: { url: body.target_url, name: body.target_name ?? body.target_url },
          total: 11,
          started_at: new Date(startedAt).toISOString(),
        });

        const run: RunResult = await createAndRunStreaming(
          {
            target_url: body.target_url,
            target_name: body.target_name,
            target_type: (body.target_type as "retail") ?? "retail",
            mode: body.mode ?? "synthetic",
            use_brightdata: body.use_brightdata,
            preferred_capture: body.preferred_capture,
            expected_currency: body.expected_currency,
            expected_price_min: body.expected_price_min,
            expected_price_max: body.expected_price_max,
            uniform_synthetic: body.uniform_synthetic,
            simulate_partial_failure: body.simulate_partial_failure,
            audit_blocks: body.audit_blocks,
            include_network: body.include_network,
          },
          (obs: Observation) => send({ type: "observation", obs })
        );

        send({ type: "complete", run });
        log.info("run.complete", {
          run_id: run.id,
          mode: run.mode,
          status: run.status,
          ok: run.successful_observations,
          total: run.total_observations,
          audit_score: run.audit_score,
        });
        controller.close();
      } catch (e: unknown) {
        const msg = (e as Error).message || "run_failed";
        log.error("run.failed", { error: msg });
        send({ type: "error", message: msg });
        controller.close();
      } finally {
        if (isLive) rateRelease(clientKey);
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no", // hint to disable proxy buffering
    },
  });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
