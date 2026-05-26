import { describe, expect, it } from "vitest";
import { clientKeyFromHeaders, rateCheck, rateRelease } from "../rate-limit";

describe("rateCheck single-flight", () => {
  it("blocks a second concurrent request from the same key", () => {
    const k = "test-single-flight-" + Math.random();
    expect(rateCheck(k).ok).toBe(true);
    const second = rateCheck(k);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.reason).toBe("single_flight_active");
    rateRelease(k);
  });

  it("allows a new request after release", () => {
    const k = "test-release-" + Math.random();
    expect(rateCheck(k).ok).toBe(true);
    rateRelease(k);
    expect(rateCheck(k).ok).toBe(true);
    rateRelease(k);
  });
});

describe("clientKeyFromHeaders", () => {
  it("prefers x-forwarded-for", () => {
    const h = new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" });
    expect(clientKeyFromHeaders(h)).toBe("ip:1.2.3.4");
  });

  it("falls back to user-agent prefix", () => {
    const h = new Headers({ "user-agent": "Mozilla/5.0 ..." });
    expect(clientKeyFromHeaders(h).startsWith("ua:Mozilla")).toBe(true);
  });
});
