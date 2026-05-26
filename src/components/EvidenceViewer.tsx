"use client";

import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { BrightDataTraceBadge } from "./BrightDataTraceBadge";
import { ObservationStatusBadge } from "./StatusBadge";
import { formatPrice } from "@/lib/utils";
import type { EvidenceArtifact, Observation } from "@/lib/types";
import { Hash, Link2 } from "lucide-react";

export function EvidenceViewer({ obs, evidence }: { obs: Observation; evidence: EvidenceArtifact }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle>Captured page · {evidence.page_title || obs.probe_label}</CardTitle>
                <CardDescription className="font-mono text-[11px] flex items-center gap-1 mt-1">
                  <Link2 className="h-3 w-3" />
                  {evidence.source_url}
                </CardDescription>
              </div>
              <BrightDataTraceBadge tool={obs.brightdata_tool} />
            </div>
          </CardHeader>
          <CardBody>
            {evidence.screenshot_data_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={evidence.screenshot_data_url}
                alt="Captured page"
                className="w-full rounded-lg border border-border"
              />
            ) : (
              <div className="aspect-video rounded-lg border border-border bg-bg-panel flex items-center justify-center text-fg-muted text-sm">
                No screenshot available
              </div>
            )}
          </CardBody>
        </Card>

        {evidence.markdown && (
          <Card>
            <CardHeader>
              <CardTitle>Markdown extract</CardTitle>
              <CardDescription>What the parser saw before extracting the price.</CardDescription>
            </CardHeader>
            <CardBody className="p-0">
              <pre className="max-h-72 overflow-auto scrollbar-thin px-4 py-3 text-[12px] leading-relaxed font-mono text-fg-muted whitespace-pre-wrap">
                {evidence.markdown}
              </pre>
            </CardBody>
          </Card>
        )}

        {evidence.raw_json && (
          <Card>
            <CardHeader>
              <CardTitle>Raw structured extract</CardTitle>
              <CardDescription>Adapter-provided structured payload.</CardDescription>
            </CardHeader>
            <CardBody className="p-0">
              <pre className="max-h-72 overflow-auto scrollbar-thin px-4 py-3 text-[12px] font-mono text-fg-muted">
                {JSON.stringify(evidence.raw_json, null, 2)}
              </pre>
            </CardBody>
          </Card>
        )}

        {obs.candidates.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Price extraction candidates</CardTitle>
              <CardDescription>JACOBI ranks candidates by context and confidence. Top candidate becomes the observed price.</CardDescription>
            </CardHeader>
            <CardBody className="p-0 overflow-x-auto scrollbar-thin">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wider text-fg-muted bg-bg-panel">
                  <tr>
                    <th className="text-left px-4 py-2">Method</th>
                    <th className="text-right px-4 py-2">Amount</th>
                    <th className="text-left px-4 py-2">Currency</th>
                    <th className="text-left px-4 py-2">Raw</th>
                    <th className="text-right px-4 py-2">Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {obs.candidates.map((c, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="px-4 py-2 text-xs text-fg-muted">{c.extraction_method}</td>
                      <td className="px-4 py-2 text-right font-mono">{formatPrice(c.amount, c.currency)}</td>
                      <td className="px-4 py-2 font-mono text-xs">{c.currency}</td>
                      <td className="px-4 py-2 text-xs text-fg-muted truncate max-w-[260px]">{c.raw_text}</td>
                      <td className="px-4 py-2 text-right font-mono text-xs">{c.confidence.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        )}
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Observation</CardTitle>
          </CardHeader>
          <CardBody className="space-y-2 text-sm">
            <Row label="Probe" value={<span className="font-mono">{obs.probe_profile_id} · {obs.probe_label}</span>} />
            <Row label="Factor" value={`${obs.factor_under_test} · ${obs.factor_state}`} />
            <Row label="Status" value={<ObservationStatusBadge status={obs.status} />} />
            <Row label="Observed price" value={<span className="font-mono text-fg">{formatPrice(obs.observed_price, obs.currency)}</span>} />
            <Row label="Parser confidence" value={obs.parser_confidence !== undefined ? obs.parser_confidence.toFixed(2) : "—"} />
            <Row label="Response time" value={obs.response_time_ms ? `${obs.response_time_ms} ms` : "—"} />
            <Row label="Captured at" value={<span className="font-mono text-[11px]">{obs.captured_at}</span>} />
            {obs.error_code && (
              <Row label="Error" value={<Badge tone="danger">{obs.error_code}</Badge>} />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bright Data tool trace</CardTitle>
          </CardHeader>
          <CardBody className="space-y-2 text-sm">
            <Row label="Tool" value={<BrightDataTraceBadge tool={obs.tool_trace.tool_name} />} />
            <Row label="Provider" value={obs.tool_trace.provider} />
            <Row label="Status" value={obs.tool_trace.response_status} />
            <Row label="Latency" value={`${obs.tool_trace.response_time_ms} ms`} />
            {obs.tool_trace.bd_request_id && (
              <Row label="Request ID" value={<span className="font-mono text-[11px]">{obs.tool_trace.bd_request_id}</span>} />
            )}
            <Row label="Capture method" value={<span className="font-mono">{obs.capture_method}</span>} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Evidence hashes (SHA-256)</CardTitle>
            <CardDescription>Tamper-detection for downstream review.</CardDescription>
          </CardHeader>
          <CardBody className="space-y-2 text-xs font-mono">
            <HashRow label="markdown" value={evidence.markdown_hash} />
            <HashRow label="html" value={evidence.html_hash} />
            <HashRow label="screenshot" value={evidence.screenshot_hash} />
            <HashRow label="raw_json" value={evidence.raw_json_hash} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-border last:border-0">
      <span className="text-xs uppercase tracking-wider text-fg-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

function HashRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-start justify-between gap-2 py-1 border-b border-border last:border-0">
      <span className="text-fg-muted flex items-center gap-1"><Hash className="h-3 w-3" /> {label}</span>
      <span className="text-fg-dim truncate max-w-[200px]" title={value}>{value ?? "—"}</span>
    </div>
  );
}
