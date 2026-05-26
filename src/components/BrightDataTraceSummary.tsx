"use client";

import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { BrightDataTraceBadge } from "./BrightDataTraceBadge";
import type { RunResult } from "@/lib/types";

export function BrightDataTraceSummary({ run }: { run: RunResult }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Bright Data trace</CardTitle>
        <CardDescription>
          Which Bright Data tool serviced each probe. JACOBI is impossible to build without geo-routed,
          unblocked, browser-rendered captures.
        </CardDescription>
      </CardHeader>
      <CardBody className="p-0">
        <table className="w-full text-sm">
          <thead className="text-[11px] uppercase tracking-wider text-fg-muted bg-bg-panel">
            <tr>
              <th className="text-left px-4 py-2">Tool</th>
              <th className="text-right px-4 py-2">Probes</th>
              <th className="text-right px-4 py-2">Avg latency</th>
              <th className="text-right px-4 py-2">Success</th>
            </tr>
          </thead>
          <tbody>
            {run.tool_trace_summary.map((t) => (
              <tr key={t.tool_name} className="border-t border-border">
                <td className="px-4 py-2"><BrightDataTraceBadge tool={t.tool_name} /></td>
                <td className="px-4 py-2 text-right font-mono">{t.count}</td>
                <td className="px-4 py-2 text-right font-mono text-fg-muted">{t.avg_response_time_ms} ms</td>
                <td className="px-4 py-2 text-right font-mono">{Math.round(t.success_rate * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardBody>
    </Card>
  );
}
