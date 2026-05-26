// Synthetic positive-control pricing target.
// Deterministic price as a function of probe identity. PRD §20.3.

import type { ProbeProfile } from "./types";

export interface SyntheticPriceResult {
  amount: number;
  currency: string;
  breakdown: { factor: string; delta: number; reason: string }[];
  markdown: string;
  html: string;
  raw_json: Record<string, unknown>;
}

const SYNTHETIC_PRODUCT = {
  sku: "JCB-DEMO-001",
  name: "Aurora 14\" Travel Backpack — Demo SKU",
  vendor: "Synthetic Store Demo",
  base_price: 100.0,
  currency: "USD",
};

export function priceSynthetic(profile: ProbeProfile, opts?: { jitter?: boolean; uniform?: boolean }): SyntheticPriceResult {
  const breakdown: { factor: string; delta: number; reason: string }[] = [];
  let amount = SYNTHETIC_PRODUCT.base_price;

  if (opts?.uniform) {
    // Uniform negative-control mode: identical price for every identity.
    breakdown.push({ factor: "control", delta: 0, reason: "Uniform target — no variation by identity." });
  } else {
    // Geo
    if (profile.geo.startsWith("US-CA") || profile.factor_state === "high" && profile.factor_under_test === "geo") {
      amount += 15;
      breakdown.push({ factor: "geo", delta: 15, reason: `Geo high (${profile.geo})` });
    } else if (profile.factor_state === "low" && profile.factor_under_test === "geo") {
      // Geo low pulls baseline down slightly to create a clear spread
      amount -= 5;
      breakdown.push({ factor: "geo", delta: -5, reason: `Geo low (${profile.geo})` });
    }

    // Device
    if (profile.user_agent.includes("iPhone")) {
      amount += 10;
      breakdown.push({ factor: "device", delta: 10, reason: "Premium device (iPhone/Safari)" });
    } else if (profile.user_agent.includes("Android")) {
      amount += 0; // budget android = baseline
    }

    // Cookie / session
    if (profile.cookie_state === "aged" || profile.cookie_state === "high_intent") {
      amount += 5;
      breakdown.push({ factor: "cookie", delta: 5, reason: "Aged / high-intent session" });
    }

    // Referrer
    if (profile.referrer === "aggregator") {
      amount += 8;
      breakdown.push({ factor: "referrer", delta: 8, reason: "Aggregator referrer" });
    }

    // Network class — the dramatic Bright Data discrimination pattern.
    // Sites commonly treat datacenter IPs as scrapers (loss-leader rate),
    // residential as the average buyer (baseline), and mobile (especially
    // premium 5G) as a high-intent on-the-go shopper (premium rate).
    switch (profile.network_class) {
      case "datacenter":
        amount -= 15;
        breakdown.push({ factor: "network", delta: -15, reason: "Datacenter IP — site likely flagged as scraper, served loss-leader rate" });
        break;
      case "mobile_4g":
        amount += 20;
        breakdown.push({ factor: "network", delta: 20, reason: "Mobile 4G — site assumes on-the-go high-intent buyer" });
        break;
      case "mobile_5g":
        amount += 25;
        breakdown.push({ factor: "network", delta: 25, reason: "Mobile 5G premium — site assumes high-intent buyer on premium device" });
        break;
      case "residential":
        // baseline — no adjustment
        break;
    }
  }

  // Tiny deterministic jitter (sub-cent rounding) — keeps controls visually stable.
  if (opts?.jitter) {
    const noise = ((hashStr(profile.id) % 7) - 3) / 100; // ±0.03
    amount = Math.round((amount + noise) * 100) / 100;
  }

  const product = SYNTHETIC_PRODUCT;
  const formatted = `$${amount.toFixed(2)}`;

  const markdown = [
    `# ${product.name}`,
    "",
    `**SKU:** ${product.sku}`,
    `**Vendor:** ${product.vendor}`,
    "",
    `## Price`,
    "",
    `**${formatted}** ${product.currency}`,
    "",
    `_Final price, taxes and shipping not included._`,
    "",
    `## Identity context (debug)`,
    "",
    `- Geo: ${profile.geo}`,
    `- Device: ${shortDevice(profile.user_agent)}`,
    `- Session: ${profile.cookie_state}`,
    `- Referrer: ${profile.referrer}`,
  ].join("\n");

  const html = `<!doctype html>
<html><head><title>${product.name}</title>
<meta name="og:price:amount" content="${amount.toFixed(2)}">
<meta name="og:price:currency" content="${product.currency}">
<script type="application/ld+json">
${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Product",
  name: product.name,
  sku: product.sku,
  offers: { "@type": "Offer", price: amount.toFixed(2), priceCurrency: product.currency, availability: "https://schema.org/InStock" },
}, null, 2)}
</script>
</head><body>
<h1>${product.name}</h1>
<div class="price"><strong>${formatted}</strong> ${product.currency}</div>
<p>Final price, taxes and shipping not included.</p>
</body></html>`;

  const raw_json = {
    product: { ...product, base_price: undefined },
    price: { amount, currency: product.currency, formatted },
    identity: {
      geo: profile.geo,
      device: shortDevice(profile.user_agent),
      cookie_state: profile.cookie_state,
      referrer: profile.referrer,
    },
    rule_breakdown: breakdown,
  };

  return { amount, currency: product.currency, breakdown, markdown, html, raw_json };
}

function shortDevice(ua: string): string {
  if (ua.includes("iPhone")) return "iPhone Safari";
  if (ua.includes("Android")) return "Android Chrome";
  if (ua.includes("Macintosh")) return "Mac Chrome";
  return "Desktop";
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export const SYNTHETIC_TARGET_META = SYNTHETIC_PRODUCT;
