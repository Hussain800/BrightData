// Server-only utilities. Importing this file from a client component will
// cause a build error, which is intentional.

import crypto from "node:crypto";

export function sha256(input: string | Buffer | Uint8Array): string {
  const h = crypto.createHash("sha256");
  h.update(input as Buffer);
  return "sha256:" + h.digest("hex");
}

export function shortId(prefix = "id"): string {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
}
