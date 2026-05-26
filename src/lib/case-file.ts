// Case file generator. Produces a printable HTML and a Markdown report.
// Always includes the conservative claims policy.

import type { CaseFile, RunResult } from "./types";
import { formatPrice, nowIso } from "./utils";
import { sha256, shortId } from "./utils-server";

const CLAIMS_POLICY = `This report documents observed public-web price differences under controlled probe conditions. It is exploratory technical evidence and does not constitute a legal conclusion, accusation, or proof of unlawful discrimination. Alternative explanations may include inventory changes, taxes, fees, currency conversion, caching, A/B testing, target-page changes, parser error, or anti-bot behaviour.`;

export function buildMarkdownCaseFile(run: RunResult): CaseFile {
  const lines: string[] = [];
  // Target's nominal currency — used as a fallback only.
  const targetCurrency = run.target.expected_currency;
  // Baseline currency for run-level aggregates. Prefer the most common currency
  // among successful observations (the actual basis on which scoreRun computed
  // the PDI etc.); fall back to the target's expected currency.
  const baselineCurrency = inferBaselineCurrency(run) ?? targetCurrency;
  const currencyExclusions = run.limitations.filter((l) => /currency mismatch/i.test(l));

  lines.push(`# JACOBI Case File · ${run.id}`);
  lines.push("");
  lines.push(`_Generated ${nowIso()}_`);
  lines.push("");
  lines.push(`> ${CLAIMS_POLICY}`);
  lines.push("");

  lines.push(`## 1. Executive Summary`);
  lines.push("");
  lines.push(`- **Target:** ${run.target.name}`);
  lines.push(`- **URL:** ${run.target.url}`);
  lines.push(`- **Mode:** ${run.mode}`);
  lines.push(`- **Claim tier:** ${run.claim_tier}`);
  lines.push(`- **Confidence:** ${run.confidence_label}`);
  lines.push(`- **Price Differential Index:** ${formatPrice(run.price_differential_index, baselineCurrency)} (${pct(run.price_differential_pct)})`);
  lines.push(`- **Audit Score:** ${run.audit_score ?? "—"} / 100`);
  lines.push(`- **Observations:** ${run.successful_observations}/${run.total_observations} successful`);
  lines.push("");

  lines.push(`### Currency`);
  lines.push("");
  lines.push(`- **Baseline currency:** ${baselineCurrency}${baselineCurrency !== targetCurrency ? ` (target nominal: ${targetCurrency})` : ""}`);
  if (currencyExclusions.length > 0) {
    for (const ex of currencyExclusions) lines.push(`- ${ex}`);
  } else {
    lines.push(`- No probes excluded for currency mismatch.`);
  }
  lines.push("");

  lines.push(`## 2. Methodology`);
  lines.push("");
  lines.push(`JACOBI ran an 11-probe one-variable-at-a-time (OVAT) matrix against the target. Each probe holds the target, query, and time window constant, and manipulates a single identity factor (geography, device, session/cookie state, or referrer). Two controls repeat the baseline configuration to estimate control stability.`);
  lines.push("");

  lines.push(`## 3. Target`);
  lines.push("");
  lines.push(`| Field | Value |`);
  lines.push(`|---|---|`);
  lines.push(`| Name | ${run.target.name} |`);
  lines.push(`| URL | ${run.target.url} |`);
  lines.push(`| Type | ${run.target.target_type} |`);
  lines.push(`| Currency | ${run.target.expected_currency} |`);
  lines.push(`| Expected range | ${formatPrice(run.target.expected_price_min, run.target.expected_currency)} – ${formatPrice(run.target.expected_price_max, run.target.expected_currency)} |`);
  lines.push("");

  lines.push(`## 4. Probe Profiles & Observations`);
  lines.push("");
  lines.push(`| Probe | Identity | Factor | Tool | Status | Price | Parser conf. | Time |`);
  lines.push(`|---|---|---|---|---|---|---|---|`);
  for (const o of run.observations) {
    lines.push(
      `| ${o.probe_profile_id} | ${o.probe_label} | ${o.factor_under_test}/${o.factor_state} | ${o.brightdata_tool} | ${o.status} | ${formatPrice(o.observed_price, o.currency)} | ${o.parser_confidence?.toFixed(2) ?? "—"} | ${o.response_time_ms ?? "—"}ms |`
    );
  }
  lines.push("");

  lines.push(`## 5. Findings`);
  lines.push("");
  if (run.findings.length === 0) {
    lines.push(`No factor-level findings — insufficient successful observations or uniform pricing observed.`);
  } else {
    lines.push(`| Factor | High | Reference | Δ abs | Δ % | Effect | Persistence | Specificity | Evidence | Audit | Label |`);
    lines.push(`|---|---|---|---|---|---|---|---|---|---|---|`);
    for (const f of run.findings) {
      const fCur = f.currency ?? targetCurrency;
      lines.push(
        `| ${f.factor} | ${formatPrice(f.high_state_price, fCur)} | ${formatPrice(f.low_state_price ?? f.baseline_price, fCur)} | ${formatPrice(f.delta_abs, fCur)} | ${pct(f.delta_pct)} | ${f.effect_score} | ${f.persistence_score} | ${f.specificity_score} | ${f.evidence_score} | ${f.audit_score} | ${f.confidence_label} |`
      );
    }
  }
  lines.push("");

  lines.push(`## 6. Bright Data Tool Trace`);
  lines.push("");
  lines.push(`| Tool | Probes | Avg time | Success rate |`);
  lines.push(`|---|---|---|---|`);
  for (const t of run.tool_trace_summary) {
    lines.push(`| ${t.tool_name} | ${t.count} | ${t.avg_response_time_ms} ms | ${Math.round(t.success_rate * 100)}% |`);
  }
  lines.push("");

  lines.push(`## 7. Alternative Explanations`);
  lines.push("");
  for (const e of run.alternative_explanations) lines.push(`- ${e}`);
  lines.push("");

  lines.push(`## 8. Limitations`);
  lines.push("");
  for (const l of run.limitations) lines.push(`- ${l}`);
  if (run.limitations.length === 0) lines.push(`- Fast Mode result. Audit-grade evidence requires repeated replicate blocks.`);
  lines.push("");

  lines.push(`## 9. Evidence Appendix (hashes)`);
  lines.push("");
  lines.push(`| Probe | Observation | Markdown SHA-256 | HTML SHA-256 |`);
  lines.push(`|---|---|---|---|`);
  for (const o of run.observations) {
    lines.push(
      `| ${o.probe_profile_id} | ${o.id} | ${truncHash(o.evidence.markdown_hash)} | ${truncHash(o.evidence.html_hash)} |`
    );
  }
  lines.push("");

  lines.push(`## 10. Claims Policy`);
  lines.push("");
  lines.push(CLAIMS_POLICY);

  const content = lines.join("\n");
  return {
    id: shortId("case"),
    run_id: run.id,
    format: "markdown",
    content,
    content_hash: sha256(content),
    created_at: nowIso(),
  };
}

