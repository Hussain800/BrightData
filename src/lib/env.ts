// Boot-time environment validation.
//
// Returns a structured report of which integrations are live, which are mock,
// and any actionable misconfigurations. NEVER emits secret values — only
// booleans and structural diagnostics. Safe to log on startup.

export interface EnvReport {
  jacobi_mode: "demo" | "live";
  integrations: {
    browser_api: { state: "live" | "mock"; per_probe_geo: boolean; warnings: string[] };
    serp_api: { state: "live" | "mock"; warnings: string[] };
    mcp: { state: "live" | "mock"; warnings: string[] };
    web_unlocker: { state: "mock" };
  };
  warnings: string[];
}

export function validateEnv(): EnvReport {
  const mode = ((process.env.JACOBI_MODE || "demo").toLowerCase() === "live" ? "live" : "demo") as "demo" | "live";

  const browserSet = !!process.env.BRIGHTDATA_BROWSER_WS;
  const browserTemplated = browserSet && process.env.BRIGHTDATA_BROWSER_WS!.includes("{country}");
  const browserWarnings: string[] = [];
  if (browserSet && !browserTemplated) {
    browserWarnings.push(
      "BRIGHTDATA_BROWSER_WS has no {country} placeholder — all 11 probes will share one exit geography. Per-probe geo is OFF.",
    );
  }
  if (browserSet && !/^wss?:\/\//.test(process.env.BRIGHTDATA_BROWSER_WS!)) {
    browserWarnings.push("BRIGHTDATA_BROWSER_WS does not look like a ws:// or wss:// URL.");
  }

  const serpKey = !!process.env.BRIGHTDATA_API_KEY;
  const serpZone = !!process.env.BRIGHTDATA_SERP_ZONE;
  const serpWarnings: string[] = [];
  if (serpKey !== serpZone) {
    serpWarnings.push(
      `SERP API is half-configured (BRIGHTDATA_API_KEY=${serpKey ? "set" : "unset"}, BRIGHTDATA_SERP_ZONE=${serpZone ? "set" : "unset"}). Set both for live SERP discovery.`,
    );
  }

  const mcpToken = !!process.env.BRIGHTDATA_MCP_TOKEN;
  const mcpEndpoint = !!process.env.BRIGHTDATA_MCP_ENDPOINT;
  const mcpWarnings: string[] = [];
  if (mcpToken !== mcpEndpoint) {
    mcpWarnings.push(
      `MCP is half-configured (BRIGHTDATA_MCP_TOKEN=${mcpToken ? "set" : "unset"}, BRIGHTDATA_MCP_ENDPOINT=${mcpEndpoint ? "set" : "unset"}). Set both for live MCP — JACOBI will fall back to mock until then.`,
    );
  }

  const warnings: string[] = [];
  if (mode === "live" && !browserSet) {
    warnings.push("JACOBI_MODE=live but BRIGHTDATA_BROWSER_WS is not set — fast_live runs will use the mock adapter.");
  }

  return {
    jacobi_mode: mode,
    integrations: {
      browser_api: {
        state: browserSet ? "live" : "mock",
        per_probe_geo: browserTemplated,
        warnings: browserWarnings,
      },
      serp_api: {
        state: serpKey && serpZone ? "live" : "mock",
        warnings: serpWarnings,
      },
      mcp: {
        state: mcpToken && mcpEndpoint ? "live" : "mock",
        warnings: mcpWarnings,
      },
      web_unlocker: { state: "mock" },
    },
    warnings,
  };
}

let _booted = false;
/** Idempotent — log a one-time env summary the first time anything imports this. */
export function logEnvOnce(): EnvReport {
  const report = validateEnv();
  if (_booted) return report;
  _booted = true;
  // Use console directly so this works in the Next.js server runtime. The
  // structured logger in log.ts goes through console.log too, so this matches.
  const lines = [
    `[jacobi] boot mode=${report.jacobi_mode}`,
    `[jacobi] integrations:`,
    `  browser_api=${report.integrations.browser_api.state} per_probe_geo=${report.integrations.browser_api.per_probe_geo}`,
    `  serp_api=${report.integrations.serp_api.state}`,
    `  mcp=${report.integrations.mcp.state}`,
    `  web_unlocker=${report.integrations.web_unlocker.state} (forced — payment method required)`,
  ];
  for (const w of [
    ...report.warnings,
    ...report.integrations.browser_api.warnings,
    ...report.integrations.serp_api.warnings,
    ...report.integrations.mcp.warnings,
  ]) {
    lines.push(`[jacobi] warning: ${w}`);
  }
  // eslint-disable-next-line no-console
  console.log(lines.join("\n"));
  return report;
}
