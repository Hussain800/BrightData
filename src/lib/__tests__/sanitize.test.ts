import { describe, expect, it } from "vitest";
import { sanitizeText } from "../sanitize";

describe("sanitizeText", () => {
  it("redacts ws:// URLs that contain auth", () => {
    const out = sanitizeText("connect failed: wss://brd-customer-x-zone-y:password123@brd.superproxy.io:9222");
    expect(out).not.toContain("password123");
    expect(out).not.toContain("brd-customer-x-zone-y");
    expect(out).toContain("[redacted]");
  });

  it("redacts Bearer tokens", () => {
    const out = sanitizeText("Authorization: Bearer sk-abcdef12345 was rejected");
    expect(out).not.toContain("sk-abcdef12345");
    expect(out).toContain("Bearer [redacted]");
  });

  it("redacts api_key= / token= shaped query params", () => {
    const out = sanitizeText("GET /x?api_key=SECRET123&foo=bar failed");
    expect(out).not.toContain("SECRET123");
  });

  it("is a no-op for non-secret strings", () => {
    expect(sanitizeText("price differential 38%")).toBe("price differential 38%");
  });

  it("handles undefined gracefully", () => {
    expect(sanitizeText(undefined)).toBeUndefined();
  });
});
