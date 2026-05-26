import { describe, expect, it } from "vitest";
import { extractPrice } from "../price-extractor";
import { PRICE_EXTRACTOR_FIXTURES } from "../price-extractor.fixtures";

describe("extractPrice — hardening fixtures", () => {
  for (const fx of PRICE_EXTRACTOR_FIXTURES) {
    it(fx.name, () => {
      const out = extractPrice(fx.input, fx.opts);
      expect(out.reason).toBe(fx.expected.reason);
      if (fx.expected.best === undefined) {
        expect(out.best).toBeUndefined();
      } else {
        expect(out.best?.amount).toBe(fx.expected.best.amount);
        expect(out.best?.currency).toBe(fx.expected.best.currency);
      }
    });
  }
});

describe("extractPrice — explicit guards", () => {
  it("rejects naked numbers with no currency symbol", () => {
    const out = extractPrice({ markdown: "Just text with 1234567" });
    expect(out.best).toBeUndefined();
    expect(out.reason).toBe("no_price_found");
  });

  it("trips antibot gate on captcha keyword", () => {
    const out = extractPrice({
      markdown: "Please complete the captcha challenge.",
      html: "<p>Captcha required</p>",
    });
    expect(out.reason).toBe("blocked_by_antibot");
  });

  it("ignores phone-number-shaped numbers without $ prefix", () => {
    const out = extractPrice({
      markdown: "Contact us at +1 415 555 9876 for support. Price: $29.99 today.",
      // No real "Total" hint near $29 but "Price" hits HINT_TOTAL via the
      // alternation `(...|price)`.
    });
    expect(out.best?.amount).toBe(29.99);
  });

  it("currency mismatch downgrades confidence but still returns the candidate", () => {
    const out = extractPrice(
      { markdown: "Final price: £29.99" },
      { expected_currency: "USD" },
    );
    expect(out.best?.currency).toBe("GBP");
    expect(out.confidence).toBeLessThan(0.7);
  });
});
