import { NextRequest, NextResponse } from "next/server";
import { getEvidence, listRuns } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: { id: string } }) {
  let evidence = await getEvidence(ctx.params.id);

  // Fall back to scanning runs for this observation (after a server restart).
  if (!evidence) {
    const runs = await listRuns();
    for (const r of runs) {
      const obs = r.observations.find((o) => o.id === ctx.params.id);
      if (obs) {
        evidence = obs.evidence;
        break;
      }
    }
  }

  if (!evidence) {
    return NextResponse.json({ error: "evidence_not_found" }, { status: 404 });
  }

  return NextResponse.json({ observation_id: ctx.params.id, evidence });
}
