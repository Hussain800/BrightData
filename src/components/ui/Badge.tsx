import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium tracking-wide border whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-bg-elev border-border text-fg-muted",
        accent: "bg-accent/10 border-accent/30 text-accent",
        ok: "bg-accent-ok/10 border-accent-ok/30 text-accent-ok",
        warn: "bg-accent-warm/10 border-accent-warm/30 text-accent-warm",
        danger: "bg-accent-danger/10 border-accent-danger/30 text-accent-danger",
        info: "bg-accent-info/10 border-accent-info/30 text-accent-info",
        violet: "bg-accent-violet/10 border-accent-violet/30 text-accent-violet",
      },
    },
    defaultVariants: { tone: "neutral" },
  }
);

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
