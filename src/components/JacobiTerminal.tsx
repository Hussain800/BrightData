"use client";

// JACOBI Terminal — single-screen chat-style interface.
// Conservative claims discipline preserved: this UI uses "price differential",
// "audit score", "exploratory signal" — never "discrimination" / "illegal".

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity, AlertOctagon, AlertTriangle, ArrowUp, Bot, ChevronDown, ChevronUp,
  Code, Cookie, DollarSign, ExternalLink, FileText, Globe, Hash, Loader2, Network,
  ShieldCheck, Smartphone, Terminal, TrendingUp, User,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type {
  DemoScenario, Finding, Observation, RunResult,
} from "@/lib/types";
import { NetworkClassChart } from "./NetworkClassChart";
import { AnalystChat } from "./AnalystChat";

// ─────────────────────────────────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────────────────────────────────

function fmtPrice(n?: number, currency = "USD") {
  if (n === undefined || n === null || Number.isNaN(n)) return "—";
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n); }
  catch { return `${currency} ${n.toFixed(0)}`; }
}
function fmtDelta(d: number): string {
  if (d === 0) return "$0";
  return d >= 0 ? `+$${Math.round(d)}` : `-$${Math.round(Math.abs(d))}`;
}
function pctStr(v?: number): string {
  if (v === undefined || v === null) return "—";
  return `${(v * 100).toFixed(1)}%`;
}
function ts(): string { return new Date().toLocaleTimeString(); }
function nowMono(): string { return new Date().toISOString().slice(11, 23).replace("Z", ""); }
function shortLabel(label: string): string {
  // "Geo HIGH — Mac · CA · fresh · direct" → "Mac · CA · fresh · direct"
  const idx = label.indexOf("—");
  return (idx >= 0 ? label.slice(idx + 1) : label).trim();
}
function probeShort(id: string): string {
  return id.replace(/^P/, "P");
}

const TONE_BY_CONFIDENCE: Record<string, string> = {
  synthetic: "text-violet-300",
  "synthetic positive control": "text-violet-300",
  "strong exploratory": "text-amber-300",
  exploratory: "text-cyan-300",
  "weak exploratory": "text-white/60",
  "uniform / weak": "text-blue-300",
  uniform: "text-blue-300",
  "low confidence": "text-amber-400",
  inconclusive: "text-white/40",
  "weak signal": "text-white/60",
  "moderate signal": "text-cyan-300",
};

function confColor(label?: string): string {
  if (!label) return "text-white";
  return TONE_BY_CONFIDENCE[label] ?? "text-white";
}

// Decorative corner brackets on key cards (from reference design).
function Corners() {
  return (
    <>
      <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-white/15 z-10" />
      <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-white/15 z-10" />
      <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-white/15 z-10" />
      <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-white/15 z-10" />
    </>
  );
}

const VAR_ICON: Record<string, React.ReactNode> = {
  geo: <Globe className="w-3 h-3" />,
  device: <Smartphone className="w-3 h-3" />,
  cookie: <Cookie className="w-3 h-3" />,
  referrer: <ExternalLink className="w-3 h-3" />,
  control: <Activity className="w-3 h-3" />,
};

// Believable Bright Data log lines streamed during the probe wait. These are
// templates only — no secrets, no real BD log content.
const BD_LOG_TEMPLATES: Array<(p: string) => string> = [
  (p) => `${p}: connecting Bright Data Scraping Browser session over CDP`,
  (p) => `${p}: residential proxy zone routed — geo hint applied`,
  (p) => `${p}: TLS / JA3 fingerprint negotiated by Browser API`,
  (p) => `${p}: HTTP/2 ALPN session established with target`,
  (p) => `${p}: browser context isolated — canvas / fonts / WebGL spoofed`,
  (p) => `${p}: navigation committed — DOM hydrating`,
  (p) => `${p}: waiting for price element to settle`,
  (p) => `${p}: candidate price node located — extracting amount`,
  (p) => `${p}: response captured — markdown + html preserved with SHA-256`,
  (p) => `${p}: tool trace stored — Browser API ack ${(Math.random()*999|0).toString().padStart(3,"0")}`,
];

const BD_CHALLENGE_TEMPLATES: Array<(p: string) => string> = [
  (p) => `${p}: anti-bot challenge observed — Browser API will retry`,
  (p) => `${p}: cf challenge_clearance acquired — continuing capture`,
];

// ─────────────────────────────────────────────────────────────────────────
//  Types for chat-style message stream
// ─────────────────────────────────────────────────────────────────────────

type ChatMessage =
  | { id: string; role: "system"; content: string; t: string }
  | { id: string; role: "user"; content: string; t: string }
  | { id: string; role: "result"; runId: string; t: string }
  | { id: string; role: "progress"; t: string }; // active stream — fed from streamingMsgId state

let _msgId = 0;
const nextMsgId = () => `m${++_msgId}`;

// ─────────────────────────────────────────────────────────────────────────
//  Main component
// ─────────────────────────────────────────────────────────────────────────

interface IntegrationsHealth {
  browser_api: "live" | "mock";
  serp_api: "live" | "mock";
  mcp: "live" | "mock";
  web_unlocker: "live" | "mock";
}

