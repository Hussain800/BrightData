// Fixtures driving the price-extractor hardening cases (Bug A/B/C + outlier).
// Consumed by the test agent in src/lib/__tests__/price-extractor.test.ts.

export interface PriceExtractorFixture {
  name: string;
  input: { markdown?: string; html?: string; raw_json?: Record<string, unknown> };
  expected: {
    best?: { amount: number; currency: string };
    reason: string;
  };
  opts?: {
    expected_min?: number;
    expected_max?: number;
    expected_currency?: string;
  };
}

export const PRICE_EXTRACTOR_FIXTURES: PriceExtractorFixture[] = [
  // Bug A — Cloudflare interstitial must NOT yield a price even though "$3,500" appears.
  {
    name: "antibot_cloudflare_interstitial",
    input: {
      html: `<html><head><title>Just a moment...</title></head>
        <body>
          <h1>Checking your browser before accessing example.com</h1>
          <p>Cloudflare Ray ID: 8b1c9f0e0d4f2e1a</p>
          <p>Please enable cookies. Cookies expire after $3,500 days.</p>
        </body></html>`,
      markdown: "Just a moment... Cloudflare Ray ID: 8b1c9f0e0d4f2e1a. Cookies expire after $3,500 days.",
    },
    expected: { best: undefined, reason: "blocked_by_antibot" },
  },

  // Bug B — strike-through MSRP must be stripped before flattening; the real price wins.
  {
    name: "strikethrough_msrp_ignored",
    input: {
      html: `<div class="product">
        <h2>Premium Headphones</h2>
        <p>Price: <s>$3,499.00</s> <strong>$1,299.00</strong></p>
        <p>Free shipping on orders over $50.</p>
      </div>`,
    },
    expected: { best: { amount: 1299, currency: "USD" }, reason: "ok" },
    opts: { expected_min: 10, expected_max: 10000, expected_currency: "USD" },
  },

  // Bug B (cont'd) — expanded ANTI_HINT should reject "$25 seat" and "$200 change fee".
  // The label "Total" sits next to the real price.
  {
    name: "anti_hint_rejects_addon_fees",
    input: {
      markdown: `Flight booking summary
        Base fare: $480.00
        $25 seat selection (optional)
        $200 change fee waiver
        Total: $480.00 USD`,
    },
    expected: { best: { amount: 480, currency: "USD" }, reason: "ok" },
    opts: { expected_min: 50, expected_max: 5000, expected_currency: "USD" },
  },

  // Bug C — naked money figure with NO label nearby should not be promoted to "best".
  {
    name: "no_label_naked_money_returns_no_price_label",
    input: {
      markdown: `Welcome to our store!
        Browse our catalogue at https://example.com — see $19.99 starting offers and more.
        Lorem ipsum dolor sit amet, consectetur adipiscing elit.`,
    },
    expected: { best: undefined, reason: "no_price_label" },
    opts: { expected_min: 1, expected_max: 5000, expected_currency: "USD" },
  },

  // Outlier guard — top candidate (MSRP-like $4,999) is > 5x runner-up ($799).
  // Both have "Price" labels, so the extractor will pick the higher one, but
  // the result should carry the "outlier_top" reason for the caller to triage.
  {
    name: "outlier_top_reduces_confidence",
    input: {
      markdown: `Price: $4,999.00 (was list price)
        Price now: $799.00 — buy today.`,
    },
    expected: { best: { amount: 4999, currency: "USD" }, reason: "outlier_top" },
    opts: { expected_min: 50, expected_max: 10000, expected_currency: "USD" },
  },
];
