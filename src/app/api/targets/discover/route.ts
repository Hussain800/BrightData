import { NextRequest, NextResponse } from "next/server";
import { BrightDataSerpAdapter } from "@/lib/adapters/brightdata-serp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const query = (body?.query as string) || "";
  const market = (body?.market as string) || "US";
  if (!query) return NextResponse.json({ error: "query_required" }, { status: 400 });
  const serp = new BrightDataSerpAdapter();
  const { candidates, source, error } = await serp.search(query, market);
  return NextResponse.json({
    query,
    market,
    serp_available: serp.available(),
    source,
    error,
    candidates,
  });
}
