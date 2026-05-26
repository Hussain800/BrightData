"use client";

// JACOBI Audit Copilot chat panel. Receives an NDJSON stream from /api/analyze
// and renders the conversation, the provider/model badge, and the run-context
// indicator the user spec asks for.

import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Loader2, Send, Sparkles, User, AlertTriangle } from "lucide-react";

interface Props {
  runId: string | null;
}

interface Msg {
  id: string;
  role: "user" | "analyst";
  text: string;
  streaming?: boolean;
}

interface ProviderInfo {
  active: "gemini" | "groq" | "mock";
  model: string;
  configured: boolean;
}

const QUICK_QUESTIONS = [
  "Summarise the strongest signals in plain English.",
  "Did this prove discrimination?",
  "Why is the audit score what it is?",
  "Can I trust the geo result?",
  "Which observations were excluded? Why?",
  "What Bright Data tools were used per probe?",
];

let _mid = 0;
const nextMsgId = () => `am${++_mid}`;

export function AnalystChat({ runId }: Props) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  // Provider status fetched once when the panel opens — drives header pill.
  useEffect(() => {
    if (!open) return;
    fetch("/api/analyze").then((r) => r.json()).then((d) => setProvider(d)).catch(() => null);
  }, [open]);

  const ask = useCallback(async (question: string) => {
    if (busy || !question.trim()) return;
    const userMsg: Msg = { id: nextMsgId(), role: "user", text: question.trim() };
    const analystMsg: Msg = { id: nextMsgId(), role: "analyst", text: "", streaming: true };
    setMsgs((prev) => [...prev, userMsg, analystMsg]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ run_id: runId, question: userMsg.text }),
      });
      if (!res.body) throw new Error(`stream failed (HTTP ${res.status})`);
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
          let evt: { type: string; text?: string; message?: string; provider?: ProviderInfo["active"]; model?: string; run_id?: string | null; mode?: string | null };
          try { evt = JSON.parse(line); } catch { continue; }
          if (evt.type === "context") {
            if (evt.provider && evt.model) setProvider({ active: evt.provider, model: evt.model, configured: evt.provider !== "mock" });
            setActiveRunId(evt.run_id ?? null);
            setActiveMode(evt.mode ?? null);
          } else if (evt.type === "chunk" && evt.text) {
            setMsgs((prev) => prev.map((m) => m.id === analystMsg.id ? { ...m, text: m.text + evt.text } : m));
          } else if (evt.type === "done") {
            setMsgs((prev) => prev.map((m) => m.id === analystMsg.id ? { ...m, streaming: false } : m));
          } else if (evt.type === "error") {
            setMsgs((prev) => prev.map((m) => m.id === analystMsg.id ? { ...m, text: `Error: ${evt.message}`, streaming: false } : m));
          }
        }
      }
    } catch (e: unknown) {
      setMsgs((prev) => prev.map((m) => m.id === analystMsg.id ? { ...m, text: `Error: ${(e as Error).message}`, streaming: false } : m));
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [busy, runId]);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-24 right-6 z-40 px-3 py-2 rounded-lg border border-cyan-700/50 bg-cyan-950/50 hover:bg-cyan-900/40 text-cyan-200 text-xs font-mono flex items-center gap-2 shadow-lg backdrop-blur"
        aria-label="Open JACOBI Audit Copilot"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Ask the Audit Copilot
      </button>
    );
  }

  const providerLabel = provider
    ? `${provider.active === "mock" ? "mock" : provider.active} · ${provider.model}`
    : "loading provider…";

  return (
    <aside
      className="fixed bottom-20 right-6 z-40 w-[420px] max-w-[calc(100vw-32px)] h-[560px] max-h-[calc(100vh-160px)] flex flex-col bg-black/95 border border-neutral-800 rounded-xl shadow-2xl backdrop-blur"
      aria-label="JACOBI Audit Copilot chat"
    >
      <header className="px-3 py-2 border-b border-neutral-900 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-mono text-white/70">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            <span className="font-semibold">JACOBI Audit Copilot</span>
          </div>
          <button onClick={() => setOpen(false)} className="text-white/40 hover:text-white text-[14px]" aria-label="Close">
            ×
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1.5 text-[9px] font-mono uppercase tracking-wider">
          <div className="flex items-center gap-1.5 text-white/40">
            <span className={`h-1.5 w-1.5 rounded-full ${provider?.active === "mock" ? "bg-amber-400/80" : "bg-emerald-400/80"}`} aria-hidden />
            <span>{providerLabel}</span>
          </div>
          {runId ? (
            <div className="text-white/40 truncate" title={`run ${runId}`}>
              run <span className="text-cyan-300/70">{(activeRunId || runId).slice(0, 14)}</span>
              {activeMode && <span className="text-white/25"> · {activeMode}</span>}
            </div>
          ) : (
            <div className="text-amber-300/70 flex items-center gap-1"><AlertTriangle className="h-2.5 w-2.5" /> no run loaded</div>
          )}
        </div>
        <div className="text-[9px] font-mono text-white/30 mt-0.5">
          Using current run context · grounded answers only · conservative claims
        </div>
      </header>

      <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-3">
        {!runId && (
          <div className="text-[11px] font-mono text-amber-300/80 bg-amber-950/20 border border-amber-900/30 rounded p-2 leading-relaxed">
            I do not have an active JACOBI run loaded. Start or select a run first — click any demo scenario chip above the input bar (Synthetic Positive Control, Network-Class Discrimination, etc.), or paste a target URL.
          </div>
        )}
        {provider?.active === "mock" && runId && msgs.length === 0 && (
          <div className="text-[11px] font-mono text-amber-300/80 bg-amber-950/20 border border-amber-900/30 rounded p-2 leading-relaxed">
            Mock provider active — set <code className="text-amber-100">GEMINI_API_KEY</code> or <code className="text-amber-100">GROQ_API_KEY</code> in <code>.env.local</code> for real Copilot answers. Mock mode returns a deterministic templated summary.
          </div>
        )}
        {msgs.length === 0 && runId && (
          <div className="text-[11px] font-mono text-white/40 leading-relaxed">
            <div className="mb-2">Ask anything about this run. The Copilot only answers from run data — exclusions, evidence, scores, limitations — and never claims legal discrimination.</div>
            <div className="text-white/30 mb-1.5">try:</div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q, i) => (
                <button
                  key={i}
                  onClick={() => ask(q)}
                  className="text-left text-[10px] px-2 py-1 rounded border border-neutral-800 hover:border-cyan-700/60 hover:bg-cyan-950/30 text-white/60 hover:text-cyan-100"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className="flex gap-2">
            <div className="w-6 h-6 rounded-full border border-neutral-800 flex items-center justify-center shrink-0 mt-0.5">
              {m.role === "user" ? <User className="h-3 w-3 text-white/50" /> : <Bot className="h-3 w-3 text-cyan-300" />}
            </div>
            <div className={`text-[12px] font-mono leading-relaxed whitespace-pre-wrap break-words ${m.role === "user" ? "text-white/85" : "text-white/75"}`}>
              {m.text}
              {m.streaming && <span className="inline-block w-1.5 h-3 bg-cyan-300/70 ml-0.5 align-middle animate-pulse" aria-hidden />}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <footer className="border-t border-neutral-900 p-2 shrink-0">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input); } }}
            disabled={busy || !runId}
            placeholder={runId ? "Ask the Audit Copilot about this run…" : "Load a run first…"}
            aria-label="Question for the Audit Copilot"
            className="flex-1 px-2 py-1.5 bg-transparent border border-neutral-800 rounded-md text-[12px] font-mono text-white/85 placeholder-white/15 outline-none focus:border-cyan-700/60 disabled:opacity-40"
          />
          <button
            onClick={() => ask(input)}
            disabled={!input.trim() || busy || !runId}
            aria-label="Send question"
            className="w-8 h-8 rounded-md border border-neutral-800 hover:border-neutral-700 flex items-center justify-center disabled:opacity-30"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 text-cyan-300 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5 text-white/60" aria-hidden />}
          </button>
        </div>
      </footer>
    </aside>
  );
}
