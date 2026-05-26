// Public synthetic-store endpoint so Browser API captures can hit a real URL.
// Reads identity from query parameters and returns an HTML product page.

import { NextRequest, NextResponse } from "next/server";
import { priceSynthetic } from "@/lib/synthetic-target";
import type { ProbeProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const u = new URL(req.url);
  const geo = u.searchParams.get("geo") || "US-NY";
  const device = u.searchParams.get("device") || "mac";
  const cookie = u.searchParams.get("cookie") || "fresh";
  const referrer = u.searchParams.get("referrer") || "direct";

  const profile: ProbeProfile = {
    id: "synthetic",
    label: "synthetic",
    factor_under_test: "control",
    factor_state: "baseline",
    geo,
    locale: "en-US",
    currency: "USD",
    user_agent:
      device === "iphone"
        ? "Mozilla/5.0 (iPhone)"
        : device === "android"
        ? "Mozilla/5.0 (Linux; Android)"
        : "Mozilla/5.0 (Macintosh)",
    referrer,
    cookie_state: (cookie === "aged" ? "aged" : "fresh") as ProbeProfile["cookie_state"],
    account_state: "guest",
    network_class: "residential",
    capture_method: "synthetic",
    headers: {},
  };

  const result = priceSynthetic(profile);
  return new NextResponse(result.html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
