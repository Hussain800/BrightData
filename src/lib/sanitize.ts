// Scrubs anything that looks like a secret out of error strings or URLs
// before they're stored or displayed. Defence-in-depth — adapters should
// never put a secret into a public field in the first place, but if the
// underlying library throws an error containing the WS URL or token, this
// keeps it out of stored RunResults and the UI.

const PATTERNS: Array<[RegExp, string]> = [
  // wss://user:pass@host... or ws://...
  [/wss?:\/\/[^/\s'"`]+@[^\s'"`]+/gi, "wss://[redacted]"],
  // brd-customer-XXX-zone-YYY:PASSWORD
  [/brd-customer-[A-Za-z0-9_\-]+(?:-zone-[A-Za-z0-9_\-]+)?:[^\s@'"`]+/gi, "brd-customer-[redacted]"],
  // Bearer <token> — ALWAYS preserve the "Bearer " prefix so downstream code
  // can still see the auth scheme. Must run before the generic auth=key
  // pattern below (which would otherwise eat "Authorization: Bearer X" whole).
  [/Bearer\s+[A-Za-z0-9_\-\.=]+/gi, "Bearer [redacted]"],
  // generic api_key=... / token=... / password=... but NOT "authorization"
  // alone — "Authorization: Bearer X" is handled by the Bearer rule above.
  [/(api[_-]?key|token|password|secret)\s*[:=]\s*[^\s'"`,&]+/gi, "$1=[redacted]"],
];

export function sanitizeText(input: string | undefined): string | undefined {
  if (!input) return input;
  let out = input;
  for (const [re, sub] of PATTERNS) out = out.replace(re, sub);
  return out;
}
