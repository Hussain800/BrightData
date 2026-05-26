import { describe, expect, it } from "vitest";
import { buildAuditPlan } from "../audit-mode";
import { buildOvatProfiles } from "../probe-profiles";

describe("buildAuditPlan", () => {
  const base = buildOvatProfiles();

  it("emits 3 blocks by default, each with all base profiles", () => {
    const plan = buildAuditPlan(base);
    expect(plan.block_count).toBe(3);
    expect(plan.blocks).toHaveLength(3);
    expect(plan.total_observations).toBe(base.length * 3);
    for (const block of plan.blocks) {
      expect(block.profiles).toHaveLength(base.length);
    }
  });

  it("respects custom block counts within 1..5", () => {
    expect(buildAuditPlan(base, { blocks: 1 }).block_count).toBe(1);
    expect(buildAuditPlan(base, { blocks: 5 }).block_count).toBe(5);
    expect(buildAuditPlan(base, { blocks: 999 }).block_count).toBe(5);
    expect(buildAuditPlan(base, { blocks: 0 }).block_count).toBe(1);
  });

  it("preserves block 1 ids as-is, suffixes later blocks with .B<n>", () => {
    const plan = buildAuditPlan(base);
    const block1Ids = plan.blocks[0].profiles.map((p) => p.id);
    const block2Ids = plan.blocks[1].profiles.map((p) => p.id);
    // Block 1 has bare ids
    expect(block1Ids.some((id) => id === "P0")).toBe(true);
    // Block 2 ids carry the .B2 suffix
    expect(block2Ids.every((id) => /^P\d+\.B2$/.test(id))).toBe(true);
  });

  it("interleaves ALL controls into every block (none dropped)", () => {
    const controlCount = base.filter((p) => p.factor_under_test === "control").length;
    const plan = buildAuditPlan(base);
    for (const block of plan.blocks) {
      const controlsInBlock = block.profiles.filter((p) => p.factor_under_test === "control").length;
      expect(controlsInBlock).toBe(controlCount);
    }
  });

  it("randomises non-control order between blocks (deterministic but different)", () => {
    const plan = buildAuditPlan(base, { seed_salt: "test" });
    const seq1 = plan.blocks[0].profiles.map((p) => p.factor_under_test + ":" + p.factor_state).join(",");
    const seq2 = plan.blocks[1].profiles.map((p) => p.factor_under_test + ":" + p.factor_state).join(",");
    // Same probe set, but the order should differ across blocks.
    expect(seq1).not.toBe(seq2);
  });
});
