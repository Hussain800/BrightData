import { Badge } from "./ui/Badge";
import type { BrightDataTool } from "@/lib/types";

const TONE: Record<BrightDataTool, React.ComponentProps<typeof Badge>["tone"]> = {
  "Synthetic Adapter": "violet",
  "Cached Snapshot": "info",
  "Mock Adapter": "neutral",
  "Bright Data MCP": "accent",
  "Web Unlocker": "ok",
  "Browser API": "warn",
  "SERP API": "info",
  "Web Scraper API": "accent",
};

export function BrightDataTraceBadge({ tool }: { tool: BrightDataTool }) {
  return <Badge tone={TONE[tool] || "neutral"}>{tool}</Badge>;
}
