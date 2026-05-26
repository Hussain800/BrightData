"use client";

import Link from "next/link";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { ObservationStatusBadge } from "./StatusBadge";
import { BrightDataTraceBadge } from "./BrightDataTraceBadge";
import { Badge } from "./ui/Badge";
import { formatPrice } from "@/lib/utils";
import type { Observation } from "@/lib/types";
import { ArrowUpRight, CheckCircle2, MinusCircle } from "lucide-react";

export function ProbeMatrix({ observations }: { observations: Observation[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Probe Matrix · {observations.length} probes</CardTitle>
        <CardDescription>
          One-variable-at-a-time identity manipulation. Controls repeat the baseline configuration. Click any row to inspect evidence.
        </CardDescription>
      </CardHeader>
      <CardBody className="p-0 overflow-x-auto scrollbar-thin">
        <table className="w-full text-sm">
          <thead className="bg-bg-panel text-fg-muted text-[11px] uppercase tracking-wider">
            <tr>
              <th className="text-left px-4 py-2">Probe</th>
              <th className="text-left px-4 py-2">Identity</th>
              <th className="text-left px-4 py-2">Factor</th>
              <th className="text-left px-4 py-2">Tool</th>
              <th className="text-left px-4 py-2">Status</th>
              <th className="text-right px-4 py-2">Price</th>
              <th className="text-right px-4 py-2">Conf.</th>
              <th className="text-right px-4 py-2">Time</th>
              <th className="text-right px-4 py-2">Evidence</th>
            </tr>
          </thead>
          <tbody>
            {observations.map((o) => (
              <tr key={o.id} className="border-t border-border hover:bg-bg-elev transition">
                <td className="px-4 py-2.5 font-mono text-fg">{o.probe_profile_id}</td>
                <td className="px-4 py-2.5 text-fg-muted">{o.probe_label}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    {o.factor_under_test === "control" ? (
                      <MinusCircle className="h-3 w-3 text-fg-dim" />
                    ) : (
                      <CheckCircle2 className={`h-3 w-3 ${o.factor_state === "high" ? "text-accent-warm" : "text-accent-info"}`} />
                    )}
                    <span className="text-xs uppercase tracking-wider">
                      {o.factor_under_test}
                      {o.factor_state !== "baseline" && o.factor_state !== "control" ? ` · ${o.factor_state}` : ""}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-2.5"><BrightDataTraceBadge tool={o.brightdata_tool} /></td>
                <td className="px-4 py-2.5"><ObservationStatusBadge status={o.status} /></td>
                <td className="px-4 py-2.5 text-right font-mono">{formatPrice(o.observed_price, o.currency)}</td>
                <td className="px-4 py-2.5 text-right font-mono text-fg-muted">
                  {o.parser_confidence !== undefined ? o.parser_confidence.toFixed(2) : "—"}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-fg-muted">
                  {o.response_time_ms ?? "—"}ms
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Link
                    href={`/observation/${o.id}`}
                    className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                  >
                    inspect <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardBody>
    </Card>
  );
}

export function ProbeMatrixLegend() {
  return (
    <div className="flex items-center gap-2 flex-wrap text-[11px] text-fg-muted">
      <span>Legend:</span>
      <Badge tone="ok">success</Badge>
      <Badge tone="warn">low confidence / timeout</Badge>
      <Badge tone="danger">blocked / failed</Badge>
      <Badge tone="violet">control row</Badge>
    </div>
  );
}
