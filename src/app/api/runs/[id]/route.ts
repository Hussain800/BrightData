import { NextRequest, NextResponse } from "next/server";
import { getRun } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: { id: string } }) {
  const run = await getRun(ctx.params.id);
  if (!run) {
    return NextResponse.json({ error: "run_not_found" }, { status: 404 });
  }
  return NextResponse.json(run);
}
