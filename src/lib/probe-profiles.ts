// 11-probe OVAT (one-variable-at-a-time) Fast Mode matrix.
// Spec: PRD section 10.1.
//
// Optionally extended with a 5th factor — network class — when
// `buildOvatProfiles({ include_network: true })`. This adds three more probes
// (datacenter / mobile_4g / mobile_5g) so JACOBI can audit how a target
// price-discriminates based on the proxy connection class itself, which is
// the Bright Data network's distinctive showpiece.

import type { CaptureMethod, NetworkClass, ProbeProfile } from "./types";

const UA = {
  mac_chrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  iphone_safari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  android_chrome:
    "Mozilla/5.0 (Linux; Android 10; SM-G960U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
};

export interface BuildProfilesOptions {
  capture_method?: CaptureMethod;
  baseline_geo?: string;
  high_geo?: string;
  low_geo?: string;
  /** When true, append 3 network-class probes (datacenter, mobile_4g, mobile_5g)
   *  to the 11-probe OVAT matrix, making it 14 probes total. The residential
   *  class is implicitly the baseline. */
  include_network?: boolean;
}

/**
 * Build the 11-probe OVAT matrix described in PRD §10.1.
 * P0 baseline, P1/P2 geo, P3/P4 device, P5/P6 cookie, P7/P8 referrer, P9/P10 controls.
 */
export function buildOvatProfiles(opts: BuildProfilesOptions = {}): ProbeProfile[] {
  const capture_method = opts.capture_method ?? "mcp_markdown";
  const baseline_geo = opts.baseline_geo ?? "US-NY";
  const high_geo = opts.high_geo ?? "US-CA"; // higher-cost market proxy
  const low_geo = opts.low_geo ?? "US-IA"; // lower-cost market proxy

  const base = {
    locale: "en-US",
    currency: "USD",
    headers: {},
    account_state: "guest" as const,
    capture_method,
    // Default network class for the standard 11 probes: residential — that's
    // what an average buyer's connection looks like to the target. Network
    // class is varied only by the dedicated network-factor probes below.
    network_class: "residential" as NetworkClass,
  };

  const profiles: ProbeProfile[] = [
    {
      id: "P0",
      label: "Baseline — Mac · NY · fresh · direct",
      factor_under_test: "control",
      factor_state: "baseline",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P1",
      label: "Geo HIGH — Mac · CA · fresh · direct",
      factor_under_test: "geo",
      factor_state: "high",
      geo: high_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P2",
      label: "Geo LOW — Mac · IA · fresh · direct",
      factor_under_test: "geo",
      factor_state: "low",
      geo: low_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P3",
      label: "Device HIGH — iPhone Safari · NY",
      factor_under_test: "device",
      factor_state: "high",
      geo: baseline_geo,
      user_agent: UA.iphone_safari,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P4",
      label: "Device LOW — Android Chrome · NY",
      factor_under_test: "device",
      factor_state: "low",
      geo: baseline_geo,
      user_agent: UA.android_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P5",
      label: "Cookie HIGH — aged · high-intent · NY",
      factor_under_test: "cookie",
      factor_state: "high",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "aged",
      ...base,
    },
    {
      id: "P6",
      label: "Cookie LOW — fresh · NY",
      factor_under_test: "cookie",
      factor_state: "low",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P7",
      label: "Referrer HIGH — aggregator · NY",
      factor_under_test: "referrer",
      factor_state: "high",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "aggregator",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P8",
      label: "Referrer LOW — direct · NY",
      factor_under_test: "referrer",
      factor_state: "low",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P9",
      label: "Control 1 — baseline repeat",
      factor_under_test: "control",
      factor_state: "control",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
    {
      id: "P10",
      label: "Control 2 — baseline repeat",
      factor_under_test: "control",
      factor_state: "control",
      geo: baseline_geo,
      user_agent: UA.mac_chrome,
      referrer: "direct",
      cookie_state: "fresh",
      ...base,
    },
  ];

  if (opts.include_network) {
    // Network-class factor probes. The "baseline" residential state is the
    // standard 11 probes above. Here we vary network class while holding
    // identity constant, so any price spread is attributable to the proxy
    // network the target sees, not to user identity.
    profiles.push(
      {
        id: "P11",
        label: "Network DATACENTER — Mac · NY · fresh · direct",
        factor_under_test: "network",
        factor_state: "low",
        geo: baseline_geo,
        user_agent: UA.mac_chrome,
        referrer: "direct",
        cookie_state: "fresh",
        ...base,
        network_class: "datacenter",
      },
      {
        id: "P12",
        label: "Network MOBILE 4G — iPhone Safari · NY",
        factor_under_test: "network",
        factor_state: "high",
        geo: baseline_geo,
        user_agent: UA.iphone_safari,
        referrer: "direct",
        cookie_state: "fresh",
        ...base,
        network_class: "mobile_4g",
      },
      {
        id: "P13",
        label: "Network MOBILE 5G — iPhone Safari · NY · high-intent",
        factor_under_test: "network",
        factor_state: "high",
        geo: baseline_geo,
        user_agent: UA.iphone_safari,
        referrer: "direct",
        cookie_state: "aged",
        ...base,
        network_class: "mobile_5g",
      },
    );
  }

  return profiles;
}

export const FACTORS = ["geo", "device", "cookie", "referrer", "network"] as const;
export type Factor = (typeof FACTORS)[number];

/** Pretty label for a network class — used in trace badges and charts. */
export function networkClassLabel(c: NetworkClass): string {
  switch (c) {
    case "datacenter": return "Datacenter";
    case "residential": return "Residential";
    case "mobile_4g": return "Mobile 4G";
    case "mobile_5g": return "Mobile 5G";
  }
}
