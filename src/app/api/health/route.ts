import { NextResponse } from "next/server";
import { isCountryTemplated } from "@/lib/geo";
import { providerStatus } from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

/**
 * Returns booleans only — never the secret values themselves.
 */
export async function GET() {
  const mode = (process.env.JACOBI_MODE || "demo").toLowerCase();
  const browser_ws = Boolean(process.env.BRIGHTDATA_BROWSER_WS);
  const serp = Boolean(process.env.BRIGHTDATA_API_KEY && process.env.BRIGHTDATA_SERP_ZONE);
  const mcp = Boolean(process.env.BRIGHTDATA_MCP_TOKEN && process.env.BRIGHTDATA_MCP_ENDPOINT);
  const ai = providerStatus();
  const per_probe_geo = browser_ws && isCountryTemplated(process.env.BRIGHTDATA_BROWSER_WS);
  const per_probe_network = Boolean(
    process.env.BRIGHTDATA_BROWSER_WS_DATACENTER ||
      process.env.BRIGHTDATA_BROWSER_WS_RESIDENTIAL ||
      process.env.BRIGHTDATA_BROWSER_WS_MOBILE,
  );

  return NextResponse.json({
    status: "ok",
    version: "v2",
    default_mode: mode,
    integrations: {
      browser_api: browser_ws ? "live" : "mock",
      serp_api: serp ? "live" : "mock",
      mcp: mcp ? "live" : "mock",
      web_unlocker: "mock", // Forced mock until payment method configured.
    },
    // Convenience booleans for the UI.
    brightdata_configured: browser_ws || serp || mcp,
    brightdata_browser_configured: browser_ws,
    brightdata_serp_configured: serp,
    brightdata_mcp_configured: mcp,
    /** JACOBI Audit Copilot provider — which LLM the chat panel will use. */
    ai_provider: ai.active,
    ai_model: ai.model,
    ai_configured: ai.configured,
    /** True when BRIGHTDATA_BROWSER_WS contains a {country} placeholder, so
     *  each probe can be routed through a different country zone. */
    browser_api_per_probe_geo: per_probe_geo,
    /** True when at least one BRIGHTDATA_BROWSER_WS_{DATACENTER,RESIDENTIAL,MOBILE}
     *  is set, enabling real per-network-class proxy routing. */
    browser_api_per_probe_network: per_probe_network,
  });
}
