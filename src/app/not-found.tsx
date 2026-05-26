import Link from "next/link";
import { TopBar } from "@/components/TopBar";

export default function NotFound() {
  return (
    <div>
      <TopBar />
      <main className="max-w-3xl mx-auto px-6 py-24 text-center">
        <div className="text-fg-dim text-sm uppercase tracking-widest">404</div>
        <h1 className="text-2xl font-semibold text-fg mt-2">Not found</h1>
        <p className="text-fg-muted mt-2">
          The run or observation you&apos;re looking for doesn&apos;t exist in this server&apos;s memory.
          Runs are kept in-process for demo simplicity — load a demo scenario to generate a fresh one.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 mt-6 h-9 px-4 rounded-md bg-accent text-bg text-sm font-medium hover:bg-accent/90"
        >
          Back to Run Composer
        </Link>
      </main>
    </div>
  );
}
