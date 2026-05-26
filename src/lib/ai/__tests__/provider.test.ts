import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pickProvider, providerStatus, streamChat } from "../provider";

const ORIG_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIG_ENV };
});

describe("pickProvider", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.JACOBI_AI_PROVIDER;
  });

  it("falls back to mock when nothing is configured", () => {
    expect(pickProvider()).toBe("mock");
  });
  it("prefers gemini when GEMINI_API_KEY is set", () => {
    process.env.GEMINI_API_KEY = "x";
    expect(pickProvider()).toBe("gemini");
  });
  it("uses groq when GROQ_API_KEY is set and gemini isn't", () => {
    process.env.GROQ_API_KEY = "x";
    expect(pickProvider()).toBe("groq");
  });
  it("honours explicit JACOBI_AI_PROVIDER override", () => {
    process.env.GEMINI_API_KEY = "x";
    process.env.JACOBI_AI_PROVIDER = "mock";
    expect(pickProvider()).toBe("mock");
  });
});

describe("providerStatus", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.JACOBI_AI_PROVIDER;
    delete process.env.JACOBI_GEMINI_MODEL;
  });

  it("reports the active provider, model, and configured flag", () => {
    process.env.GEMINI_API_KEY = "x";
    const s = providerStatus();
    expect(s.active).toBe("gemini");
    expect(s.model).toBe("gemini-2.5-flash");
    expect(s.configured).toBe(true);
  });
  it("never includes the raw key in the status object", () => {
    process.env.GEMINI_API_KEY = "SUPER_SECRET_KEY";
    const s = providerStatus() as unknown as Record<string, unknown>;
    expect(JSON.stringify(s)).not.toContain("SUPER_SECRET_KEY");
  });
});

describe("streamChat mock provider", () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    process.env.JACOBI_AI_PROVIDER = "mock";
  });

  it("never claims discrimination in its template", async () => {
    let out = "";
    for await (const chunk of streamChat("Did this prove discrimination?", { run: { id: "r1" }, findings: { audit_score: 50, label: "exploratory" }, observations_summary: { included: 5, excluded: 2 }, mode: "synthetic" })) {
      out += chunk;
    }
    expect(out.toLowerCase()).not.toContain("proved discrimination");
    expect(out.toLowerCase()).not.toContain("illegal discrimination");
    expect(out.toLowerCase()).toContain("exploratory");
  });
});
