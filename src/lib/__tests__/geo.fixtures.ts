// Fixtures for geoToCountry() — the mapping is asserted by the eventual
// test runner (see Phase 3 — Test suite agent). Listed here so the
// expected behaviour is reviewable in isolation and so future contributors
// know which geo strings JACOBI claims to handle.

import type { SupportedCountry } from "../geo";

export interface GeoFixture {
  /** Raw `profile.geo` string as it would appear on a ProbeProfile. */
  input: string;
  /** Expected ISO alpha-2 country code returned by geoToCountry(). */
  expected: SupportedCountry;
  /** One-line rationale — helpful in test failure messages. */
  why: string;
}

export const GEO_FIXTURES: GeoFixture[] = [
  {
    input: "US-NY",
    expected: "us",
    why: "US state-prefixed identity → country code only",
  },
  {
    input: "US-CA",
    expected: "us",
    why: "Intra-US state codes collapse to a single country",
  },
  {
    input: "US-IA",
    expected: "us",
    why: "Iowa is still US for BD proxy routing",
  },
  {
    input: "GB",
    expected: "gb",
    why: "Plain ISO code → lowercased",
  },
  {
    input: "IN-MH",
    expected: "in",
    why: "Indian state prefix → IN country",
  },
  {
    input: "DE",
    expected: "de",
    why: "Plain Germany ISO code",
  },
];
