"use client";

import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { formatPrice } from "@/lib/utils";
import type { RunResult } from "@/lib/types";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingDown, TrendingUp, Equal, ShieldCheck, AlertTriangle } from "lucide-react";

export function FindingsDashboard({ run }: { run: RunResult }) {
  const baseline = run.control_baseline_price ?? 0;
  const points = run.observations
    .filter((o) => typeof o.observed_price === "number")
    .map((o) => ({
      probe: o.probe_profile_id,
      label: o.probe_label,
      price: o.observed_price as number,
      factor: o.factor_under_test,
      state: o.factor_state,
      delta: (o.observed_price as number) - baseline,
    }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KPI
          label="Audit Score"
          value={`${run.audit_score?.toFixed(0) ?? "—"} / 100`}
          tone={scoreTone(run.audit_score)}
          icon={<ShieldCheck className="h-4 w-4" />}
          sub={run.confidence_label}
        />
        <KPI
          label="Price Differential"
          value={formatPrice(run.price_differential_index, run.target.expected_currency)}
          sub={pct(run.price_differential_pct) + " of baseline"}
          tone="info"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KPI
          label="Baseline price"
          value={formatPrice(run.control_baseline_price, run.target.expected_currency)}
          sub={`control stability ${run.control_stability !== undefined ? (run.control_stability * 100).toFixed(0) + "%" : "—"}`}
          tone="violet"
          icon={<Equal className="h-4 w-4" />}
        />
        <KPI
          label="Observations"
          value={`${run.successful_observations} / ${run.total_observations}`}
          sub={`${run.failed_observations} failed/blocked`}
          tone={run.failed_observations > 0 ? "warn" : "ok"}
          icon={run.failed_observations > 0 ? <AlertTriangle className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Price distribution across probes</CardTitle>
          <CardDescription>
            Each bar is one probe. Dashed line is the control baseline. Bars above the line are positive deltas, below are negative.
          </CardDescription>
        </CardHeader>
        <CardBody className="h-72 px-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="probe" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={{ background: "#0f141c", border: "1px solid #1f2937", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "#cbd5e1" }}
                cursor={{ fill: "#1a223080" }}
                formatter={(v: number | string, _n, item) => [formatPrice(Number(v), run.target.expected_currency), (item as { payload?: { label?: string } }).payload?.label ?? ""]}
              />
              <ReferenceLine y={baseline} stroke="#22d3ee" strokeDasharray="4 4" label={{ value: "baseline", fill: "#22d3ee", fontSize: 10, position: "right" }} />
              <Bar dataKey="price" radius={[4, 4, 0, 0]}>
                {points.map((p, i) => (
                  <Cell key={i} fill={cellColor(p.factor, p.state)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Factor sensitivity</CardTitle>
          <CardDescription>How much each manipulated factor moved the price vs the control baseline.</CardDescription>
        </CardHeader>
        <CardBody className="space-y-3">
          {run.findings.length === 0 && (
            <div className="text-sm text-fg-muted">No factor-level findings — uniform pricing observed or insufficient successful probes.</div>
          )}
          {run.findings.map((f) => (
            <div key={f.factor} className="rounded-lg border border-border bg-bg-panel p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase tracking-wider text-fg-muted">factor</span>
                  <span className="text-fg font-semibold capitalize">{f.factor}</span>
                  <Badge tone={confidenceTone(f.confidence_label)}>{f.confidence_label}</Badge>
                </div>
                <div className="font-mono text-sm">
                  <span className={f.delta_abs >= 0 ? "text-accent-warm" : "text-accent-info"}>
                    {f.delta_abs >= 0 ? "+" : ""}{formatPrice(f.delta_abs, run.target.expected_currency)}
                  </span>
                  <span className="text-fg-dim"> · {pct(f.delta_pct)}</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-[11px]">
                <ScoreBar label="Effect" value={f.effect_score} />
                <ScoreBar label="Persistence" value={f.persistence_score} />
                <ScoreBar label="Specificity" value={f.specificity_score} />
                <ScoreBar label="Evidence" value={f.evidence_score} />
              </div>
              <div className="mt-2 text-[11px] text-fg-muted">
                Audit score for factor: <span className="text-fg font-mono">{f.audit_score}/100</span>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Limitations & alternative explanations</CardTitle>
          <CardDescription>JACOBI surfaces these so findings cannot be misread as legal conclusions.</CardDescription>
        </CardHeader>
        <CardBody className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-fg-muted mb-2">Limitations</div>
            <ul className="space-y-1 text-sm text-fg-muted list-disc pl-5">
              {run.limitations.length === 0 && <li>None recorded for this run.</li>}
              {run.limitations.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-fg-muted mb-2">Alternative explanations</div>
            <ul className="space-y-1 text-sm text-fg-muted list-disc pl-5">
              {run.alternative_explanations.slice(0, 6).map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function KPI({
  label,
  value,
  sub,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "info" | "violet" | "accent";
  icon?: React.ReactNode;
}) {
  return (
    <Card>
      <CardBody className="py-3">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-fg-muted">
          <span>{label}</span>
          <Badge tone={tone}>{icon}</Badge>
        </div>
        <div className="text-2xl font-mono mt-1.5 text-fg">{value}</div>
        {sub && <div className="text-[11px] text-fg-muted mt-0.5">{sub}</div>}
      </CardBody>
    </Card>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-fg-muted">
        <span>{label}</span>
        <span className="font-mono text-fg">{value.toFixed(2)}</span>
      </div>
      <div className="h-1.5 rounded bg-bg-elev overflow-hidden mt-0.5">
        <div className="h-full bg-accent" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </div>
    </div>
  );
}

function pct(v?: number) {
  if (v === undefined || v === null) return "—";
  return (v * 100).toFixed(1) + "%";
}

function cellColor(factor: string, state: string): string {
  if (factor === "control") return "#a78bfa";
  if (state === "high") return "#f59e0b";
  if (state === "low") return "#60a5fa";
  return "#22d3ee";
}

function scoreTone(score?: number): "ok" | "warn" | "danger" | "info" | "neutral" {
  if (score === undefined) return "neutral";
  if (score >= 76) return "warn";
  if (score >= 51) return "info";
  if (score >= 21) return "neutral";
  return "ok";
}

function confidenceTone(label: string): "ok" | "warn" | "danger" | "info" | "neutral" | "violet" {
  if (label.includes("synthetic")) return "violet";
  if (label.includes("strong")) return "warn";
  if (label.includes("moderate")) return "info";
  if (label.includes("weak")) return "neutral";
  if (label.includes("uniform")) return "ok";
  return "neutral";
}
