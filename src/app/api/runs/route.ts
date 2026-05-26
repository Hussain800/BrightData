import { NextRequest, NextResponse } from "next/server";
import { buildScenarioRun } from "@/lib/demo-fixtures";
import { createAndRunExperiment } from "@/lib/scheduler";
import type { RunMode } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface RunRequestBody {
  scenario?: string;
  target_url?: string;
  target_name?: string;
  target_type?: string;
  mode?: RunMode;
  use_brightdata?: boolean;
  preferred_capture?: "mcp" | "unlocker" | "browser";
  expected_currency?: string;
  expected_price_min?: number;
  expected_price_max?: number;
  uniform_synthetic?: boolean;
  simulate_partial_failure?: boolean;
  audit_blocks?: number;
  include_network?: boolean;
}

export async function POST(req: NextRequest) {
  let body: RunRequestBody;
  try {
    body = (await req.json()) as RunRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  try {
    let run;
    if (body.scenario) {
      run = await buildScenarioRun(body.scenario);
    } else {
      if (!body.target_url) {
        return NextResponse.json({ error: "target_url_required" }, { status: 400 });
      }
      run = await createAndRunExperiment({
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
      });
    }

    return NextResponse.json({
      run_id: run.id,
      status: run.status,
      poll_url: `/api/runs/${run.id}`,
      run,
    });
  } catch (e: unknown) {
    const err = e as Error;
    return NextResponse.json(
      { error: "run_failed", message: err.message },
      { status: 500 }
    );
  }
}
