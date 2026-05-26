// Layered price extractor. Tries JSON-LD, meta tags, common patterns, and
// labelled candidates in order. PRD §18.
//
// ExtractResult.reason values:
//   - "ok"               — best candidate has a clear price label or trusted method
//   - "no_price_found"   — no numeric candidate survived filters
//   - "no_price_label"   — candidates exist but none have label proximity / trusted method
//   - "low_confidence"   — best candidate present but final confidence < 0.7
//   - "outlier_top"      — top candidate is > 5x the runner-up (likely MSRP vs sale, or junk)
//   - "blocked_by_antibot" — landing page is a Cloudflare / captcha / verification interstitial

import type { PriceCandidate } from "./types";

const CURRENCY_SYMBOLS: Record<string, string> = {
  "$": "USD",
  "US$": "USD",
  "USD": "USD",
  "€": "EUR",
  "EUR": "EUR",
  "£": "GBP",
  "GBP": "GBP",
  "¥": "JPY",
  "JPY": "JPY",
  "₹": "INR",
  "INR": "INR",
  "C$": "CAD",
  "CAD": "CAD",
  "A$": "AUD",
  "AUD": "AUD",
};

// Label terms that boost confidence — a price near these is likely the real price.
const HINT_TOTAL = /(total|grand total|order total|amount due|you pay|final price|checkout total|price)/i;
// Per-unit hints (per night, per item) — useful for hotels and ticketing.
const HINT_PER_UNIT = /(per night|per item|per person|per stay|each)/i;
// ANTI_HINT — terms whose proximity disqualifies a candidate. Expanded to cover
// review counts, shipping minimums, add-on fees, time/dates, support/contact,
// ray-ids, cookies, installments. Uses word boundaries to avoid partial matches.
const ANTI_HINT = /\b(rating|reviews?|stars|out of \d+|inventory|in ?stock|left|saved|off|discount|%|shipping|orders over|fee|change fee|add(?:[- ]?on|[- ]?seat|[- ]?bag)?|optional|extra|seat|miles|points|days?|hours?|ray ?id|cookies?|expire|support|contact|phone|tel|address|po box|order #|invoice|tracking|estimated|since|installments?)\b/i;

// Anti-bot interstitial fingerprints — Cloudflare, Akamai, Incapsula, captcha pages.
// Any match aborts extraction and surfaces a "blocked_by_antibot" reason upstream.
const ANTI_BOT_PATTERN = /cloudflare|cf-?ray|just a moment|verify you are human|captcha|attention required|access denied|enable javascript and cookies|please enable cookies|are you a robot|incapsula|<title>(?:Just a moment|Access denied|Attention Required)/i;

// Money-shaped numeric pattern: integer (up to 6 digits, with optional thousands
// separators) OR decimal with exactly 1-2 fractional digits. Kills "3,500 days",
// "1,200,000 reviews", "ray id 91234". Captures comma-grouped or dot-grouped
// integers like 1,234 / 1.234 and decimals like 19.99 / 1.234,56.
const MONEY_NUMBER = /(?:\d{1,3}(?:[.,]\d{3}){1,3}(?:[.,]\d{1,2})?|\d{1,6}(?:[.,]\d{1,2})?)/;

interface ExtractOptions {
  expected_min?: number;
  expected_max?: number;
  expected_currency?: string;
}

export interface ExtractResult {
  best?: PriceCandidate;
  candidates: PriceCandidate[];
  confidence: number;
  reason: string;
}

export function extractPrice(
  source: { markdown?: string; html?: string; raw_json?: Record<string, unknown> },
  opts: ExtractOptions = {}
): ExtractResult {
  const min = opts.expected_min ?? 0.5;
  const max = opts.expected_max ?? 1_000_000;
  const expectedCurrency = opts.expected_currency || "USD";

  // 0. Anti-bot gate — if either body looks like a verification interstitial, bail.
  const antibotProbe = `${source.markdown || ""}\n${source.html || ""}`;
  if (antibotProbe.trim() && ANTI_BOT_PATTERN.test(antibotProbe)) {
    return { best: undefined, candidates: [], confidence: 0, reason: "blocked_by_antibot" };
  }

  const candidates: PriceCandidate[] = [];

  // 1. raw_json explicit price (synthetic adapter)
  if (source.raw_json?.price && typeof source.raw_json.price === "object") {
    const p = source.raw_json.price as { amount?: number; currency?: string; formatted?: string };
    if (typeof p.amount === "number" && p.amount >= min && p.amount <= max) {
      candidates.push({
        amount: p.amount,
        currency: p.currency || expectedCurrency,
        raw_text: p.formatted || String(p.amount),
        context_before: "",
        context_after: "",
        extraction_method: "synthetic",
        confidence: 0.99,
      });
    }
  }

  // 2. JSON-LD in HTML
  if (source.html) {
    const ldMatches = source.html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
    for (const m of ldMatches) {
      try {
        const data = JSON.parse(m[1]);
        const items = Array.isArray(data) ? data : [data];
        for (const item of items) {
          const offers = item?.offers;
          const offer = Array.isArray(offers) ? offers[0] : offers;
          const price = offer?.price ?? item?.price;
          const currency = offer?.priceCurrency ?? item?.priceCurrency ?? expectedCurrency;
          const amt = typeof price === "string" ? parseFloat(price) : typeof price === "number" ? price : NaN;
          if (Number.isFinite(amt) && amt >= min && amt <= max) {
            candidates.push({
              amount: amt,
              currency,
              raw_text: String(price),
              context_before: "JSON-LD offer",
              context_after: "",
              extraction_method: "json_ld",
              confidence: 0.97,
            });
          }
        }
      } catch {
        // ignore malformed json-ld
      }
    }

    // 3. OpenGraph / meta tags
    const metaPrice = source.html.match(/<meta[^>]+(?:og:price:amount|product:price:amount|twitter:data1)["'][^>]*content=["']([^"']+)["']/i);
    if (metaPrice) {
      const amt = parseFloat(metaPrice[1].replace(/[^0-9.]/g, ""));
      if (Number.isFinite(amt) && amt >= min && amt <= max) {
        candidates.push({
          amount: amt,
          currency: expectedCurrency,
          raw_text: metaPrice[1],
          context_before: "meta og:price",
          context_after: "",
          extraction_method: "meta_tag",
          confidence: 0.9,
        });
      }
    }
  }

  // 4. Markdown / text patterns
  const text = source.markdown || stripHtml(source.html || "");
  if (text) {
    // Currency-symbol patterns: $1,234.56  |  €1.234,56  |  $1234. Uses a
    // money-shaped number to avoid latching onto "3,500 days" or "ray id 91234".
    const symRegex = new RegExp(`([\\$€£¥₹])\\s?(${MONEY_NUMBER.source})`, "g");
    let m: RegExpExecArray | null;
    while ((m = symRegex.exec(text)) !== null) {
      const symbol = m[1];
      const raw = m[2];
      const amount = parseNumeric(raw);
      if (!Number.isFinite(amount)) continue;
      if (amount < min || amount > max) continue;
      const start = Math.max(0, m.index - 40);
      const end = Math.min(text.length, m.index + m[0].length + 40);
      const before = text.slice(start, m.index);
      const after = text.slice(m.index + m[0].length, end);
      // Adjacency-ranked rejection: when both a label and noise appear in
      // the 20-char window immediately before the price, whichever is closer
      // to the price wins. "Contact us... Price: $29.99" → label wins.
      // "$25 seat selection (fee)" → noise wins.
      const immediateBefore = before.slice(-20);
      const immediateAfter = after.slice(0, 20);
      const labelPosBefore = lastMatchIndex(immediateBefore, HINT_TOTAL_OR_UNIT);
      const noisePosBefore = lastMatchIndex(immediateBefore, ANTI_HINT);
      const labelImmediatelyBefore = labelPosBefore >= 0;
      const noiseImmediatelyAfter = ANTI_HINT.test(immediateAfter);

      // If noise is immediately before AND no label is closer to the price, reject.
      if (noisePosBefore >= 0 && noisePosBefore > labelPosBefore) continue;
      if (!labelImmediatelyBefore && noiseImmediatelyAfter) continue;
      if (!labelImmediatelyBefore && (ANTI_HINT.test(before) || ANTI_HINT.test(after))) continue;
      const hasTotalHint =
        labelImmediatelyBefore || HINT_TOTAL.test(before) || HINT_TOTAL.test(after);
      const hasPerUnitHint = HINT_PER_UNIT.test(before) || HINT_PER_UNIT.test(after);
      const hintScore = (hasTotalHint ? 0.15 : 0) + (hasPerUnitHint ? 0.05 : 0);
      candidates.push({
        amount,
        currency: CURRENCY_SYMBOLS[symbol] || expectedCurrency,
        raw_text: m[0],
        context_before: before.trim(),
        context_after: after.trim(),
        extraction_method: hasTotalHint ? "regex_total" : "regex_currency",
        confidence: 0.6 + hintScore,
      });
    }

    // Word currency e.g. "USD 1,234.56" — same money-shape guard.
    const wordRegex = new RegExp(`(USD|EUR|GBP|JPY|INR|CAD|AUD)\\s?(${MONEY_NUMBER.source})`, "g");
    while ((m = wordRegex.exec(text)) !== null) {
      const amount = parseNumeric(m[2]);
      if (!Number.isFinite(amount) || amount < min || amount > max) continue;
      const before = text.slice(Math.max(0, m.index - 30), m.index);
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 30);
      if (ANTI_HINT.test(before) || ANTI_HINT.test(after)) continue;
      candidates.push({
        amount,
        currency: m[1],
        raw_text: m[0],
        context_before: before.trim(),
        context_after: after.trim(),
        extraction_method: "regex_currency",
        confidence: 0.7,
      });
    }
  }

  if (candidates.length === 0) {
    return { candidates: [], confidence: 0, reason: "no_price_found" };
  }

  // Sort and pick best.
  candidates.sort((a, b) => b.confidence - a.confidence);
  const best = candidates[0];

  // Label-proximity gate: only allow "best" if a trusted method OR a HINT hit.
  const trustedMethods = new Set(["synthetic", "json_ld", "meta_tag"]);
  const isTrusted = trustedMethods.has(best.extraction_method);
  const labelNearby =
    HINT_TOTAL.test(best.context_before) ||
    HINT_TOTAL.test(best.context_after) ||
    HINT_PER_UNIT.test(best.context_before) ||
    HINT_PER_UNIT.test(best.context_after);
  if (!isTrusted && !labelNearby) {
    return { best: undefined, candidates, confidence: 0, reason: "no_price_label" };
  }

  // Penalise if multiple candidates with very different amounts.
  const uniques = Array.from(new Set(candidates.map((c) => Math.round(c.amount * 100)))).sort((a, b) => a - b);
  let confidence = best.confidence;
  let outlierReason = "";
  if (uniques.length > 1) {
    const spread = (uniques[uniques.length - 1] - uniques[0]) / Math.max(uniques[0], 1);
    if (spread > 0.05) confidence -= 0.15;
  }
  // Outlier guard: if top candidate is wildly larger than runner-up, ease confidence.
  if (candidates.length >= 2) {
    const top = candidates[0].amount;
    const second = candidates[1].amount;
    if (second > 0 && top > 5 * second) {
      confidence -= 0.25;
      outlierReason = "outlier_top";
    }
  }
  if (best.currency !== expectedCurrency) confidence -= 0.1;
  confidence = Math.max(0, Math.min(1, confidence));

  const reason = outlierReason || (confidence >= 0.7 ? "ok" : "low_confidence");
  return {
    best,
    candidates,
    confidence,
    reason,
  };
}

// Combined HINT pattern used by the adjacency-ranking helper below.
const HINT_TOTAL_OR_UNIT = /(total|grand total|order total|amount due|you pay|final price|checkout total|price|per night|per item|per person|per stay|each)/i;

/** Return the index of the LAST match of `pattern` in `s`, or -1 if none.
 *  Used to rank adjacency: a later match is closer to the candidate. */
function lastMatchIndex(s: string, pattern: RegExp): number {
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
  let last = -1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    last = m.index;
    if (m.index === re.lastIndex) re.lastIndex++; // protect against zero-width
  }
  return last;
}

function parseNumeric(s: string): number {
  // Handle European format "1.234,56" vs US "1,234.56".
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      return parseFloat(s.replace(/\./g, "").replace(",", "."));
    }
    return parseFloat(s.replace(/,/g, ""));
  }
  if (s.includes(",")) {
    const parts = s.split(",");
    if (parts[parts.length - 1].length === 2) {
      // ",dd" looks like decimals
      return parseFloat(s.replace(/,/g, "."));
    }
    return parseFloat(s.replace(/,/g, ""));
  }
  return parseFloat(s);
}

function stripHtml(html: string): string {
  return html
    // Drop strike-through nodes BEFORE the tag-flatten step so MSRPs don't
    // survive as orphan numbers (`<s>$3,499</s>` → gone, not `$3,499`).
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(s|del|strike)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    // Elements whose inline style or class indicates line-through formatting.
    .replace(/<([a-zA-Z][\w-]*)\b[^>]*(?:class|style)=["'][^"']*line-through[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
