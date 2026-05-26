import { ShieldAlert } from "lucide-react";

export function ClaimBanner({ tone = "default" }: { tone?: "default" | "case" }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-accent-warm/30 bg-accent-warm/[0.06] px-4 py-3 text-xs leading-relaxed text-fg-muted">
      <ShieldAlert className="h-4 w-4 text-accent-warm shrink-0 mt-0.5" />
      <div>
        <span className="font-semibold text-accent-warm">Exploratory audit evidence, not a legal conclusion. </span>
        JACOBI documents observed public-web price differences under controlled probe conditions.
        It does <span className="text-fg">not</span> prove illegal discrimination. Alternative explanations include
        inventory, taxes, fees, currency conversion, caching, A/B tests, parser error, or anti-bot behaviour.
        {tone === "case" && " This document is intended for analyst review only."}
      </div>
    </div>
  );
}
