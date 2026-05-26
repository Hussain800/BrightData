import { describe, expect, it } from "vitest";
import { applyCountryToUrl, geoToCountry, isCountryTemplated } from "../geo";
import { GEO_FIXTURES } from "./geo.fixtures";

describe("geoToCountry", () => {
  for (const fx of GEO_FIXTURES) {
    it(`${fx.input} -> ${fx.expected} (${fx.why})`, () => {
      expect(geoToCountry(fx.input)).toBe(fx.expected);
    });
  }

  it("returns us for unknown / empty input", () => {
    expect(geoToCountry("")).toBe("us");
    expect(geoToCountry(undefined as unknown as string)).toBe("us");
    expect(geoToCountry("ZZ-XX")).toBe("us");
  });
});

describe("isCountryTemplated", () => {
  it("detects {country} placeholder", () => {
    expect(isCountryTemplated("wss://brd-customer-x-zone-{country}_browser:p@host:9222")).toBe(true);
  });
  it("returns false for bare WS URLs", () => {
    expect(isCountryTemplated("wss://brd-customer-x-zone-us_browser:p@host:9222")).toBe(false);
  });
});

describe("applyCountryToUrl", () => {
  it("substitutes the country placeholder", () => {
    const out = applyCountryToUrl("wss://x-zone-{country}_b:p@h:9222", "gb");
    expect(out).toBe("wss://x-zone-gb_b:p@h:9222");
  });
  it("is a no-op for non-templated URLs", () => {
    const out = applyCountryToUrl("wss://x-zone-us:p@h:9222", "us");
    expect(out).toBe("wss://x-zone-us:p@h:9222");
  });
});
