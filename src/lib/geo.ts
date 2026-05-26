// Probe geo → ISO country-code mapping.
//
// Bright Data residential proxies route at country level. JACOBI's probe
// profiles use strings like "US-NY" / "US-CA" / "IN-MH" to model the audit
// matrix; this helper collapses those down to the ISO-3166-1 alpha-2 country
// code that Bright Data actually understands. Intra-country state
// differentiation (e.g. NY vs CA) is NOT possible in BD's network — the audit
// limitation is surfaced to the user via the run's `limitations` field.

/** ISO-3166-1 alpha-2 country codes JACOBI knows how to route through.
 *  Each one needs a matching Bright Data Browser zone configured by the
 *  operator if the WS URL uses the {country} placeholder. */
export const SUPPORTED_COUNTRIES = [
  "us", // United States
  "gb", // United Kingdom
  "de", // Germany
  "fr", // France
  "ca", // Canada
  "au", // Australia
  "in", // India
  "jp", // Japan
  "br", // Brazil
  "mx", // Mexico
] as const;

export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

const DEFAULT_COUNTRY: SupportedCountry = "us";

/**
 * Convert a probe-profile `geo` string into the lowercase ISO country code
 * Bright Data uses for proxy routing.
 *
 * Accepts a few shapes:
 *   "US-NY"   → "us"  (US state-prefixed identity)
 *   "US"      → "us"
 *   "GB"      → "gb"
 *   "IN-MH"   → "in"
 *   "fr"      → "fr"
 *   ""        → "us"  (safe default)
 *
 * Unknown / unsupported countries fall back to `us` so a misconfigured
 * probe profile never aborts a run.
 */
export function geoToCountry(geo: string | undefined | null): SupportedCountry {
  if (!geo || typeof geo !== "string") return DEFAULT_COUNTRY;
  const head = geo.split("-")[0]?.trim().toLowerCase();
  if (!head) return DEFAULT_COUNTRY;
  if ((SUPPORTED_COUNTRIES as readonly string[]).includes(head)) {
    return head as SupportedCountry;
  }
  return DEFAULT_COUNTRY;
}

/** True iff the URL contains the literal `{country}` placeholder. */
export function isCountryTemplated(url: string | undefined | null): boolean {
  return typeof url === "string" && url.includes("{country}");
}

/** Substitute every `{country}` placeholder in `url` with `country`.
 *  Safe to call on non-templated URLs — they are returned unchanged. */
export function applyCountryToUrl(url: string, country: SupportedCountry): string {
  return url.replace(/\{country\}/g, country);
}
