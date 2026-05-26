import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#0a0e14",
          panel: "#0f141c",
          card: "#131a24",
          elev: "#1a2230",
        },
        border: {
          DEFAULT: "#1f2937",
          strong: "#334155",
        },
        fg: {
          DEFAULT: "#e5e7eb",
          muted: "#94a3b8",
          dim: "#64748b",
        },
        accent: {
          DEFAULT: "#22d3ee",
          warm: "#f59e0b",
          danger: "#ef4444",
          ok: "#10b981",
          info: "#60a5fa",
          violet: "#a78bfa",
        },
      },
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "Inter", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(255,255,255,0.03) inset, 0 4px 16px rgba(0,0,0,0.35)",
      },
    },
  },
  plugins: [],
};
export default config;
