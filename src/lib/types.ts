// JACOBI core type contracts. Shared by frontend and API routes.

export type TargetType =
  | "retail"
  | "hotel"
  | "travel"
  | "ticketing"
  | "service"
  | "synthetic";

export type RunMode = "synthetic" | "cached" | "fast_live" | "audit_preview";

export type RunStatus =
  | "queued"
  | "running"
  | "completed"
  | "partial_failure"
  | "failed"
  | "demo_cached";

export type ObservationStatus =
  | "queued"
  | "running"
  | "success"
  | "blocked"
  | "failed"
  | "timeout"
  | "parse_low_confidence";

export type ClaimTier =
  | "synthetic"
  | "exploratory"
  | "repeated"
  | "inconclusive";

export type CaptureMethod =
  | "synthetic"
  | "mock"
  | "mcp_markdown"
  | "web_unlocker"
  | "browser_api"
  | "scraper_api"
  | "serp_api";

export type BrightDataTool =
  | "Synthetic Adapter"
  | "Cached Snapshot"
  | "Mock Adapter"
  | "Bright Data MCP"
  | "Web Unlocker"
  | "Browser API"
  | "SERP API"
  | "Web Scraper API";

export interface Target {
  id: string;
  name: string;
  url: string;
  domain?: string;
  target_type: TargetType;
  canonical_item_id?: string;
  expected_currency: string;
  expected_price_min: number;
  expected_price_max: number;
  notes?: string;
  created_at: string;
}

/** Bright Data proxy network class — the *kind* of connection the target sees.
 *  - datacenter: cheap, fast, often flagged as a bot/scraper
 *  - residential: home ISP IP, indistinguishable from a real consumer
 *  - mobile_4g / mobile_5g: cellular IP, often associated with on-the-go buyers
 *
 *  Sites commonly price-discriminate on this signal: datacenter gets a
 *  "loss-leader" rate (assumed scraper), residential gets the average rate,
 *  mobile (especially 5G premium) gets the highest rate (assumed high-intent
 *  on-the-go buyer). JACOBI's network-class factor measures exactly that. */
export type NetworkClass = "datacenter" | "residential" | "mobile_4g" | "mobile_5g";

export interface ProbeProfile {
  id: string;
  label: string;
  factor_under_test: string;
  factor_state: "baseline" | "high" | "low" | "control";
  geo: string;
  locale: string;
  currency: string;
  user_agent: string;
  referrer: string;
  cookie_state: "fresh" | "aged" | "high_intent";
  account_state: "guest" | "synthetic_account";
  /** Which Bright Data proxy network class to route this probe through. */
  network_class: NetworkClass;
  capture_method: CaptureMethod;
  headers: Record<string, string>;
}

export interface ToolTrace {
  provider: "brightdata" | "synthetic" | "mock";
  tool_name: BrightDataTool;
  request_summary: string;
  response_status: string;
  response_time_ms: number;
  bd_request_id?: string;
  error?: string;
  /** ISO country code the proxy actually routed through, if known. */
  routed_country?: string;
  /** Bright Data network class the proxy actually routed through. */
  routed_network_class?: string;
  /** Adapter advisory ("geo_not_differentiated", etc.) surfaced for users. */
  warning?: string;
}

export interface EvidenceArtifact {
  observation_id: string;
  screenshot_data_url?: string;
  markdown?: string;
  html_snippet?: string;
  raw_json?: Record<string, unknown>;
  page_title?: string;
  source_url: string;
  final_url?: string;
  markdown_hash?: string;
  html_hash?: string;
  screenshot_hash?: string;
  raw_json_hash?: string;
  evidence_complete: boolean;
}

export interface PriceCandidate {
  amount: number;
  currency: string;
  raw_text: string;
  context_before: string;
  context_after: string;
  extraction_method:
    | "synthetic"
    | "json_ld"
    | "meta_tag"
    | "regex_total"
    | "regex_currency"
    | "regex_fallback";
  confidence: number;
}

export interface Observation {
  id: string;
  run_id: string;
  target_id: string;
  probe_profile_id: string;
  probe_label: string;
  factor_under_test: string;
  factor_state: ProbeProfile["factor_state"];
  /** Network class this probe was supposed to route through (from the profile). */
  network_class: NetworkClass;
  status: ObservationStatus;
  observed_price?: number;
  currency?: string;
  fees_visible: boolean;
  parser_confidence?: number;
  response_time_ms?: number;
  capture_method: CaptureMethod;
  brightdata_tool: BrightDataTool;
  tool_trace: ToolTrace;
  evidence: EvidenceArtifact;
  candidates: PriceCandidate[];
  error_code?: string;
  error_message?: string;
  captured_at: string;
}

export interface Finding {
  factor: string;
  baseline_price: number;
  high_state_price?: number;
  low_state_price?: number;
  delta_abs: number;
  delta_pct: number;
  effect_score: number;
  persistence_score: number;
  specificity_score: number;
  evidence_score: number;
  audit_score: number;
  confidence_label: string;
  /** Currency the price fields above are denominated in (baseline currency of
   * the run that produced this finding). Optional for backward compatibility;
   * renderers should fall back to `run.target.expected_currency` when absent. */
  currency?: string;
  alternative_explanations: string[];
}

export interface ExperimentRun {
  id: string;
  target: Target;
  mode: RunMode;
  status: RunStatus;
  claim_tier: ClaimTier;
  started_at: string;
  finished_at?: string;
  total_observations: number;
  successful_observations: number;
  failed_observations: number;
  control_stability?: number;
  control_baseline_price?: number;
  price_min?: number;
  price_max?: number;
  price_median?: number;
  price_differential_index?: number;
  price_differential_pct?: number;
  audit_score?: number;
  confidence_label: string;
  limitations: string[];
  alternative_explanations: string[];
}

export interface RunResult extends ExperimentRun {
  observations: Observation[];
  findings: Finding[];
  tool_trace_summary: Array<{
    tool_name: BrightDataTool;
    count: number;
    avg_response_time_ms: number;
    success_rate: number;
  }>;
}

export interface CaseFile {
  id: string;
  run_id: string;
  format: "html" | "markdown";
  content: string;
  content_hash: string;
  created_at: string;
}

export interface DemoScenario {
  id: string;
  name: string;
  description: string;
  recommended?: boolean;
  preview_audit_score: number;
  preview_label: string;
}
