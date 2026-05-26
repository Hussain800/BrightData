// Bright Data MCP adapter — OPTIONAL.
//
// Env: BRIGHTDATA_MCP_TOKEN, BRIGHTDATA_MCP_ENDPOINT
//
// MCP is the agent-friendly search/scrape/analysis surface. JACOBI does not
// depend on it for the demo or for live evidence capture (Browser API is the
// live path). When both env vars are set we attempt a single HTTP call to
// the configured MCP endpoint; on any error we gracefully fall back to mock
// so the rest of the pipeline keeps running.

import type { CaptureAdapter, CaptureRequest, CaptureResponse } from "./base";
import { isAdapterConfigured } from "./base";
import { MockAdapter } from "./mock";
import { sanitizeText } from "../sanitize";

export class BrightDataMcpAdapter implements CaptureAdapter {
  readonly name = "Bright Data MCP" as const;
  readonly capture_method = "mcp_markdown" as const;
  private fallback = new MockAdapter("Bright Data MCP", "mcp_markdown");

  available(): boolean {
    return isAdapterConfigured(["BRIGHTDATA_MCP_TOKEN", "BRIGHTDATA_MCP_ENDPOINT"]);
  }

  async capture(req: CaptureRequest): Promise<CaptureResponse> {
    if (!this.available()) {
      const r = await this.fallback.capture(req);
      r.error_code = "credentials_missing";
      r.error_message =
        "BRIGHTDATA_MCP_TOKEN / BRIGHTDATA_MCP_ENDPOINT not set — mock fallback.";
      return r;
    }

    const started = Date.now();
    try {
      const endpoint = process.env.BRIGHTDATA_MCP_ENDPOINT!;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), req.timeout_ms ?? 20000);

      // MCP-style invocation: { tool: "scrape_as_markdown", arguments: { url } }.
      // Many BD MCP deployments accept a thin JSON-RPC-ish body — if your
      // endpoint expects a different shape, swap this body only.
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.BRIGHTDATA_MCP_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tool: "scrape_as_markdown",
          arguments: {
            url: req.url,
            country: req.profile.geo.split("-")[0]?.toLowerCase() || "us",
          },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await res.text();
      let payload: { markdown?: string; content?: string; result?: { markdown?: string; content?: string } } = {};
      try { payload = JSON.parse(text); } catch { /* not JSON; keep raw */ }

      const markdown =
        payload?.result?.markdown ||
        payload?.markdown ||
        payload?.result?.content ||
        payload?.content ||
        (looksLikeMarkdown(text) ? text : undefined);

      if (!res.ok || !markdown) {
        // Graceful mock fallback.
        const r = await this.fallback.capture(req);
        r.error_code = res.ok ? "mcp_empty_response" : `mcp_http_${res.status}`;
        r.error_message = sanitizeText(`MCP returned ${res.status}: ${text.slice(0, 200)}`);
        r.response_time_ms = Date.now() - started;
        return r;
      }

      return {
        status: "success",
        url: req.url,
        final_url: req.url,
        content_type: "text/markdown",
        markdown,
        response_time_ms: Date.now() - started,
        status_code: res.status,
        tool_name: this.name,
        capture_method: this.capture_method,
        provider: "brightdata",
      };
    } catch (e: unknown) {
      // Network / timeout / parse error → fall back to mock so a flaky MCP
      // never blocks a run.
      const r = await this.fallback.capture(req);
      r.error_code = (e as Error).name === "AbortError" ? "mcp_timeout" : "mcp_network_error";
      r.error_message = sanitizeText((e as Error).message);
      r.response_time_ms = Date.now() - started;
      return r;
    }
  }
}

function looksLikeMarkdown(s: string): boolean {
  return /^#\s|^\*\s|^\-\s/m.test(s) && s.length > 20 && s.length < 200_000;
}
