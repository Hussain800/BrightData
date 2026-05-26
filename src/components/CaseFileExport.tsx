"use client";

import { useState } from "react";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { Button } from "./ui/Button";
import { Badge } from "./ui/Badge";
import { Download, FileText, FileCode } from "lucide-react";

interface Props {
  runId: string;
}

interface CaseResp {
  casefile_id: string;
  format: "html" | "markdown";
  content: string;
  content_hash: string;
  download_url: string;
}

export function CaseFileExport({ runId }: Props) {
  const [resp, setResp] = useState<CaseResp | null>(null);
  const [loading, setLoading] = useState<"html" | "markdown" | null>(null);

  async function generate(format: "html" | "markdown") {
    setLoading(format);
    try {
      const r = await fetch(`/api/exports/casefile/${runId}?format=${format}`);
      const data = await r.json();
      setResp(data);
    } finally {
      setLoading(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Case File Export</CardTitle>
        <CardDescription>
          Analyst-ready report. Includes claims policy, limitations, alternative explanations,
          full observation table, and SHA-256 hashes for every preserved artefact.
        </CardDescription>
      </CardHeader>
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => generate("html")} disabled={loading !== null}>
            <FileCode className="h-4 w-4" /> {loading === "html" ? "Generating…" : "Generate HTML"}
          </Button>
          <Button variant="outline" onClick={() => generate("markdown")} disabled={loading !== null}>
            <FileText className="h-4 w-4" /> {loading === "markdown" ? "Generating…" : "Generate Markdown"}
          </Button>
          {resp && (
            <a
              href={`/api/exports/casefile/${runId}?format=${resp.format}&download=1`}
              className="inline-flex items-center gap-2 h-9 px-4 text-sm bg-bg-elev hover:bg-border rounded-md text-fg"
            >
              <Download className="h-4 w-4" /> Download .{resp.format === "html" ? "html" : "md"}
            </a>
          )}
        </div>

        {resp && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <Badge tone="info">format: {resp.format}</Badge>
              <span className="text-[11px] font-mono text-fg-dim truncate ml-3">
                {resp.content_hash}
              </span>
            </div>
            {resp.format === "html" ? (
              <iframe
                title="Case file preview"
                srcDoc={resp.content}
                className="w-full h-[480px] rounded-lg border border-border bg-white"
              />
            ) : (
              <pre className="max-h-[480px] overflow-auto scrollbar-thin px-4 py-3 text-[12px] leading-relaxed font-mono text-fg-muted whitespace-pre-wrap border border-border rounded-lg bg-bg-panel">
                {resp.content}
              </pre>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
