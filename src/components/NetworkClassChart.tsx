"use client";

// Network-class discrimination chart — the Bright Data signature visualisation.
// Groups successful observations by routed network class (or, when network
// routing is mock/baseline, by the probe's intended class) and renders the
// median price per class as a bar. The drama is visual: datacenter at the
// bottom, residential at baseline, mobile_4g and mobile_5g spiking above.

import type { Observation, RunResult, NetworkClass } from "@/lib/types";
import { networkClassLabel } from "@/lib/probe-profiles";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface Props {
  run: RunResult;
}

const CLASS_ORDER: NetworkClass[] = ["datacenter", "residential", "mobile_4g", "mobile_5g"];

// Color per class — datacenter cool/cheap, residential neutral, mobile warm/premium.
const CLASS_COLOR: Record<NetworkClass, string> = {
  datacenter: "#60a5fa",   // blue
  residential: "#cbd5e1",  // neutral
  mobile_4g: "#f59e0b",    // amber
  mobile_5g: "#ef4444",    // red — premium spike
};

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

export function NetworkClassChart({ run }: Props) {
  const successful = run.observations.filter(
    (o): o is Observation & { observed_price: number } => o.status === "success" && typeof o.observed_price === "number",
  );

  // Only render the chart when at least one probe with a non-residential
  // network class succeeded. Otherwise render a small "not exercised" hint
  // pointing the user at the toggle / scenario that produces the chart.
  const haveAny = successful.some((o) => o.network_class !== "residential");
  if (!haveAny) {
    return (
      <section className="border border-neutral-900 rounded p-3 bg-black/40 text-[10px] font-mono text-white/40 leading-relaxed">
        <div className="text-[9px] uppercase tracking-[0.18em] text-white/30 mb-1">
          Bright Data Network-Class Discrimination
        </div>
        <p>
          This run did not exercise the network-class factor. To populate this
          chart, either run the <span className="text-cyan-300">Network-Class
          Discrimination</span> demo scenario above, or tick{" "}
          <span className="text-cyan-300">include network-class probes</span>{" "}
          next to the input bar before submitting a URL.
        </p>
      </section>
    );
  }

  // Group successful observations by network class.
  const byClass = new Map<NetworkClass, number[]>();
  for (const c of CLASS_ORDER) byClass.set(c, []);
  for (const o of successful) byClass.get(o.network_class)?.push(o.observed_price);

  const baselineMedian = median(byClass.get("residential") || []);
  const data = CLASS_ORDER.flatMap((cls) => {
    const arr = byClass.get(cls) || [];
    if (arr.length === 0) return [];
    const m = median(arr);
    return [{
      class: cls,
      label: networkClassLabel(cls),
      price: Math.round(m * 100) / 100,
      delta_pct: baselineMedian ? ((m - baselineMedian) / baselineMedian) * 100 : 0,
      n: arr.length,
      color: CLASS_COLOR[cls],
    }];
  });

  if (data.length < 2) return null;

  // Surface any geo_warning / network_not_differentiated advisories on this run.
  const anyMockNetwork = run.observations.some(
    (o) => o.tool_trace?.warning && /network_not_differentiated/i.test(o.tool_trace.warning),
  );

  return (
    <section className="border border-neutral-900 rounded overflow-hidden bg-black/40">
      <header className="px-3 py-2 border-b border-neutral-900 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono text-white/30 uppercase tracking-[0.18em]">
            Bright Data Network-Class Discrimination
          </span>
        </div>
        <div className="text-[9px] font-mono text-white/30">
          residential baseline · datacenter / mobile deltas
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-900">
        <div className="md:col-span-2 bg-black p-3">
          <div className="h-48 relative">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 16, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="rgba(255,255,255,0.05)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 10, fontFamily: "monospace" }}
                  axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                  tickFormatter={(v: number) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 4, fontSize: 10, fontFamily: "monospace", color: "#fff" }}
                  formatter={(v: number, _name, item) => {
                    const p = item as { payload?: { delta_pct?: number; n?: number } };
                    const delta = p.payload?.delta_pct ?? 0;
                    const n = p.payload?.n ?? 0;
                    return [`$${v.toFixed(2)} · ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}% · n=${n}`, "median"];
                  }}
                />
                {baselineMedian > 0 && (
                  <ReferenceLine
                    y={baselineMedian}
                    stroke="rgba(255,255,255,0.35)"
                    strokeDasharray="3 3"
                    label={{ value: "residential", fill: "#cbd5e1", fontSize: 9, position: "right" }}
                  />
                )}
                <Bar dataKey="price" radius={[3, 3, 0, 0]}>
                  {data.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                  <LabelList
                    dataKey="price"
                    position="top"
                    formatter={(v: number) => `$${v.toFixed(0)}`}
                    style={{ fill: "#e5e7eb", fontSize: 10, fontFamily: "monospace" }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-black p-3 space-y-2 text-[10px] font-mono">
          <div className="text-[9px] uppercase tracking-[0.15em] text-white/30 mb-2">Class deltas vs residential</div>
          {data.map((d) => (
            <div key={d.class} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                <span className="text-white/70">{d.label}</span>
              </div>
              <div className="text-right">
                <span className="text-white/85">${d.price.toFixed(0)}</span>
                <span className={`ml-2 ${d.delta_pct > 1 ? "text-red-300/80" : d.delta_pct < -1 ? "text-blue-300/80" : "text-white/30"}`}>
                  {d.delta_pct >= 0 ? "+" : ""}{d.delta_pct.toFixed(1)}%
                </span>
              </div>
            </div>
          ))}
          {anyMockNetwork && (
            <div className="text-[9px] text-amber-300/70 mt-2 pt-2 border-t border-neutral-900">
              ⚠ One or more probes lacked a class-specific BD zone — falling back to baseline. Set BRIGHTDATA_BROWSER_WS_DATACENTER / RESIDENTIAL / MOBILE for real network differentiation.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
