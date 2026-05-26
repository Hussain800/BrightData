// Adapter selector. Resolves the best Bright Data capture adapter for a given mode.
//
// Live-mode preference order (per project config):
//   1. Bright Data Browser API   — primary live path. JS-rendered + screenshots.
//   2. Bright Data MCP           — optional; mock fallback on any error.
//   3. Web Unlocker              — MOCK-ONLY for now (payment method required).
//   4. Mock adapter              — never crashes.

import type { RunMode } from "../types";
import type { CaptureAdapter } from "./base";
import { SyntheticAdapter } from "./synthetic";
import { BrightDataMcpAdapter } from "./brightdata-mcp";
import { BrightDataUnlockerAdapter } from "./brightdata-unlocker";
import { BrightDataBrowserAdapter } from "./brightdata-browser";
import { MockAdapter } from "./mock";

export interface AdapterSelectorOptions {
  mode: RunMode;
  preferred?: "browser" | "mcp" | "unlocker";
  uniform_synthetic?: boolean;
}

export function selectAdapter(opts: AdapterSelectorOptions): CaptureAdapter {
  if (opts.mode === "synthetic" || opts.mode === "cached") {
    return new SyntheticAdapter({ uniform: !!opts.uniform_synthetic });
  }

  const browser = new BrightDataBrowserAdapter();
  const mcp = new BrightDataMcpAdapter();
  const unlocker = new BrightDataUnlockerAdapter(); // always mock-only

  // Honour explicit preference when the requested adapter is available.
  if (opts.preferred === "browser" && browser.available()) return browser;
  if (opts.preferred === "mcp" && mcp.available()) return mcp;
  if (opts.preferred === "unlocker" && unlocker.available()) return unlocker;

  // Default live order: Browser API → MCP → Mock.
  if (browser.available()) return browser;
  if (mcp.available()) return mcp;

  // Nothing configured — never crash; the mock returns plausible content
  // so the pipeline keeps demonstrating end-to-end.
  return new MockAdapter("Mock Adapter", "mock");
}

export {
  SyntheticAdapter,
  BrightDataMcpAdapter,
  BrightDataUnlockerAdapter,
  BrightDataBrowserAdapter,
  MockAdapter,
};
export { BrightDataSerpAdapter } from "./brightdata-serp";
