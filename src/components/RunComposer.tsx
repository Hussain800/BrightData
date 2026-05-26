"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { Button } from "./ui/Button";
import { Input, Label, Select } from "./ui/Input";
import { Badge } from "./ui/Badge";
import { Play, FlaskConical, Database, Cpu, ChevronRight, Search, AlertTriangle } from "lucide-react";
import type { DemoScenario, RunMode } from "@/lib/types";

interface IntegrationsHealth {
  browser_api: "live" | "mock";
  serp_api: "live" | "mock";
  mcp: "live" | "mock";
  web_unlocker: "live" | "mock";
}

export function RunComposer() {
  const router = useRouter();
  const [scenarios, setScenarios] = useState<DemoScenario[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationsHealth | null>(null);
  const [defaultMode, setDefaultMode] = useState<string>("demo");
  const [mode, setMode] = useState<RunMode>("synthetic");
  const [targetUrl, setTargetUrl] = useState("");
  const [targetName, setTargetName] = useState("");
  const [targetType, setTargetType] = useState("retail");
  const [running, setRunning] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discovery, setDiscovery] = useState<{ candidates: { title: string; url: string; source: string }[]; source?: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/demo/scenarios")
      .then((r) => r.json())
      .then((d) => setScenarios(d.scenarios))
      .catch(() => null);
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        setIntegrations(d.integrations || null);
        setDefaultMode(d.default_mode || "demo");
      })
      .catch(() => null);
  }, []);

  const liveAvailable = integrations?.browser_api === "live" || integrations?.mcp === "live";

  async function runScenario(scenarioId: string) {
    setErr(null);
    setRunning(true);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: scenarioId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "run_failed");
      router.push(`/run/${data.run_id}`);
    } catch (e: unknown) {
      setErr((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  async function runCustom() {
    setErr(null);
    if (!targetUrl) { setErr("Enter a target URL or load a demo scenario."); return; }
    setRunning(true);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_url: targetUrl,
          target_name: targetName || undefined,
          target_type: targetType,
          mode,
          use_brightdata: mode === "fast_live" || mode === "audit_preview",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "run_failed");
      router.push(`/run/${data.run_id}`);
    } catch (e: unknown) {
      setErr((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  async function discover() {
    setDiscovering(true);
    try {
      const res = await fetch("/api/targets/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery, market: "US" }),
      });
      const data = await res.json();
      setDiscovery(data);
    } catch {
      setDiscovery(null);
    } finally {
      setDiscovering(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Demo scenarios</CardTitle>
                <CardDescription>Run the full pipeline with no Bright Data credentials required.</CardDescription>
              </div>
              <Badge tone="violet">recommended</Badge>
            </div>
          </CardHeader>
          <CardBody className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {scenarios.map((s) => (
              <button
                key={s.id}
                onClick={() => runScenario(s.id)}
                disabled={running}
                className="group text-left rounded-lg border border-border bg-bg-panel hover:border-accent/50 hover:bg-bg-elev transition p-4 disabled:opacity-50"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 text-fg">
                    {s.id === "synthetic_positive" ? <FlaskConical className="h-4 w-4 text-accent" /> :
                     s.id === "uniform_negative" ? <Cpu className="h-4 w-4 text-accent-info" /> :
                     <AlertTriangle className="h-4 w-4 text-accent-warm" />}
                    <div className="text-sm font-semibold">{s.name}</div>
                  </div>
                  {s.recommended && <Badge tone="accent">recommended</Badge>}
                </div>
                <div className="text-xs text-fg-muted mt-2 leading-relaxed">{s.description}</div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-fg-dim">preview audit score</span>
                  <span className="text-fg font-mono">{s.preview_audit_score}/100 · {s.preview_label}</span>
                </div>
                <div className="mt-3 flex items-center gap-1 text-xs text-accent group-hover:translate-x-0.5 transition">
                  <Play className="h-3 w-3" /> Run scenario
                </div>
              </button>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Custom target</CardTitle>
            <CardDescription>Probe a public-web target. Live mode uses Bright Data when credentials are set; otherwise falls back to mock + synthetic for demo safety.</CardDescription>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Target URL</Label>
                <Input
                  placeholder="https://example.com/product/abc"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                />
              </div>
              <div>
                <Label>Target name</Label>
                <Input
                  placeholder="Example Product"
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                />
              </div>
              <div>
                <Label>Target type</Label>
                <Select value={targetType} onChange={(e) => setTargetType(e.target.value)}>
                  <option value="retail">Retail</option>
                  <option value="hotel">Hotel</option>
                  <option value="travel">Travel / ticketing</option>
                  <option value="service">Service / SaaS</option>
                </Select>
              </div>
              <div>
                <Label>Mode</Label>
                <Select value={mode} onChange={(e) => setMode(e.target.value as RunMode)}>
                  <option value="synthetic">Synthetic positive control</option>
                  <option value="cached">Cached snapshot</option>
                  <option value="fast_live">
                    Fast live — {liveAvailable ? (integrations?.browser_api === "live" ? "Bright Data Browser API" : "Bright Data MCP") : "no live credentials (will mock)"}
                  </option>
                  <option value="audit_preview">Audit-grade preview</option>
                </Select>
              </div>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <Button onClick={runCustom} disabled={running}>
                <Play className="h-4 w-4" />
                {running ? "Running probes…" : "Run audit"}
              </Button>
              {!liveAvailable && mode === "fast_live" && (
                <span className="text-xs text-accent-warm">No live Bright Data credentials — fast_live will use mock adapter for each probe.</span>
              )}
              {defaultMode === "demo" && (
                <span className="text-xs text-fg-dim">Default JACOBI_MODE=demo — synthetic/cached are the safe demo paths.</span>
              )}
              {err && <span className="text-xs text-accent-danger">{err}</span>}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Target discovery via Bright Data SERP API</CardTitle>
            <CardDescription>Search public listings for a candidate target URL. Mock candidates returned when SERP keys are not configured.</CardDescription>
          </CardHeader>
          <CardBody className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder='e.g. "hotel downtown Boston June 12 1 adult"'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Button variant="outline" onClick={discover} disabled={!searchQuery || discovering}>
                <Search className="h-4 w-4" />
                {discovering ? "Searching…" : "Search"}
              </Button>
            </div>
            {discovery && (
              <div className="space-y-1">
                <div className="text-[11px] text-fg-dim">
                  Source: <span className="font-mono">{discovery.source ?? "mock"}</span>
                  {discovery.source === "serp_api" && " — live Bright Data SERP API"}
                </div>
                {discovery.candidates.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => { setTargetUrl(c.url); setTargetName(c.title); }}
                    className="w-full text-left p-2 rounded-md border border-border hover:border-accent/50 hover:bg-bg-elev"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm text-fg truncate">{c.title}</div>
                        <div className="text-[11px] text-fg-dim font-mono truncate">{c.url}</div>
                      </div>
                      <Badge tone={c.source === "serp_api" ? "info" : "neutral"}>{c.source}</Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>What JACOBI does</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3 text-sm text-fg-muted">
            <Step n={1} title="Compose a controlled pricing probe" desc="Hold target constant, vary one identity factor at a time." />
            <Step n={2} title="Capture through Bright Data" desc="Browser API for live evidence, SERP API for discovery, MCP optional — tool visible in every trace." />
            <Step n={3} title="Preserve evidence" desc="Raw HTML/markdown, hashes, screenshots, tool trace, probe metadata." />
            <Step n={4} title="Score conservatively" desc="Effect, persistence, specificity, evidence — no legal conclusions." />
            <Step n={5} title="Export a case file" desc="Analyst-ready HTML or Markdown with claims policy and limitations." />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bright Data tools used</CardTitle>
            <CardDescription>Visible per-observation in every run.</CardDescription>
          </CardHeader>
          <CardBody className="space-y-2 text-sm">
            <BdRow
              tool="Browser API"
              desc="Primary live capture path — JS-rendered pages + screenshots."
              state={integrations?.browser_api ?? "mock"}
            />
            <BdRow
              tool="SERP API"
              desc="Target discovery — JSON SERP results."
              state={integrations?.serp_api ?? "mock"}
            />
            <BdRow
              tool="Bright Data MCP"
              desc="Optional agent-friendly capture. Falls back to mock on any error."
              state={integrations?.mcp ?? "mock"}
            />
            <BdRow
              tool="Web Unlocker"
              desc="Future — requires Bright Data payment method. Forced mock for now."
              state="mock"
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Demo mode</CardTitle>
          </CardHeader>
          <CardBody className="text-sm text-fg-muted space-y-1.5">
            <div>JACOBI runs end-to-end with <span className="text-fg">no Bright Data credentials</span> — the synthetic and cached scenarios prove the pipeline.</div>
            <div>Set <code className="px-1 rounded bg-bg-elev text-fg">BRIGHTDATA_BROWSER_WS</code> in <code className="px-1 rounded bg-bg-elev text-fg">.env.local</code> for live Browser API captures, and <code className="px-1 rounded bg-bg-elev text-fg">BRIGHTDATA_API_KEY</code> + <code className="px-1 rounded bg-bg-elev text-fg">BRIGHTDATA_SERP_ZONE</code> for live SERP target discovery.</div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="h-6 w-6 shrink-0 rounded-full border border-border bg-bg-panel text-fg text-xs flex items-center justify-center font-mono">{n}</div>
      <div>
        <div className="text-fg text-sm font-medium">{title}</div>
        <div className="text-xs text-fg-muted">{desc}</div>
      </div>
    </div>
  );
}

function BdRow({ tool, desc, state }: { tool: string; desc: string; state: "live" | "mock" }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-border last:border-0">
      <div>
        <div className="text-fg flex items-center gap-2">
          {tool}
          <span
            className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded ${
              state === "live"
                ? "bg-accent-ok/15 text-accent-ok border border-accent-ok/30"
                : "bg-bg-elev text-fg-dim border border-border"
            }`}
          >
            {state}
          </span>
        </div>
        <div className="text-xs text-fg-muted">{desc}</div>
      </div>
      <ChevronRight className="h-4 w-4 text-fg-dim mt-0.5" />
    </div>
  );
}

export { Database };
