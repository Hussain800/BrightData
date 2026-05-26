import { Badge } from "./ui/Badge";
import type { ObservationStatus, RunStatus } from "@/lib/types";

const OBS_TONE: Record<ObservationStatus, React.ComponentProps<typeof Badge>["tone"]> = {
  queued: "neutral",
  running: "info",
  success: "ok",
  blocked: "danger",
  failed: "danger",
  timeout: "warn",
  parse_low_confidence: "warn",
};

export function ObservationStatusBadge({ status }: { status: ObservationStatus }) {
  const label = status === "parse_low_confidence" ? "low confidence" : status;
  return <Badge tone={OBS_TONE[status]}>{label}</Badge>;
}

const RUN_TONE: Record<RunStatus, React.ComponentProps<typeof Badge>["tone"]> = {
  queued: "neutral",
  running: "info",
  completed: "ok",
  partial_failure: "warn",
  failed: "danger",
  demo_cached: "violet",
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  return <Badge tone={RUN_TONE[status]}>{status.replace("_", " ")}</Badge>;
}