export function buildHtmlCaseFile(run: RunResult): CaseFile {
  const md = buildMarkdownCaseFile(run).content;
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<title>JACOBI Case File · ${run.id}</title>
<style>
  body { background:#0a0e14; color:#e5e7eb; font: 14px/1.55 -apple-system, Inter, sans-serif; max-width: 920px; margin: 0 auto; padding: 32px; }
  h1,h2,h3 { color: #f1f5f9; }
  h1 { border-bottom: 1px solid #1f2937; padding-bottom: 10px; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; }
  th, td { border: 1px solid #1f2937; padding: 6px 10px; text-align: left; font-size: 12.5px; vertical-align: top; }
  th { background: #131a24; }
  blockquote { border-left: 3px solid #22d3ee; padding: 10px 14px; background: #0f141c; color: #cbd5e1; }
  code { background: #131a24; padding: 1px 6px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 12px; }
  .meta { color: #94a3b8; font-size: 12px; }
  @media print { body { background: #fff; color: #111; } th { background:#eee; } blockquote { background:#f3f4f6; } }
</style>
</head><body>
${markdownToHtml(md)}
</body></html>`;
  return {
    id: shortId("case"),
    run_id: run.id,
    format: "html",
    content: html,
    content_hash: sha256(html),
    created_at: nowIso(),
  };
}

function pct(v?: number): string {
  if (v === undefined || v === null || Number.isNaN(v)) return "—";
  return (v * 100).toFixed(1) + "%";
}

/**
 * Recover the baseline currency that scoreRun() used, without coupling the
 * case-file to RunScoreSummary. Prefers a finding's currency (set by scoreRun
 * to the resolved baseline), then the mode of successful observation
 * currencies. Returns undefined when nothing useful is available.
 */
function inferBaselineCurrency(run: RunResult): string | undefined {
  for (const f of run.findings) {
    if (f.currency) return f.currency;
  }
  const counts = new Map<string, number>();
  for (const o of run.observations) {
    if (o.status !== "success") continue;
    if (typeof o.observed_price !== "number") continue;
    if (!o.currency) continue;
    counts.set(o.currency, (counts.get(o.currency) ?? 0) + 1);
  }
  if (counts.size === 0) return undefined;
  const entries = Array.from(counts.entries());
  entries.sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    if (a[0] === run.target.expected_currency) return -1;
    if (b[0] === run.target.expected_currency) return 1;
    return a[0].localeCompare(b[0]);
  });
  return entries[0][0];
}

function truncHash(h?: string): string {
  if (!h) return "—";
  return h.length > 24 ? h.slice(0, 24) + "…" : h;
}

/** Tiny markdown → HTML conversion for the case file (tables, headings, lists). */
function markdownToHtml(md: string): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = md.split("\n");
  const out: string[] = [];
  let inTable = false;
  let inList = false;
  let inBlockquote = false;

  function flushList() {
    if (inList) { out.push("</ul>"); inList = false; }
  }
  function flushTable() {
    if (inTable) { out.push("</tbody></table>"); inTable = false; }
  }
  function flushQuote() {
    if (inBlockquote) { out.push("</blockquote>"); inBlockquote = false; }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*$/.test(line)) {
      flushList(); flushTable(); flushQuote();
      out.push("");
      continue;
    }

    // Table block
    if (/^\|/.test(line)) {
      if (!inTable) {
        flushList(); flushQuote();
        inTable = true;
        out.push("<table><thead><tr>" + parseRow(line, true) + "</tr></thead><tbody>");
        // Skip the separator row that follows.
        if (lines[i + 1] && /^\|[\s\-:|]+\|$/.test(lines[i + 1])) i++;
      } else {
        out.push("<tr>" + parseRow(line, false) + "</tr>");
      }
      continue;
    } else if (inTable) {
      flushTable();
    }

    if (/^####\s+/.test(line)) { flushList(); out.push("<h4>" + escape(line.replace(/^####\s+/, "")) + "</h4>"); continue; }
    if (/^###\s+/.test(line)) { flushList(); out.push("<h3>" + escape(line.replace(/^###\s+/, "")) + "</h3>"); continue; }
    if (/^##\s+/.test(line)) { flushList(); out.push("<h2>" + escape(line.replace(/^##\s+/, "")) + "</h2>"); continue; }
    if (/^#\s+/.test(line)) { flushList(); out.push("<h1>" + escape(line.replace(/^#\s+/, "")) + "</h1>"); continue; }

    if (/^>\s?/.test(line)) {
      if (!inBlockquote) { out.push("<blockquote>"); inBlockquote = true; }
      out.push(escape(line.replace(/^>\s?/, "")) + "<br/>");
      continue;
    } else {
      flushQuote();
    }

    if (/^- /.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push("<li>" + inline(escape(line.replace(/^- /, ""))) + "</li>");
      continue;
    } else {
      flushList();
    }

    out.push("<p>" + inline(escape(line)) + "</p>");
  }
  flushList(); flushTable(); flushQuote();
  return out.join("\n");

  function parseRow(line: string, header: boolean): string {
    const cells = line.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
    const tag = header ? "th" : "td";
    return cells.map((c) => `<${tag}>${inline(escape(c))}</${tag}>`).join("");
  }
  function inline(s: string): string {
    return s
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/_(.+?)_/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }
}
