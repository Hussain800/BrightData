import { NextResponse } from "next/server";
import { DEMO_SCENARIOS } from "@/lib/demo-fixtures";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ scenarios: DEMO_SCENARIOS });
}
