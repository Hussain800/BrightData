// Bright Data Web Unlocker adapter — FUTURE / MOCK-ONLY.
//
// Reason: Web Unlocker requires a Bright Data payment method on file. Until
// that is configured, this adapter is forced into mock mode regardless of
// whether BRIGHTDATA_UNLOCKER_ZONE is set. The adapter is kept in the
// codebase so the live REST path can be re-enabled by deleting the early
// return below once payment is set up.
//
// JACOBI's live capture path is the Browser API (see brightdata-browser.ts).
// Do not block any feature on this adapter being available.

import type { CaptureAdapter, CaptureRequest, CaptureResponse } from "./base";
import { MockAdapter } from "./mock";

export class BrightDataUnlockerAdapter implements CaptureAdapter {
  readonly name = "Web Unlocker" as const;
  readonly capture_method = "web_unlocker" as const;
  private fallback = new MockAdapter("Web Unlocker", "web_unlocker");

  /**
   * Always returns false. Web Unlocker requires a payment method on the
   * Bright Data account; until that is configured we run in mock mode.
   */
  available(): boolean {
    return false;
  }

  async capture(req: CaptureRequest): Promise<CaptureResponse> {
    const r = await this.fallback.capture(req);
    r.error_code = "unlocker_disabled";
    r.error_message =
      "Web Unlocker is configured for mock mode only (Bright Data payment method required to enable live).";
    return r;
  }
}
