// Audit-Grade Mode execution plan (PRD §9.4 + §10.4).
//
// Where Fast Mode runs 11 probes once, Audit-Grade runs 3 replicate blocks
// with randomised probe order and interleaved controls. The point is to
// estimate persistence — does a price differential show up the same way
// across multiple measurement rounds, or is it noise from one snapshot?
//
// Block-level randomization defends against the "you always ran probe X
// last" attack on the methodology.

import type { ProbeProfile } from "./types";

export interface AuditPlan {
  blocks: AuditBlock[];
  total_observations: number;
  block_count: number;
}

export interface AuditBlock {
  index: number;          // 1, 2, 3 …
  profiles: ProbeProfile[]; // ordered (already shuffled, with controls interleaved)
}

const DEFAULT_BLOCKS = 3;

/**
 * Build an Audit-Grade execution plan.
 *
 *  • `blocks` = number of replicate blocks (default 3 per PRD §10.4)
 *  • each block runs every base probe profile once
 *  • within each block, controls are interleaved at fixed positions
 *  • the *non-control* order is shuffled per block using a deterministic
 *    seed derived from `seed_salt` — same input always yields the same
 *    sequence, but adversarial reviewers cannot pre-predict it
 */
export function buildAuditPlan(
  baseProfiles: ProbeProfile[],
  opts: { blocks?: number; seed_salt?: string } = {},
): AuditPlan {
  const blockCount = Math.max(1, Math.min(5, opts.blocks ?? DEFAULT_BLOCKS));
  const seedSalt = opts.seed_salt ?? "jacobi";
  const blocks: AuditBlock[] = [];

  for (let i = 1; i <= blockCount; i++) {
    blocks.push({ index: i, profiles: arrangeBlock(baseProfiles, i, seedSalt) });
  }
  return {
    blocks,
    block_count: blockCount,
    total_observations: blocks.reduce((s, b) => s + b.profiles.length, 0),
  };
}

/** Arrange one block: shuffle non-control probes, interleave ALL controls
 *  at deterministic positions so every control is preserved. */
function arrangeBlock(base: ProbeProfile[], blockIndex: number, salt: string): ProbeProfile[] {
  const controls = base.filter((p) => p.factor_under_test === "control");
  const variable = base.filter((p) => p.factor_under_test !== "control");

  // Deterministic shuffle of variable probes (Fisher-Yates with seeded RNG).
  const rng = mulberry32(hashSeed(`${salt}::block::${blockIndex}`));
  const shuffled = variable.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Interleave all controls at evenly-spaced positions, bracketing the
  // variable probes. Example for 3 controls + 8 variable:
  //   C V V V C V V V C V V
  // PRD §10.4 — every replicate block has controls interleaved with variables.
  const placed: ProbeProfile[] = [];
  const totalControls = controls.length;
  if (totalControls === 0) {
    return shuffled.map((p) => clonePerBlock(p, blockIndex));
  }
  // Compute insertion gaps so controls span the full block.
  const gap = Math.max(1, Math.ceil(shuffled.length / Math.max(1, totalControls)));
  let vi = 0;
  for (let ci = 0; ci < totalControls; ci++) {
    placed.push(clonePerBlock(controls[ci], blockIndex));
    for (let k = 0; k < gap && vi < shuffled.length; k++, vi++) {
      placed.push(clonePerBlock(shuffled[vi], blockIndex));
    }
  }
  // Flush any leftover variables after the last control.
  while (vi < shuffled.length) {
    placed.push(clonePerBlock(shuffled[vi], blockIndex));
    vi++;
  }
  return placed;
}

/** Tag a profile with the block index so observations don't collide on probe id. */
function clonePerBlock(p: ProbeProfile, blockIndex: number): ProbeProfile {
  if (blockIndex === 1) return p;
  return {
    ...p,
    id: `${p.id}.B${blockIndex}`,
    label: `${p.label} · block ${blockIndex}`,
  };
}

/** Tiny seedable PRNG (Mulberry32). Deterministic across platforms. */
function mulberry32(a: number): () => number {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