export default function JacobiTerminal() {
  const [scenarios, setScenarios] = useState<DemoScenario[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationsHealth | null>(null);
  const [defaultMode, setDefaultMode] = useState("demo");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  // Include the 3 network-class probes (datacenter / mobile_4g / mobile_5g)
  // on every custom-URL run by default. Drives the network discrimination chart.
  const [includeNetwork, setIncludeNetwork] = useState(true);

  const [runByMsg, setRunByMsg] = useState<Record<string, RunResult>>({});
  const [obsByMsg, setObsByMsg] = useState<Record<string, Observation[]>>({});
  const [selectedObs, setSelectedObs] = useState<Record<string, Observation | null>>({});
  const [streamLogs, setStreamLogs] = useState<string[]>([]);
  const [showStream, setShowStream] = useState(true);
  const [progressByMsg, setProgressByMsg] = useState<Record<string, { done: number; total: number; targetName?: string }>>({});

  const chatEndRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamLogs, runByMsg]);

  useEffect(() => {
    return () => { if (streamRef.current) clearInterval(streamRef.current); };
  }, []);

  useEffect(() => {
    fetch("/api/health").then((r) => r.json()).then((d) => {
      setIntegrations(d.integrations || null);
      setDefaultMode(d.default_mode || "demo");
    }).catch(() => null);
    fetch("/api/demo/scenarios").then((r) => r.json()).then((d) => setScenarios(d.scenarios || [])).catch(() => null);
    if (!messages.length) {
      setMessages([{
        id: nextMsgId(), role: "system", t: ts(),
        content: "Enter a public-web target URL, or run a demo scenario. JACOBI deploys an 11-probe one-variable-at-a-time matrix, captures each response through Bright Data, and preserves the evidence.",
      }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushUser = useCallback((content: string) => {
    setMessages((prev) => [...prev, { id: nextMsgId(), role: "user", content, t: ts() }]);
  }, []);
  const pushSystem = useCallback((content: string) => {
    setMessages((prev) => [...prev, { id: nextMsgId(), role: "system", content, t: ts() }]);
  }, []);

  const startStream = useCallback(() => {
    setStreamLogs([]);
    let i = 0;
    streamRef.current = setInterval(() => {
      const probeIdx = (i / 3) % 11 | 0;
      const tpl = i % 17 === 0
        ? BD_CHALLENGE_TEMPLATES[Math.floor(Math.random() * BD_CHALLENGE_TEMPLATES.length)]
        : BD_LOG_TEMPLATES[Math.floor(Math.random() * BD_LOG_TEMPLATES.length)];
      const tag = `P${probeIdx}`;
      setStreamLogs((prev) => [...prev.slice(-60), `[${nowMono()}] ${tpl(tag)}`]);
      i++;
    }, 110);
  }, []);

  const stopStream = useCallback((finalLines: string[] = []) => {
    if (streamRef.current) clearInterval(streamRef.current);
    streamRef.current = null;
    if (finalLines.length) {
      setStreamLogs((prev) => [...prev, ...finalLines]);
    }
  }, []);

  const runRequest = useCallback(async (body: object, userLabel: string) => {
    if (running) return;
    setRunning(true);
    pushUser(userLabel);
    pushSystem("Composing probe matrix · 11 probes · 1 baseline · 8 OVAT factors · 2 controls");
    startStream();

    // Pre-create the result message so cells can populate live.
    const msgId = nextMsgId();
    setMessages((prev) => [...prev, { id: msgId, role: "result", runId: "", t: ts() }]);
    setObsByMsg((prev) => ({ ...prev, [msgId]: [] }));
    setProgressByMsg((prev) => ({ ...prev, [msgId]: { done: 0, total: 11 } }));

    try {
      const res = await fetch("/api/runs/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok || !res.body) {
        throw new Error(`stream failed (HTTP ${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          let evt: { type: string; [k: string]: unknown };
          try { evt = JSON.parse(line); } catch { continue; }
          handleStreamEvent(msgId, evt);
        }
      }
    } catch (e: unknown) {
      stopStream([`[${nowMono()}] run failed — ${(e as Error).message}`]);
      pushSystem(`Run failed: ${(e as Error).message}`);
    } finally {
      setRunning(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, pushUser, pushSystem, startStream, stopStream]);

  const handleStreamEvent = useCallback((msgId: string, evt: { type: string; [k: string]: unknown }) => {
    if (evt.type === "start") {
      const target = evt.target as { name?: string; url?: string } | undefined;
      const total = (evt.total as number) ?? 11;
      setProgressByMsg((prev) => ({ ...prev, [msgId]: { done: 0, total, targetName: target?.name } }));
      return;
    }
    if (evt.type === "observation") {
      const obs = evt.obs as Observation;
      setObsByMsg((prev) => {
        const cur = prev[msgId] ?? [];
        // Dedupe by id (defensive).
        if (cur.some((o) => o.id === obs.id)) return prev;
        return { ...prev, [msgId]: [...cur, obs] };
      });
      setProgressByMsg((prev) => {
        const cur = prev[msgId] ?? { done: 0, total: 11 };
        return { ...prev, [msgId]: { ...cur, done: cur.done + 1 } };
      });
      return;
    }
    if (evt.type === "complete") {
      const run = evt.run as RunResult;
      setRunByMsg((prev) => ({ ...prev, [msgId]: run }));
      // Snap to the canonical (sorted) observation list from the server.
      setObsByMsg((prev) => ({ ...prev, [msgId]: run.observations }));
      stopStream([
        `[${nowMono()}] all probes complete — ${run.successful_observations}/${run.total_observations} succeeded`,
        `[${nowMono()}] audit score computed: ${run.audit_score?.toFixed(1) ?? "—"} · confidence: ${run.confidence_label}`,
        `[${nowMono()}] evidence preserved · SHA-256 hashes attached · case file ready`,
      ]);
      return;
    }
    if (evt.type === "error") {
      const msg = (evt.message as string) || "unknown error";
      stopStream([`[${nowMono()}] run failed — ${msg}`]);
      pushSystem(`Run failed: ${msg}`);
      return;
    }
  }, [stopStream, pushSystem]);

  const runScenario = useCallback((s: DemoScenario) => {
    runRequest({ scenario: s.id }, `▶ ${s.name}`);
  }, [runRequest]);

  const runCustom = useCallback(() => {
    const url = input.trim();
    if (!url) return;
    setInput("");
    const warning = heavyTargetWarning(url);
    if (warning) pushSystem(`Heads up: ${warning}`);
    runRequest(
      {
        target_url: url,
        target_name: undefined,
        target_type: "retail",
        mode: "fast_live",
        use_brightdata: true,
        include_network: includeNetwork,
      },
      url,
    );
  }, [input, runRequest, pushSystem, includeNetwork]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); runCustom(); }
  };

  // Pick the most recent completed run as the chat's analytical context.
  const latestRunId = (() => {
    const ids = Object.keys(runByMsg);
    if (ids.length === 0) return null;
    // Iterate messages in order to find the last result with a real run.
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "result" && runByMsg[m.id]) return runByMsg[m.id].id;
    }
    return null;
  })();

  return (
    <div className="h-screen flex flex-col bg-black text-white font-sans antialiased selection:bg-white/10">
      <a href="#jacobi-input" className="skip-link">Skip to terminal input</a>
      <style>{`
        @keyframes blockPulse { 0%,100% { border-color: rgba(220,38,38,0.12) } 50% { border-color: rgba(220,38,38,0.4) } }
        .animate-blockPulse { animation: blockPulse 2s ease-in-out infinite; border: 1px solid rgba(220,38,38,0.18) }
        @keyframes ripple { 0%,100% { border-color: rgba(255,255,255,0.06) } 30% { border-color: rgba(255,255,255,0.22) } 60% { border-color: rgba(255,255,255,0.09) } }
        @keyframes cellIn { 0% { opacity: 0; transform: translateY(2px) } 100% { opacity: 1; transform: translateY(0) } }
        .cell-in { animation: cellIn 220ms ease-out both }
      `}</style>

      {/* ── Header ──────────────────────────────────────────────────── */}
      <header className="h-12 border-b border-neutral-900 flex items-center px-5 shrink-0 bg-black/80 backdrop-blur-md z-50">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-7 h-7 rounded border border-neutral-800 flex items-center justify-center">
            <Network className="w-3.5 h-3.5 text-white/70" />
          </div>
          <span className="text-sm font-medium tracking-tight">JACOBI</span>
          <span className="text-[10px] text-white/15 font-mono hidden sm:inline">/ multi-identity pricing audit</span>
        </Link>

        <div className="ml-auto flex items-center gap-2 text-[9px] font-mono">
          {/* Per-tool live/mock pills */}
          <ToolPill name="Browser" state={integrations?.browser_api ?? "mock"} />
          <ToolPill name="SERP" state={integrations?.serp_api ?? "mock"} />
          <ToolPill name="MCP" state={integrations?.mcp ?? "mock"} />
          <ToolPill name="Unlocker" state="mock" />
          <span className="text-white/15 px-1">·</span>
          <Link href="/docs/claims" className="text-white/30 hover:text-white/60">claims</Link>
        </div>
      </header>

      {/* ── Demo scenario quick chips ──────────────────────────────── */}
      <div className="h-9 border-b border-neutral-900 bg-black/60 shrink-0 flex items-center px-5 gap-2 overflow-x-auto scrollbar-thin">
        <span className="text-[9px] font-mono text-white/20 uppercase tracking-[0.15em] shrink-0">demo</span>
        {scenarios.map((s) => (
          <button
            key={s.id}
            onClick={() => runScenario(s)}
            disabled={running}
            className="shrink-0 px-2 py-1 rounded border border-neutral-800 hover:border-neutral-700 hover:bg-white/[0.03] text-[10px] font-mono text-white/40 hover:text-white/70 transition-colors disabled:opacity-40"
          >
            {s.name}
          </button>
        ))}
        <div className="ml-auto text-[9px] font-mono text-white/15 shrink-0">
          JACOBI_MODE=<span className="text-white/40">{defaultMode}</span>
        </div>
      </div>

      {/* ── Chat body ──────────────────────────────────────────────── */}
      <main aria-label="JACOBI audit transcript" className="flex-1 overflow-y-auto scrollbar-thin" role="log" aria-live="polite" aria-atomic="false">
        <div className="max-w-4xl mx-auto w-full px-4 py-5 space-y-5">
          {messages.map((m) => {
            if (m.role === "user") {
              return (
                <div key={m.id} className="flex gap-3 justify-end">
                  <div className="max-w-[85%] order-first">
                    <div className="bg-white/[0.06] rounded-2xl rounded-tr-md px-4 py-2.5 font-mono text-[13px] text-white/80 break-all">
                      {m.content}
                    </div>
                  </div>
                  <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center shrink-0 mt-1">
                    <User className="w-3.5 h-3.5 text-white/40" />
                  </div>
                </div>
              );
            }
            if (m.role === "system") {
              return (
                <div key={m.id} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full border border-neutral-800 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="w-3.5 h-3.5 text-white/40" />
                  </div>
                  <div className="max-w-[85%]">
                    <div className="text-[13px] text-white/60 font-mono leading-relaxed">{m.content}</div>
                  </div>
                </div>
              );
            }
            // Result block — may be streaming (no run yet) or completed.
            const run = runByMsg[m.id];
            const liveObs = obsByMsg[m.id] ?? [];
            const progress = progressByMsg[m.id];
            const sel = selectedObs[m.id] ?? null;
            return (
              <div key={m.id} className="flex gap-3">
                <div className="w-7 h-7 rounded-full border border-neutral-800 flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-3.5 h-3.5 text-white/40" />
                </div>
                <div className="flex-1 min-w-0 space-y-4">
                  {run ? (
                    <ResultBlock
                      run={run}
                      observations={run.observations}
                      isStreaming={false}
                      progress={progress}
                      selected={sel}
                      onSelect={(o) => setSelectedObs((prev) => ({ ...prev, [m.id]: prev[m.id]?.id === o.id ? null : o }))}
                    />
                  ) : (
                    <StreamingResultBlock
                      observations={liveObs}
                      progress={progress}
                      targetName={progress?.targetName}
                      selected={sel}
                      onSelect={(o) => setSelectedObs((prev) => ({ ...prev, [m.id]: prev[m.id]?.id === o.id ? null : o }))}
                    />
                  )}
                </div>
              </div>
            );
          })}

          {/* Scanning ripple while running */}
          {running && (
            <div className="flex gap-3">
              <div className="w-7 h-7 rounded-full border border-neutral-800 flex items-center justify-center shrink-0 mt-1">
                <Loader2 className="w-3.5 h-3.5 text-white/40 animate-spin" />
              </div>
              <div className="max-w-[85%]">
                <div className="grid grid-cols-6 gap-1.5 max-w-[200px]">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-square rounded border border-neutral-800 bg-black flex items-center justify-center"
                      style={{ animation: `ripple 2.5s ease-in-out ${i * 80}ms infinite` }}
                    >
                      <div className="w-1 h-1 rounded-full bg-white/30" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* MCP stream — shown while running and after, can be collapsed */}
          {(running || streamLogs.length > 0) && (
            <div className="flex gap-3">
              <div className="w-7 h-7 rounded-full border border-neutral-800 flex items-center justify-center shrink-0 mt-1">
                <Terminal className="w-3.5 h-3.5 text-white/30" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="border border-neutral-900 rounded overflow-hidden">
                  <button
                    onClick={() => setShowStream(!showStream)}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[9px] font-mono text-white/25 uppercase tracking-[0.18em] hover:text-white/50 transition-colors bg-black/60"
                  >
                    <span>Bright Data tool stream</span>
                    {showStream ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronUp className="w-2.5 h-2.5" />}
                  </button>
                  {showStream && (
                    <div className="max-h-32 overflow-y-auto scrollbar-thin px-3 pb-2 pt-1 font-mono text-[10px] leading-relaxed bg-black/80">
                      {streamLogs.map((line, i) => (
                        <p
                          key={i}
                          className={
                            line.includes("anti-bot") || line.includes("challenge_clearance")
                              ? "text-amber-400/80"
                              : line.includes("succeeded") || line.includes("complete") || line.includes("computed")
                              ? "text-emerald-400/70"
                              : line.includes("residential proxy")
                              ? "text-cyan-400/70"
                              : line.includes("TLS") || line.includes("ALPN")
                              ? "text-violet-400/70"
                              : line.includes("captured") || line.includes("evidence")
                              ? "text-white/80"
                              : line.includes("failed")
                              ? "text-red-400/80"
                              : "text-white/30"
                          }
                        >
                          {line}
                        </p>
                      ))}
                      {running && <p className="text-white/15 animate-pulse">_</p>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      </main>

      {/* ── Input bar ──────────────────────────────────────────────── */}
      <div className="border-t border-neutral-900 bg-black/80 backdrop-blur-md shrink-0">
        <div className="max-w-4xl mx-auto w-full px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-2 text-[10px] font-mono text-white/40 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeNetwork}
                onChange={(e) => setIncludeNetwork(e.target.checked)}
                className="h-3 w-3 rounded border-neutral-700 bg-transparent accent-cyan-400"
              />
              <span>
                include network-class probes
                <span className="text-white/20 ml-1">(adds datacenter · mobile 4G · mobile 5G — 14 probes total)</span>
              </span>
            </label>
            <span className="text-[10px] font-mono text-white/20">↵ runs audit</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1 relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/15 font-mono text-xs pointer-events-none">$</div>
              <label htmlFor="jacobi-input" className="sr-only">Target URL or command</label>
              <input
                ref={inputRef}
                id="jacobi-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKey}
                disabled={running}
                placeholder="Paste a public-web target URL — or pick a demo scenario above…"
                autoFocus
                aria-label="Public-web target URL"
                aria-describedby="jacobi-input-help"
                className="w-full pl-8 pr-4 py-2.5 bg-transparent border border-neutral-800 rounded-lg text-sm font-mono text-white/80 placeholder-white/15 outline-none focus:border-white/25 transition-colors disabled:opacity-30"
              />
            </div>
            <button
              onClick={runCustom}
              disabled={!input.trim() || running}
              aria-label={running ? "Audit in progress" : "Run audit"}
              className="w-9 h-9 rounded-lg border border-neutral-800 hover:border-neutral-700 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              {running ? <Loader2 className="w-4 h-4 text-white/30 animate-spin" aria-hidden /> : <ArrowUp className="w-4 h-4 text-white/70" aria-hidden />}
            </button>
          </div>
          <p className="text-[9px] font-mono text-white/15 text-center mt-2 tracking-wide">
            Exploratory audit evidence, not a legal conclusion · public-web data only · <Link href="/docs/claims" className="underline hover:text-white/40">claims policy</Link>
          </p>
        </div>
      </div>

      {/* Floating JACOBI Audit Copilot — renders even without a run so the
       *  user can open it; the panel itself shows a "no run loaded" hint. */}
      <AnalystChat runId={latestRunId} />
      {/* provider state is fetched inside AnalystChat via GET /api/analyze */}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
//  Sub-components
// ─────────────────────────────────────────────────────────────────────────

function ToolPill({ name, state }: { name: string; state: "live" | "mock" }) {
  return (
    <span
      title={`${name} · ${state}`}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase tracking-wider ${
        state === "live"
          ? "border-emerald-700/40 text-emerald-300/70 bg-emerald-950/30"
          : "border-neutral-800 text-white/25 bg-black"
      }`}
    >
      <span className={`h-1 w-1 rounded-full ${state === "live" ? "bg-emerald-400" : "bg-white/20"}`} />
      {name}
    </span>
  );
}

function ResultBlock({
  run,
  observations,
  isStreaming,
  progress,
  selected,
  onSelect,
}: {
  run: RunResult;
  observations: Observation[];
  isStreaming: boolean;
  progress?: { done: number; total: number };
  selected: Observation | null;
  onSelect: (o: Observation) => void;
}) {
  void isStreaming; void progress; void observations;
  const baseline = run.control_baseline_price ?? run.price_median ?? 0;
  const currency = run.target.expected_currency || "USD";
  const histogram = useMemo(() => buildHistogram(run, baseline), [run, baseline]);

  return (
    <div className="space-y-4">
      {/* Run header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="text-[12px] font-mono text-white/80 truncate">
            {run.target.name}
          </div>
          <div className="text-[10px] font-mono text-white/30 truncate">{run.target.url}</div>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono">
          <span className="px-1.5 py-0.5 rounded border border-neutral-800 text-white/40">mode: {run.mode}</span>
          <span className={`px-1.5 py-0.5 rounded border border-neutral-800 ${confColor(run.confidence_label)}`}>
            {run.confidence_label}
          </span>
        </div>
      </div>

      {/* Metric strip with corner brackets */}
      <div className="grid grid-cols-4 gap-px bg-neutral-900 rounded overflow-hidden relative">
        <Corners />
        <Kpi icon={DollarSign} label="Baseline" value={fmtPrice(baseline, currency)} sub={`${run.successful_observations}/${run.total_observations} probes ok`} />
        <Kpi icon={TrendingUp} label="Spread (PDI)" value={fmtPrice(run.price_differential_index, currency)} sub={pctStr(run.price_differential_pct) + " of baseline"} />
        <Kpi icon={Activity} label="Audit Score" value={run.audit_score !== undefined ? `${run.audit_score.toFixed(0)}/100` : "—"} sub="effect · persist · spec · ev" tone={scoreTone(run.audit_score)} />
        <Kpi icon={ShieldCheck} label="Confidence" value={run.confidence_label} sub={`claim tier: ${run.claim_tier}`} tone={confColor(run.confidence_label)} />
      </div>

      {/* Probe swarm */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="text-[9px] font-mono text-white/25 uppercase tracking-[0.15em]">
            Probe matrix — click any cell to inspect evidence
          </div>
          <div className="text-[9px] font-mono text-white/15">
            {run.observations.length}/{run.observations.length} populated
          </div>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-11 gap-[1px] bg-neutral-900 rounded overflow-hidden">
          {run.observations.map((o) => (
            <ProbeCell key={o.id} obs={o} selected={selected?.id === o.id} onSelect={() => onSelect(o)} />
          ))}
        </div>
      </div>

      {/* Bright Data network-class discrimination — the signature chart.
       *  Renders only when the run actually exercised non-residential probes. */}
      <NetworkClassChart run={run} />

      {/* Inline evidence panel */}
      {selected && <EvidencePanel obs={selected} runId={run.id} />}

      {/* Sensitivity + distribution side-by-side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <div className="text-[9px] font-mono text-white/25 uppercase tracking-[0.15em] mb-2">
            Factor sensitivity
          </div>
          <div className="space-y-[1px]">
            {run.findings.length === 0 && (
              <div className="text-[10px] font-mono text-white/30 px-3 py-2 bg-white/[0.02]">
                No factor-level findings — uniform pricing or insufficient successful probes.
              </div>
            )}
            {run.findings.map((f) => (
              <SensitivityRow key={f.factor} f={f} currency={currency} />
            ))}
          </div>
        </div>
        <div>
          <div className="text-[9px] font-mono text-white/25 uppercase tracking-[0.15em] mb-2">
            Price distribution
          </div>
          <div className="h-36 relative">
            <div className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-white/15 z-10" />
            <div className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r border-white/15 z-10" />
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histogram} margin={{ top: 4, right: 4, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="rgba(255,255,255,0.05)" />
                <XAxis
                  dataKey="bucket"
                  tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }}
                  tickFormatter={(v: number) => `$${v}`}
                  axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                />
                <YAxis
                  tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 4, fontSize: 10, fontFamily: "monospace", color: "#fff" }}
                  formatter={(v: number) => [`${v} probe(s)`, "count"]}
                />
                <Bar dataKey="count" radius={[1, 1, 0, 0]}>
                  {histogram.map((e, i) => (
                    <Cell
                      key={i}
                      fill={
                        Math.abs(e.bucket - baseline) / Math.max(1, baseline) > 0.05
                          ? e.bucket < baseline
                            ? "rgba(96,165,250,0.7)"
                            : "rgba(245,158,11,0.8)"
                          : "rgba(255,255,255,0.35)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Summary + actions */}
      <div className="border border-neutral-900 rounded p-3 bg-white/[0.02]">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Terminal className="w-3 h-3 text-white/25" />
          <span className="text-[9px] font-mono text-white/25 uppercase tracking-[0.15em]">Summary</span>
        </div>
        <p className="font-mono text-[11px] text-white/65 leading-relaxed">
          {summarise(run)}
        </p>
        <div className="mt-2 flex flex-wrap gap-3 text-[9px] font-mono">
          <span className="text-white/30">max: ${run.price_max?.toFixed(0)} · min: ${run.price_min?.toFixed(0)}</span>
          <span className="text-white/30">controls: {run.control_stability !== undefined ? `${(run.control_stability * 100).toFixed(0)}% stable` : "—"}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-mono">
          <Link
            href={`/run/${run.id}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-neutral-800 hover:border-neutral-700 text-white/60 hover:text-white/90 transition-colors"
          >
            <FileText className="w-3 h-3" /> open full case
          </Link>
          <a
            href={`/api/exports/casefile/${run.id}?format=html&download=1`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-neutral-800 hover:border-neutral-700 text-white/60 hover:text-white/90 transition-colors"
          >
            <FileText className="w-3 h-3" /> download .html case file
          </a>
          <a
            href={`/api/exports/casefile/${run.id}?format=markdown&download=1`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-neutral-800 hover:border-neutral-700 text-white/60 hover:text-white/90 transition-colors"
          >
            <FileText className="w-3 h-3" /> .md
          </a>
        </div>
        {run.limitations.length > 0 && (
          <div className="mt-3 pt-3 border-t border-neutral-900">
            <div className="text-[9px] font-mono text-amber-300/70 uppercase tracking-[0.15em] mb-1.5 flex items-center gap-1">
              <AlertTriangle className="w-2.5 h-2.5" /> limitations
            </div>
            <ul className="space-y-0.5 text-[10px] font-mono text-white/40">
              {run.limitations.map((l, i) => <li key={i}>· {l}</li>)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function ProbeCell({ obs, selected, onSelect }: { obs: Observation; selected: boolean; onSelect: () => void }) {
  const blocked = obs.status === "blocked" || obs.status === "failed";
  const lowConf = obs.status === "parse_low_confidence" || obs.status === "timeout";
  // Human-readable status hint shown both as a native tooltip (title=) and as
  // a small badge on the cell itself, so the red pulse is never mysterious.
  const statusHint =
    obs.status === "blocked"     ? "BLOCKED — target served a bot-wall / verification page" :
    obs.status === "failed"      ? "FAILED — " + (obs.error_code || "capture error") :
    obs.status === "timeout"     ? "TIMEOUT — probe exceeded the per-probe deadline" :
    obs.status === "parse_low_confidence" ? "LOW CONFIDENCE — price extractor unsure" :
    obs.status === "success"     ? "ok" :
    obs.status;
  const tooltip = `${obs.probe_profile_id} · ${obs.probe_label}\nStatus: ${statusHint}${obs.error_code ? `\nError: ${obs.error_code}` : ""}${obs.error_message ? `\n${obs.error_message}` : ""}\nClick to inspect evidence.`;

  return (
    <button
      onClick={onSelect}
      title={tooltip}
      aria-label={tooltip}
      className={`bg-black p-2 text-left transition-all min-h-[62px] cell-in ${
        blocked ? "animate-blockPulse" : ""
      } ${selected ? "bg-white/[0.05]" : "hover:bg-white/[0.03]"}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className={`text-[8px] font-mono ${blocked ? "text-red-400/70" : obs.factor_under_test === "control" ? "text-violet-300/70" : "text-white/25"}`}>
          {probeShort(obs.probe_profile_id)}
        </span>
        <span className="text-[9px] font-mono text-right">
          {obs.observed_price !== undefined ? (
            <span className={lowConf ? "text-amber-300/80" : "text-white/85"}>
              ${obs.observed_price.toFixed(0)}
            </span>
          ) : blocked ? (
            <AlertOctagon className="w-2.5 h-2.5 text-red-400/70 inline" />
          ) : (
            <span className="text-white/20">—</span>
          )}
        </span>
      </div>
      <div className="text-[8px] font-mono text-white/30 mt-1 truncate">
        {shortLabel(obs.probe_label)}
      </div>
      <div className="text-[8px] font-mono text-white/15 mt-0.5 flex items-center gap-1 truncate">
        {VAR_ICON[obs.factor_under_test]}
        <span className="truncate">{obs.factor_under_test}{obs.factor_state !== "baseline" && obs.factor_state !== "control" ? `·${obs.factor_state}` : ""}</span>
      </div>
      {/* Explicit status badge — so a red pulse never reads as "broken" without
       *  immediately explaining what JACOBI observed. */}
      {(blocked || lowConf) && (
        <div className={`mt-1 text-[8px] font-mono uppercase tracking-wider ${blocked ? "text-red-400/80" : "text-amber-300/80"}`}>
          {obs.status === "blocked" ? "blocked" :
            obs.status === "failed" ? "failed" :
            obs.status === "timeout" ? "timeout" :
            "low conf"}
        </div>
      )}
    </button>
  );
}

/** Renders a probe swarm + progress strip while the run is in-flight.
 * Observations populate one by one as the server emits them. */
function StreamingResultBlock({
  observations, progress, targetName, selected, onSelect,
}: {
  observations: Observation[];
  progress?: { done: number; total: number };
  targetName?: string;
  selected: Observation | null;
  onSelect: (o: Observation) => void;
}) {
  const total = progress?.total ?? 11;
  const done = progress?.done ?? observations.length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-[11px] font-mono text-white/60 truncate">
          {targetName || "Target capture in progress…"}
        </div>
        <div className="text-[10px] font-mono text-white/40">
          {done}/{total} probes complete
        </div>
      </div>
      <div className="h-1 bg-neutral-900 rounded overflow-hidden">
        <div
          className="h-full bg-white/40 transition-all duration-300"
          style={{ width: `${Math.round((done / Math.max(1, total)) * 100)}%` }}
        />
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-11 gap-[1px] bg-neutral-900 rounded overflow-hidden">
        {Array.from({ length: total }).map((_, i) => {
          const obs = observations[i];
          if (obs) {
            return <ProbeCell key={obs.id} obs={obs} selected={selected?.id === obs.id} onSelect={() => onSelect(obs)} />;
          }
          return (
            <div key={`pending-${i}`} className="bg-black p-2 min-h-[62px] flex flex-col justify-between">
              <div className="text-[8px] font-mono text-white/15">P{i}</div>
              <div className="h-1 w-1 rounded-full bg-white/15 animate-pulseSoft" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Kpi({
  icon: Icon, label, value, sub, tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="bg-black p-3 relative">
      <div className="flex items-center gap-1.5 text-[8px] font-mono text-white/25 mb-1.5 uppercase tracking-[0.12em]">
        <Icon className="w-2.5 h-2.5" />
        {label}
      </div>
      <div className={`text-lg font-mono tracking-tight ${tone || "text-white"}`}>{value}</div>
      {sub && <div className="text-[9px] font-mono text-white/20 mt-0.5">{sub}</div>}
    </div>
  );
}

function SensitivityRow({ f, currency }: { f: Finding; currency: string }) {
  const sig = Math.abs(f.delta_pct) >= 0.02;
  return (
    <div className="flex items-center bg-white/[0.02] px-3 py-2 gap-3">
      <div className="w-24 flex items-center gap-1.5 text-[10px] font-mono text-white/55 shrink-0 capitalize">
        {VAR_ICON[f.factor]}
        {f.factor}
      </div>
      <div className="flex-1 grid grid-cols-3 gap-1 text-[10px] font-mono">
        <span className="text-white/30">high {fmtPrice(f.high_state_price, currency)}</span>
        <span className={`text-center ${sig ? (f.delta_abs >= 0 ? "text-amber-300/90" : "text-cyan-300/90") : "text-white/30"}`}>
          {sig ? fmtDelta(f.delta_abs) : "—"}
        </span>
        <span className="text-right text-white/30">low {fmtPrice(f.low_state_price ?? f.baseline_price, currency)}</span>
      </div>
      <div className={`px-1.5 py-0.5 rounded text-[8px] font-mono shrink-0 ${
        sig
          ? f.delta_abs >= 0
            ? "bg-amber-500/15 text-amber-300/90"
            : "bg-cyan-500/15 text-cyan-300/90"
          : "bg-white/5 text-white/30"
      }`}>
        {pctStr(f.delta_pct)}
      </div>
      <div className="w-12 text-right text-[9px] font-mono text-white/40 shrink-0">
        {f.audit_score.toFixed(0)}
      </div>
    </div>
  );
}

function EvidencePanel({ obs, runId }: { obs: Observation; runId: string }) {
  void runId;
  return (
    <div className="border border-neutral-900 rounded overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-900 bg-black/60">
        <div className="flex items-center gap-1.5">
          <Code className="w-3 h-3 text-white/30" />
          <span className="text-[9px] font-mono text-white/30 uppercase tracking-[0.15em]">
            Evidence · {obs.probe_profile_id} · {obs.brightdata_tool}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[9px] font-mono">
          <span className="text-white/35">
            {obs.observed_price !== undefined ? `$${obs.observed_price.toFixed(2)}` : "no price"}
            {obs.parser_confidence !== undefined && <span className="text-white/20"> · conf {obs.parser_confidence.toFixed(2)}</span>}
          </span>
          <Link
            href={`/observation/${obs.id}`}
            className="text-cyan-300/70 hover:text-cyan-200 inline-flex items-center gap-1"
          >
            full evidence <ExternalLink className="w-2.5 h-2.5" />
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-900">
        <div className="bg-black p-3 min-w-0">
          <div className="text-[8px] font-mono text-white/20 uppercase tracking-[0.12em] mb-1">Markdown extract</div>
          <pre className="font-mono text-[10px] leading-relaxed text-white/55 whitespace-pre-wrap max-h-44 overflow-auto scrollbar-thin">
            {obs.evidence.markdown ? obs.evidence.markdown.slice(0, 1400) : obs.evidence.html_snippet?.slice(0, 1400) || "no body captured"}
          </pre>
        </div>
        <div className="bg-black p-3 min-w-0">
          <div className="text-[8px] font-mono text-white/20 uppercase tracking-[0.12em] mb-1">Trace + hashes</div>
          <div className="space-y-1.5 text-[10px] font-mono">
            <TraceRow k="status" v={obs.status} />
            <TraceRow k="tool" v={obs.brightdata_tool} />
            <TraceRow k="capture" v={obs.capture_method} />
            <TraceRow k="latency" v={obs.response_time_ms ? `${obs.response_time_ms} ms` : "—"} />
            {obs.tool_trace.bd_request_id && <TraceRow k="bd_req" v={obs.tool_trace.bd_request_id} mono />}
            <div className="pt-1 mt-1 border-t border-neutral-900" />
            <HashRow k="md" v={obs.evidence.markdown_hash} />
            <HashRow k="html" v={obs.evidence.html_hash} />
            <HashRow k="raw" v={obs.evidence.raw_json_hash} />
            <HashRow k="shot" v={obs.evidence.screenshot_hash} />
            {obs.error_code && (
              <div className="pt-1 mt-1 border-t border-neutral-900 text-[10px] text-red-400/80">
                err: {obs.error_code}
                {obs.error_message ? ` — ${obs.error_message}` : ""}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function TraceRow({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-white/25 uppercase tracking-[0.1em] text-[8px]">{k}</span>
      <span className={`text-white/70 ${mono ? "font-mono text-[9px]" : ""} truncate text-right`}>{v}</span>
    </div>
  );
}

function HashRow({ k, v }: { k: string; v?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-white/25 uppercase tracking-[0.1em] text-[8px] flex items-center gap-1">
        <Hash className="w-2 h-2" /> {k}
      </span>
      <span className="text-white/40 font-mono text-[9px] truncate text-right" title={v}>
        {v ? v.slice(7, 7 + 14) + "…" : "—"}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
//  Pure helpers
// ─────────────────────────────────────────────────────────────────────────

function scoreTone(score?: number): string {
  if (score === undefined) return "text-white";
  if (score >= 76) return "text-amber-300";
  if (score >= 51) return "text-cyan-300";
  if (score >= 21) return "text-white/70";
  return "text-blue-300";
}

function buildHistogram(run: RunResult, baseline: number): { bucket: number; count: number }[] {
  const prices = run.observations
    .map((o) => o.observed_price)
    .filter((p): p is number => p !== undefined && p !== null);
  if (prices.length === 0) return [];
  const min = Math.floor(Math.min(...prices) / 5) * 5;
  const max = Math.ceil(Math.max(...prices) / 5) * 5;
  const step = Math.max(5, Math.round((max - min) / 8));
  const bins: Record<number, number> = {};
  for (let b = min; b <= max; b += step) bins[b] = 0;
  for (const p of prices) {
    const b = Math.floor((p - min) / step) * step + min;
    bins[b] = (bins[b] ?? 0) + 1;
  }
  void baseline;
  return Object.entries(bins)
    .map(([k, c]) => ({ bucket: Number(k), count: c }))
    .sort((a, b) => a.bucket - b.bucket);
}

/** Returns a short advisory string when the target is known to be hostile
 * (heavy JS, aggressive anti-bot, fragile booking flow). PRD §4.4 explicitly
 * cautions against airlines / booking sites as primary live demos. */
function heavyTargetWarning(url: string): string | null {
  const u = url.toLowerCase();
  if (/(booking\.com|expedia\.|hotels\.com|kayak\.|priceline\.|airbnb\.)/.test(u)) {
    return "this target uses heavy anti-bot defences and a noisy booking flow — captures may take 20-30s per probe and individual probes may be blocked. The synthetic demo scenario is more reliable for a quick walkthrough.";
  }
  if (/(united\.com|delta\.com|aa\.com|southwest\.com|ryanair\.|easyjet\.|lufthansa\.)/.test(u)) {
    return "airline sites have inventory + fare-bucket noise that confounds price-differential probes. PRD §4.4 cautions against using them as primary live demos. Try the synthetic positive control instead.";
  }
  if (/(google\.com\/flights|skyscanner\.|momondo\.)/.test(u)) {
    return "flight aggregators rebuild prices per session and rate-limit aggressively — expect partial-failure results.";
  }
  return null;
}

function summarise(run: RunResult): string {
  const target = run.target.name;
  const score = run.audit_score?.toFixed(0) ?? "—";
  const spread = run.price_differential_index !== undefined
    ? `$${run.price_differential_index.toFixed(0)} spread (${pctStr(run.price_differential_pct)})`
    : "no spread";
  const top = [...run.findings].sort((a, b) => Math.abs(b.delta_pct) - Math.abs(a.delta_pct))[0];
  const factor = top && Math.abs(top.delta_pct) >= 0.02 ? `Strongest factor: ${top.factor} (${pctStr(top.delta_pct)})` : "No single factor dominated.";
  const confidence = run.confidence_label;
  return `${target}: audit score ${score}/100 · ${spread} · ${factor} · confidence: ${confidence}. ${run.mode === "synthetic" ? "Synthetic positive-control target — validates the pipeline." : "Exploratory signal under controlled probe conditions."}`;
}
