"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "./ui/Badge";

interface Health {
  status: string;
  version: string;
  default_mode: string;
  integrations: {
    browser_api: "live" | "mock";
    serp_api: "live" | "mock";
    mcp: "live" | "mock";
    web_unlocker: "live" | "mock";
  };
  brightdata_configured: boolean;
}

export function TopBar() {
  const [h, setH] = useState<Health | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setH)
      .catch(() => null);
  }, []);

  return (
    <header className="border-b border-border bg-bg-panel/80 backdrop-blur sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="h-7 w-7 rounded-md bg-gradient-to-br from-accent via-accent-info to-accent-violet" />
          <div>
            <div className="font-semibold text-fg leading-tight">JACOBI</div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-fg-dim">Multi-Identity Pricing Audit</div>
          </div>
        </Link>
        <nav className="flex items-center gap-3 text-sm text-fg-muted">
          <Link href="/" className="hover:text-fg">Run</Link>
          <span className="text-fg-dim">·</span>
          <Link href="/docs/claims" className="hover:text-fg">Claims policy</Link>
          <span className="text-fg-dim">·</span>
          <a href="https://docs.brightdata.com/scraping-automation/scraping-browser/introduction" target="_blank" rel="noreferrer" className="hover:text-fg">Bright Data</a>
          <div className="pl-3 ml-1 border-l border-border flex items-center gap-1.5">
            {h ? (
              <>
                <ToolPill label="Browser API" state={h.integrations.browser_api} />
                <ToolPill label="SERP API" state={h.integrations.serp_api} />
                <ToolPill label="MCP" state={h.integrations.mcp} />
                <ToolPill label="Unlocker" state="mock" />
              </>
            ) : (
              <span className="text-fg-dim text-xs">…</span>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

function ToolPill({ label, state }: { label: string; state: "live" | "mock" }) {
  return (
    <Badge tone={state === "live" ? "ok" : "neutral"} title={`${label}: ${state}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${state === "live" ? "bg-accent-ok" : "bg-fg-dim"}`} />
      {label}
    </Badge>
  );
}
