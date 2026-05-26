import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { EvidenceViewer } from "@/components/EvidenceViewer";
import { ClaimBanner } from "@/components/ClaimBanner";
import { listRuns } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ObservationPage({ params }: { params: { id: string } }) {
  const runs = await listRuns();
  for (const r of runs) {
    const obs = r.observations.find((o) => o.id === params.id);
    if (obs) {
      return (
        <div>
          <TopBar />
          <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            <Link
              href={`/run/${r.id}`}
              className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg"
            >
              <ArrowLeft className="h-4 w-4" /> Back to run {r.id}
            </Link>
            <header>
              <h1 className="text-xl font-semibold text-fg">Evidence · {obs.probe_profile_id}</h1>
              <div className="text-sm text-fg-muted">{obs.probe_label}</div>
            </header>
            <ClaimBanner />
            <EvidenceViewer obs={obs} evidence={obs.evidence} />
          </main>
        </div>
      );
    }
  }
  notFound();
}
