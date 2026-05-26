// Mock adapter used when Bright Data credentials are absent.
// Returns plausible-looking markdown so the rest of the pipeline can run.

import type { CaptureAdapter, CaptureRequest, CaptureResponse } from "./base";
import type { BrightDataTool, CaptureMethod } from "../types";

export class MockAdapter implements CaptureAdapter {
  readonly name: BrightDataTool;
  readonly capture_method: CaptureMethod;

  constructor(name: BrightDataTool = "Mock Adapter", capture_method: CaptureMethod = "mock") {
    this.name = name;
    this.capture_method = capture_method;
  }

  available() {
    return true;
  }

  async capture(req: CaptureRequest): Promise<CaptureResponse> {
    const started = Date.now();
    await new Promise((r) => setTimeout(r, 50 + Math.floor(Math.random() * 120)));

    const stable = Math.round((49 + (hash(req.url + req.profile.geo) % 700) / 100) * 100) / 100;
    const markdown = `# ${req.profile.label}\n\nPrice: **$${stable.toFixed(2)}** USD\n\nMock content for offline development.`;

    return {
      status: "success",
      url: req.url,
      final_url: req.url,
      content_type: "text/html",
      markdown,
      html: `<html><body><h1>Mock</h1><p class="price">$${stable.toFixed(2)}</p></body></html>`,
      response_time_ms: Date.now() - started,
      status_code: 200,
      tool_name: this.name,
      capture_method: this.capture_method,
      provider: "mock",
    };
  }
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
