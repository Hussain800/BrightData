import { notFound } from "next/navigation";
import { ClaimBanner } from "@/components/ClaimBanner";
import { TopBar } from "@/components/TopBar";
import { ProbeMatrix, ProbeMatrixLegend } from "@/components/ProbeMatrix";
import { FindingsDashboard } from "@/components/FindingsDashboard";
import { BrightDataTraceSummary } from "@/components/BrightDataTraceSummary";
import { CaseFileExport } from "@/components/CaseFileExport";
import { RunStatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { getRun } from "@/lib/store";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: { id: string } }) {
  const run = await getRun(params.id);
  if (!run) notFound();

  return (
    <div>
      <TopBar />
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" /> Back to Run Composer
        </Link>

        <header className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-semibold text-fg">{run.target.name}</h1>
            <div className="text-sm text-fg-muted font-mono flex items-center gap-2 mt-1">
              <span>{run.target.url}</span>
              <span className="text-fg-dim">·</span>
              <span>Run {run.id}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <RunStatusBadge status={run.status} />
            <Badge tone="violet">claim tier: {run.claim_tier}</Badge>
            <Badge tone="info">mode: {run.mode}</Badge>
            <Badge tone="neutral"><Clock className="h-3 w-3" /> {new Date(run.started_at).toLocaleString()}</Badge>
          </div>
        </header>

        <ClaimBanner />

        <FindingsDashboard run={run} />
        <ProbeMatrixLegend />
        <ProbeMatrix observations={run.observations} />
        <BrightDataTraceSummary run={run} />
        <CaseFileExport runId={run.id} />
      </main>
      <footer className="border-t border-border mt-12">
        <div className="max-w-7xl mx-auto px-6 py-6 text-xs text-fg-dim">
          JACOBI · Public-web evidence only · Findings are exploratory, not legal conclusions.
        </div>
      </footer>
    </div>
  );
}
