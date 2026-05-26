// Synthetic adapter — deterministic positive-control target.

import { priceSynthetic } from "../synthetic-target";
import type { CaptureAdapter, CaptureRequest, CaptureResponse } from "./base";

export class SyntheticAdapter implements CaptureAdapter {
  readonly name = "Synthetic Adapter" as const;
  readonly capture_method = "synthetic" as const;
  private uniform: boolean;

  constructor(opts?: { uniform?: boolean }) {
    this.uniform = !!opts?.uniform;
  }

  available() {
    return true;
  }

  async capture(req: CaptureRequest): Promise<CaptureResponse> {
    const started = Date.now();
    // Simulate small latency for demo realism.
    await new Promise((r) => setTimeout(r, 30 + Math.floor(Math.random() * 80)));

    const result = priceSynthetic(req.profile, { jitter: true, uniform: this.uniform });
    const elapsed = Date.now() - started;

    return {
      status: "success",
      url: req.url,
      final_url: req.url,
      content_type: "text/html",
      markdown: result.markdown,
      html: result.html,
      raw_json: result.raw_json,
      response_time_ms: elapsed,
      status_code: 200,
      tool_name: this.name,
      capture_method: this.capture_method,
      provider: "synthetic",
    };
  }
}
