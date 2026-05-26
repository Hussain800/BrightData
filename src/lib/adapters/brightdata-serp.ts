// Bright Data SERP API adapter — target discovery only.
//
// Env: BRIGHTDATA_API_KEY, BRIGHTDATA_SERP_ZONE
// Uses POST https://api.brightdata.com/request with format=json.
// SERP results are used to surface candidate target URLs in the Run Composer.
// They are NOT used as final evidence — that's the Browser API's job.

import { isAdapterConfigured } from "./base";
import { sanitizeText } from "../sanitize";
import { geoToCountry } from "../geo";

const BD_REQUEST = "https://api.brightdata.com/request";

export interface SerpCandidate {
  title: string;
  url: string;
  source: "serp_api" | "mock";
  confidence: number;
}

export class BrightDataSerpAdapter {
  readonly name = "SERP API" as const;

  available(): boolean {
    return isAdapterConfigured(["BRIGHTDATA_API_KEY", "BRIGHTDATA_SERP_ZONE"]);
  }

  async search(query: string, market = "US"): Promise<{ candidates: SerpCandidate[]; source: "serp_api" | "mock"; error?: string }> {
    if (!this.available()) {
      return { candidates: mockCandidates(query, market), source: "mock" };
    }
    try {
      // Normalise the market string through the shared geo helper so SERP
      // and Browser API agree on country codes.
      const country = geoToCountry(market);
      const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}&gl=${country}`;
      const res = await fetch(BD_REQUEST, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.BRIGHTDATA_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          zone: process.env.BRIGHTDATA_SERP_ZONE,
          url: searchUrl,
          format: "json",
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        return {
          candidates: mockCandidates(query, market),
          source: "mock",
          error: sanitizeText(`SERP HTTP ${res.status}: ${text.slice(0, 200)}`),
        };
      }

      // Bright Data SERP wraps the upstream response in
      // { status_code, headers, body } where `body` is itself a JSON string
      // (or HTML, if format isn't honoured). Unwrap before parsing.
      type SerpEntry = { title?: string; link?: string; url?: string };
      type SerpBody = {
        organic?: SerpEntry[];
        organic_results?: SerpEntry[];
        results?: SerpEntry[];
      };
      type SerpWrapper = { body?: string | SerpBody; organic?: SerpEntry[] };

      const outer = (await res.json().catch(() => ({}))) as SerpWrapper;
      let parsedBody: SerpBody = {};
      if (typeof outer.body === "string") {
        try { parsedBody = JSON.parse(outer.body) as SerpBody; } catch { /* HTML body */ }
      } else if (outer.body && typeof outer.body === "object") {
        parsedBody = outer.body;
      } else if (outer.organic) {
        parsedBody = { organic: outer.organic };
      }

      const organic = parsedBody.organic || parsedBody.organic_results || parsedBody.results || [];
      const candidates: SerpCandidate[] = organic
        .slice(0, 8)
        .map((r, i): SerpCandidate => ({
          title: r.title || "Untitled",
          url: r.link || r.url || "",
          source: "serp_api",
          confidence: Math.max(0.4, 0.95 - i * 0.05),
        }))
        .filter((c) => c.url);

      return { candidates, source: "serp_api" };
    } catch (e: unknown) {
      return {
        candidates: mockCandidates(query, market),
        source: "mock",
        error: sanitizeText((e as Error).message),
      };
    }
  }
}

function mockCandidates(query: string, market: string): SerpCandidate[] {
  const q = query.toLowerCase();
  return [
    {
      title: `JACOBI demo · synthetic retail SKU (${market})`,
      url: "/synthetic/product/demo",
      source: "mock",
      confidence: 0.95,
    },
    {
      title: `Example retail listing for "${q}"`,
      url: `https://example.com/search?q=${encodeURIComponent(q)}&market=${market}`,
      source: "mock",
      confidence: 0.7,
    },
    {
      title: `Example marketplace listing for "${q}"`,
      url: `https://marketplace.example/search?q=${encodeURIComponent(q)}`,
      source: "mock",
      confidence: 0.62,
    },
  ];
}
