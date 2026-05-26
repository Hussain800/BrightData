# Bright Data setup

JACOBI runs end-to-end with **no** Bright Data credentials (synthetic + cached + mock paths). To enable live mode, copy `.env.example` → `.env.local` and fill in the integrations you have. Each integration is independent.

```bash
JACOBI_MODE=demo                  # "demo" or "live" — default app mode

# ── Browser API (PRIMARY live path) ──────────────────────────────────
# Full WebSocket / CDP URL including credentials.
# Example: wss://brd-customer-XXX-zone-YYY:PASSWORD@brd.superproxy.io:9222
BRIGHTDATA_BROWSER_WS=

# ── SERP API ─────────────────────────────────────────────────────────
BRIGHTDATA_API_KEY=
BRIGHTDATA_SERP_ZONE=

# ── MCP (optional) ───────────────────────────────────────────────────
BRIGHTDATA_MCP_TOKEN=
BRIGHTDATA_MCP_ENDPOINT=

# ── Web Unlocker (future — mock-only) ────────────────────────────────
# Forced into mock mode until a Bright Data payment method is configured.
# This var is parsed but currently ignored. Keep blank or empty.
BRIGHTDATA_UNLOCKER_ZONE=
```

## Per-tool status

| Tool | Status | When it activates | Demo without it |
|---|---|---|---|
| **Browser API** | Live (primary) | `BRIGHTDATA_BROWSER_WS` is set | Mock screenshots; demo still complete |
| **SERP API** | Live | Both `BRIGHTDATA_API_KEY` and `BRIGHTDATA_SERP_ZONE` are set | Mock candidate URLs |
| **MCP** | Optional | Both `BRIGHTDATA_MCP_TOKEN` and `BRIGHTDATA_MCP_ENDPOINT` are set | Mock markdown |
| **Web Unlocker** | Mock-only (future) | Never — payment method required on Bright Data account | Mock HTML capture |

## Live-mode adapter routing

When the run mode is `fast_live`, JACOBI's selector picks the first available adapter in this order:

1. **Browser API** — uses Playwright over CDP. JS rendering, real screenshots, real DOM.
2. **MCP** — agent-friendly capture. Gracefully falls back to mock on any error.
3. **Mock adapter** — final fallback; never crashes.

Web Unlocker is intentionally not in this chain.

## Per-probe geo routing

JACOBI's 11-probe matrix has factor variants P1 (geo HIGH) and P2 (geo LOW). For these to be *real*, each probe needs its own exit geography. Bright Data residential proxies route at **country level only** — `US-NY` vs `US-CA` is not differentiable, but `US` vs `GB` vs `IN` is.

There are two modes:

1. **Single-zone (default)** — all 11 probes share one WS URL, so they all exit through one country. JACOBI runs fine but the `geo` factor is a null variable and the run includes a `geo_not_differentiated` limitation flagging it explicitly.

2. **Per-probe templated WS URL (recommended for live)** — include the literal substring `{country}` in `BRIGHTDATA_BROWSER_WS`. JACOBI substitutes the probe's ISO country code before each `connectOverCDP` call.

   ```
   BRIGHTDATA_BROWSER_WS=wss://brd-customer-XXX-zone-{country}_browser:PASSWORD@brd.superproxy.io:9222
   ```

   Supported ISO country codes (see `src/lib/geo.ts`): `us, gb, de, fr, ca, au, in, jp, br, mx`. You must have one Bright Data Browser zone configured **per country** in your BD account, with the zone name pattern matching your template. Map `profile.geo` → country via `geoToCountry()` in `src/lib/geo.ts`.

Health endpoint reports the active mode:

```bash
curl http://localhost:3000/api/health | jq .browser_api_per_probe_geo
# true → templated WS, real per-probe geo
# false → single-zone, all probes share one exit
```

## Browser API details

- Connection: `playwright.chromium.connectOverCDP(process.env.BRIGHTDATA_BROWSER_WS)`
- `playwright-core` is a real dependency in `package.json`; no extra install step needed.
- The WS URL is treated as a secret: it is never logged, never returned in API responses, and never stored on disk.
- Error messages from Playwright are run through `src/lib/sanitize.ts`, which redacts WS URLs, Bearer tokens, and BD customer/zone strings before they're attached to observations.

## SERP API details

- POST `https://api.brightdata.com/request` with `{ zone, url, format: "json" }`.
- Used only for **target discovery** in the Run Composer — never for final evidence capture.
- Results are surfaced as clickable candidate URLs in the discovery widget.

## MCP details

- Currently optional. Demo never blocks on MCP being reachable.
- The default request body is a generic `{ tool: "scrape_as_markdown", arguments: { url, country } }`. If your MCP deployment expects a different shape, swap the body inside `src/lib/adapters/brightdata-mcp.ts` only — the response normalises to the same `CaptureResponse`.

## Verifying

```bash
curl http://localhost:3000/api/health
```

```jsonc
{
  "status": "ok",
  "default_mode": "demo",
  "integrations": {
    "browser_api": "live",       // or "mock"
    "serp_api":    "live",
    "mcp":         "mock",
    "web_unlocker":"mock"
  },
  "brightdata_configured": true,
  "brightdata_browser_configured": true,
  "brightdata_serp_configured":    true,
  "brightdata_mcp_configured":     false
}
```

The top-bar pills in the app reflect this state at a glance, and the Run Composer's mode dropdown labels Fast live with the actual adapter that will service it.

## Reference

- Bright Data Scraping Browser: https://docs.brightdata.com/scraping-automation/scraping-browser/introduction
- Bright Data SERP API: https://docs.brightdata.com/scraping-automation/serp-api/introduction
- Bright Data MCP tools: https://docs.brightdata.com/ai/mcp-server/tools
- Bright Data Web Unlocker: https://docs.brightdata.com/scraping-automation/web-unlocker/introduction
