"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Send to whatever telemetry sink exists. We just log here.
    // eslint-disable-next-line no-console
    console.error("[jacobi] route error", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-black text-white px-6">
      <div className="max-w-md w-full border border-neutral-900 rounded-lg p-6">
        <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-red-400/70">
          run failed
        </div>
        <h1 className="text-lg font-mono text-white/80 mt-1">Something broke on this page.</h1>
        <p className="text-sm text-white/50 mt-2">
          The error has been logged. No probes were charged, no secrets were exposed in the response.
        </p>
        {error.digest && (
          <p className="text-[10px] font-mono text-white/30 mt-3">trace: {error.digest}</p>
        )}
        <div className="mt-5 flex gap-2">
          <button
            onClick={reset}
            className="px-3 py-1.5 rounded border border-neutral-800 hover:border-neutral-700 text-sm font-mono text-white/80"
          >
            Try again
          </button>
          <a
            href="/"
            className="px-3 py-1.5 rounded border border-neutral-800 hover:border-neutral-700 text-sm font-mono text-white/80"
          >
            Back to terminal
          </a>
        </div>
      </div>
    </div>
  );
}
