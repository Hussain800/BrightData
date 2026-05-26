// Bright Data Browser API (Scraping Browser) adapter.
// Primary live capture path for JACOBI.
//
// Env: BRIGHTDATA_BROWSER_WS — full WebSocket CDP URL (contains credentials).
//   • If the URL contains the literal placeholder `{country}`, JACOBI substitutes
//     each probe's ISO country code before connecting — giving real per-probe
//     geo routing. Requires the operator to configure one Bright Data Browser
//     zone per country (or a zone that accepts a country query param).
//   • Without the placeholder the adapter still works, but ALL probes share the
//     same exit IP / geo. A `geo_not_differentiated` warning is attached to
//     each probe's tool_trace so the run surfaces this limitation explicitly.
//
// The URL is treated as a secret: never logged, never returned in responses,
// never stored. Errors are sanitized before being attached to observations.

import type { CaptureAdapter, CaptureRequest, CaptureResponse } from "./base";
import { isAdapterConfigured } from "./base";
import { MockAdapter } from "./mock";
import { sanitizeText } from "../sanitize";
import { applyCountryToUrl, geoToCountry, isCountryTemplated } from "../geo";
import type { NetworkClass } from "../types";

/** Resolve the WS URL for a given network class. Each class can have its own
 *  Bright Data zone (BRIGHTDATA_BROWSER_WS_DATACENTER / _RESIDENTIAL / _MOBILE).
 *  We use one MOBILE var for both 4G and 5G — BD typically distinguishes them
 *  by zone configuration, not by URL — and fall back to the default
 *  BRIGHTDATA_BROWSER_WS if a specialised zone isn't set. */
function wsUrlForNetwork(networkClass: NetworkClass): { url: string | undefined; specialised: boolean } {
  const map: Record<NetworkClass, string | undefined> = {
    datacenter: process.env.BRIGHTDATA_BROWSER_WS_DATACENTER,
    residential: process.env.BRIGHTDATA_BROWSER_WS_RESIDENTIAL,
    mobile_4g: process.env.BRIGHTDATA_BROWSER_WS_MOBILE,
    mobile_5g: process.env.BRIGHTDATA_BROWSER_WS_MOBILE,
  };
  const specialised = !!map[networkClass];
  return { url: map[networkClass] || process.env.BRIGHTDATA_BROWSER_WS, specialised };
}

export class BrightDataBrowserAdapter implements CaptureAdapter {
  readonly name = "Browser API" as const;
  readonly capture_method = "browser_api" as const;
  private fallback = new MockAdapter("Browser API", "browser_api");

  available(): boolean {
    // Available if any browser WS is set — base, datacenter, residential, or mobile.
    return Boolean(
      process.env.BRIGHTDATA_BROWSER_WS ||
        process.env.BRIGHTDATA_BROWSER_WS_DATACENTER ||
        process.env.BRIGHTDATA_BROWSER_WS_RESIDENTIAL ||
        process.env.BRIGHTDATA_BROWSER_WS_MOBILE,
    );
  }

