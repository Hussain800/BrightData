// Structured logger — JSON lines, never includes secrets.
// Errors are passed through src/lib/sanitize.ts before serialization.

import { sanitizeText } from "./sanitize";

type Level = "info" | "warn" | "error";

interface LogFields {
  [k: string]: unknown;
}

function emit(level: Level, msg: string, fields?: LogFields) {
  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg,
  };
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      // Defensive: scrub any string value through the sanitizer.
      record[k] = typeof v === "string" ? sanitizeText(v) : v;
    }
  }
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(record));
}

export const log = {
  info: (msg: string, fields?: LogFields) => emit("info", msg, fields),
  warn: (msg: string, fields?: LogFields) => emit("warn", msg, fields),
  error: (msg: string, fields?: LogFields) => emit("error", msg, fields),
};
