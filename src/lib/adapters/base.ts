// Bright Data adapter interface. Every adapter normalises to one shape.
// PRD §17.2.

import type { BrightDataTool, CaptureMethod, ProbeProfile } from "../types";

export interface CaptureRequest {
  url: string;
  profile: ProbeProfile;
  timeout_ms?: number;
}

export interface CaptureResponse {
  status: "success" | "blocked" | "timeout" | "error";
  url: string;
  final_url?: string;
  content_type?: string;
  markdown?: string;
  html?: string;
  screenshot_data_url?: string;
  raw_json?: Record<string, unknown>;
  response_time_ms: number;
  status_code?: number;
  tool_name: BrightDataTool;
  capture_method: CaptureMethod;
  provider: "brightdata" | "synthetic" | "mock";
  bd_request_id?: string;
  error_code?: string;
  error_message?: string;
  /** ISO country code the proxy network actually routed through, when known. */
  routed_country?: string;
  /** Bright Data network class the proxy actually routed through. */
  routed_network_class?: string;
  /** Adapter-surfaced advisory string (e.g. "geo_not_differentiated"). */
  geo_warning?: string;
}

export interface CaptureAdapter {
  readonly name: BrightDataTool;
  readonly capture_method: CaptureMethod;
  available(): boolean;
  capture(req: CaptureRequest): Promise<CaptureResponse>;
}

export function isAdapterConfigured(envVarNames: string[]): boolean {
  return envVarNames.every((k) => {
    const v = process.env[k];
    return typeof v === "string" && v.trim().length > 0;
  });
}