  async capture(req: CaptureRequest): Promise<CaptureResponse> {
    if (!this.available()) {
      const r = await this.fallback.capture(req);
      r.error_code = "credentials_missing";
      r.error_message =
        "BRIGHTDATA_BROWSER_WS not set — using mock fallback. Add it to .env.local for live captures.";
      return r;
    }

    const started = Date.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let browser: any = undefined;

    // Pick the WS URL for this probe's network class. If the operator has not
    // configured a class-specific zone, fall back to the base BROWSER_WS and
    // surface a network_not_differentiated warning so the run's findings make
    // clear that the network factor is a null variable.
    const { url: rawWs, specialised: networkSpecialised } = wsUrlForNetwork(req.profile.network_class);
    if (!rawWs) {
      const r = await this.fallback.capture(req);
      r.error_code = "credentials_missing";
      r.error_message =
        `No Bright Data WS URL configured for network_class=${req.profile.network_class}. Set BRIGHTDATA_BROWSER_WS (or class-specific BRIGHTDATA_BROWSER_WS_${req.profile.network_class.toUpperCase()}) in .env.local.`;
      return r;
    }
    const templated = isCountryTemplated(rawWs);
    const country = geoToCountry(req.profile.geo);
    const wsUrl = templated ? applyCountryToUrl(rawWs, country) : rawWs;
    const warnings: string[] = [];
    if (!templated) warnings.push("geo_not_differentiated (single-zone WS URL — all probes share one exit geo)");
    if (!networkSpecialised && req.profile.network_class !== "residential") {
      warnings.push(`network_not_differentiated (no BRIGHTDATA_BROWSER_WS_${req.profile.network_class.toUpperCase()} set — falling back to base zone)`);
    }
    const geoWarning = warnings.length > 0 ? warnings.join(" · ") : undefined;

    try {
      // Hide dynamic import from webpack so the demo build doesn't require
      // playwright-core to be statically resolvable.
      const dynamicImport = new Function("m", "return import(m)") as (m: string) => Promise<unknown>;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const playwright: any = await dynamicImport("playwright-core").catch(() => null);
      if (!playwright) {
        const r = await this.fallback.capture(req);
        r.error_code = "playwright_missing";
        r.error_message =
          "playwright-core is not installed — run `npm install playwright-core` to enable live Browser API captures.";
        return r;
      }

      browser = await playwright.chromium.connectOverCDP(wsUrl);
      const ctx = await browser.newContext({
        userAgent: req.profile.user_agent,
        locale: req.profile.locale,
        // Bright Data Scraping Browser handles geo via the WS endpoint zone
        // (selected above by templating). userAgent + locale shape the
        // client-side identity; geo comes from the proxy network itself.
      });
      const page = await ctx.newPage();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p = page as any;

      const referrerHeader = req.profile.referrer === "aggregator"
        ? "https://www.google.com/"
        : undefined;
      if (referrerHeader) {
        await p.setExtraHTTPHeaders({ Referer: referrerHeader });
      }

      await p.goto(req.url, { timeout: req.timeout_ms ?? 60000, waitUntil: "domcontentloaded" });
      // Best-effort wait for content (don't fail run if network never goes idle).
      try { await p.waitForLoadState("networkidle", { timeout: 6000 }); } catch { /* tolerable */ }

      const title: string = await p.title().catch(() => "");
      const html: string = await p.content();
      const buf: Buffer = await p.screenshot({ fullPage: false, type: "png" });

      await browser.close();
      browser = undefined;

      const screenshot_data_url = `data:image/png;base64,${buf.toString("base64")}`;

      return {
        status: "success",
        url: req.url,
        final_url: req.url,
        content_type: "text/html",
        html,
        markdown: title ? `# ${title}\n\n${htmlSnippetToText(html)}` : htmlSnippetToText(html),
        screenshot_data_url,
        response_time_ms: Date.now() - started,
        status_code: 200,
        tool_name: this.name,
        capture_method: this.capture_method,
        provider: "brightdata",
        // Surface the routing facts on the trace so the UI can render them
        // and the case file's "Limitations" section can pick them up.
        routed_country: country,
        routed_network_class: networkSpecialised ? req.profile.network_class : "residential",
        geo_warning: geoWarning,
      };
    } catch (e: unknown) {
      try { await browser?.close(); } catch { /* ignore */ }
      const raw = (e as Error).message || "browser_api_error";
      return {
        status: "error",
        url: req.url,
        response_time_ms: Date.now() - started,
        tool_name: this.name,
        capture_method: this.capture_method,
        provider: "brightdata",
        error_code: "browser_error",
        error_message: sanitizeText(raw),
        routed_country: country,
        routed_network_class: networkSpecialised ? req.profile.network_class : "residential",
        geo_warning: geoWarning,
      };
    }
  }
}

function htmlSnippetToText(html: string): string {
  // Lightweight — full extraction happens in price-extractor.ts.
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 4000 ? cleaned.slice(0, 4000) + " …" : cleaned;
}
