# JACOBI

> **Multi-identity public-web pricing audit workbench powered by Bright Data.**
> Detect, preserve, score, and explain potentially inconsistent public-web pricing under controlled probe conditions.

**Hackathon:** Bright Data Web Data UNLOCKED · **Track:** 2 — Finance & Market Intelligence
**Status:** MVP — runs end-to-end with no credentials (synthetic + cached demo), and lights up live Bright Data captures when keys are present.

---

## The problem

Pricing on the public web is no longer static. The same offer can appear differently depending on geography, device, session state, locale, currency, referrer, or A/B-test bucket. Regulators (FTC, NY AG), pricing-compliance teams, marketplaces, travel auditors, and consumer-protection researchers all need **reproducible** evidence of this. Manual VPN checks and one-off screenshots fail because:

- Prices change while you collect them.
- Pages are JavaScript-rendered and bot-protected.
- Screenshots have no provenance, no hash, no extracted price, no probe metadata.
- One-off testing is not statistically meaningful.

## The solution

JACOBI runs a controlled **11-probe one-variable-at-a-time** (OVAT) matrix against a public target. Each probe holds the target constant and varies a single identity factor — geography, device, session/cookie state, or referrer. Bright Data delivers the actual captures. JACOBI then:

1. **Composes** the probe profiles.
2. **Captures** through the right Bright Data tool (MCP / Web Unlocker / Browser API / SERP).
3. **Preserves** raw markdown/HTML, screenshots, hashes, timestamps, probe metadata, and tool trace.
4. **Extracts** prices using a layered extractor (JSON-LD → meta → labelled regex → fallback).
5. **Scores** the run conservatively: effect, persistence, specificity, evidence completeness → audit score.
6. **Exports** an analyst-ready HTML or Markdown case file with hashes, limitations, and alternative explanations.

> JACOBI does **not** claim illegal discrimination. It creates the **evidence layer** that a regulator, consumer-protection researcher, or compliance team can review further.

## Bright Data products used

| Tool | Status | Use in JACOBI | Env vars |
|---|---|---|---|
| **Browser API** (Scraping Browser) | **Live (primary)** | JS-rendered pages, real screenshots, DOM capture — the main live probing path | `BRIGHTDATA_BROWSER_WS` |
| **SERP API** | **Live** | Target discovery on the home page (JSON SERP) | `BRIGHTDATA_API_KEY`, `BRIGHTDATA_SERP_ZONE` |
| **MCP** | Optional | Agent-friendly search/scrape; falls back to mock on any error so demo never breaks | `BRIGHTDATA_MCP_TOKEN`, `BRIGHTDATA_MCP_ENDPOINT` |
| **Web Unlocker** | **Mock-only (future)** | Adapter exists in the codebase but is forced to mock until a Bright Data payment method is configured | `BRIGHTDATA_UNLOCKER_ZONE` (ignored for now) |

Every probe row, every evidence panel, and the run summary all display which Bright Data tool serviced the call. The top-bar pills show per-tool live/mock state at a glance.

## Architecture

```
Next.js 14 app (App Router) ─┬─ /src/app/api/*        REST API
                             ├─ /src/components/*     UI
                             └─ /src/lib/             core
                                ├─ adapters/          Bright Data + synthetic + mock
                                ├─ probe-profiles.ts  OVAT 11-probe matrix
                                ├─ scheduler.ts       orchestration
                                ├─ price-extractor.ts layered extraction
                                ├─ scoring.ts         PDI, factor deltas, audit score
                                ├─ case-file.ts       HTML + Markdown export
                                ├─ synthetic-target.ts deterministic positive control
                                ├─ demo-fixtures.ts   scenario library
                                └─ store.ts           in-mem + JSON
```

Single Next.js process. No separate backend. Storage is in-process + JSON files under `data/runs/`. Deployable on Vercel.

## Local setup

```bash
# 1. Install
npm install

# 2. Run dev server
npm run dev

# 3. Open http://localhost:3000
```

`npm run build` and `npm start` work as expected for production.

## Demo modes

JACOBI ships with three cached/synthetic demo scenarios that run **without any Bright Data credentials**:

| Scenario | Purpose | Audit score |
|---|---|---|
| **Synthetic Positive Control** | Validates the pipeline end-to-end on a known-varying target | ~92/100 |
| **Uniform Negative Control** | Identical price for every identity — proves JACOBI reports uniform pricing as a valid result | <20/100 |
| **Partial-Failure / Bot Wall** | One probe is blocked; JACOBI preserves the response, lowers confidence, continues | ~64/100 |

Open the app, click any scenario, and the full Run → Probe Matrix → Findings → Evidence → Case File flow executes locally.

## Live Bright Data mode

Copy `.env.example` → `.env.local` and fill in whichever credentials you have. Each integration is independent — JACOBI never blocks a feature on a missing one.

```bash
JACOBI_MODE=demo                  # default; "live" switches the UI default to fast_live

# Browser API (primary live path; full WSS URL including auth)
BRIGHTDATA_BROWSER_WS=wss://brd-customer-XXX-zone-YYY:PASSWORD@brd.superproxy.io:9222

# SERP API
BRIGHTDATA_API_KEY=...
BRIGHTDATA_SERP_ZONE=...

# MCP (optional)
BRIGHTDATA_MCP_TOKEN=...
BRIGHTDATA_MCP_ENDPOINT=https://...

# Web Unlocker (mock-only until BD payment method is set up; this var is ignored)
BRIGHTDATA_UNLOCKER_ZONE=
```

Select **Fast live** in the Run Composer. JACOBI's adapter selector picks **Browser API → MCP → Mock** in that order; the chosen tool is shown on each probe row. SERP API powers the target-discovery widget on the home page.

`playwright-core` is installed by default (`npm install` pulls it in). The Browser API adapter uses it via `chromium.connectOverCDP(BRIGHTDATA_BROWSER_WS)`.

### Secret handling

- `.env.local` is gitignored.
- The Browser WS URL is never logged, never returned in API responses, and never stored on disk.
- Error messages are passed through a redaction layer (`src/lib/sanitize.ts`) before being attached to observations.
- `/api/health` returns booleans only — never the secret values themselves.

## Claims policy

JACOBI's product surface uses **only** language like "price differential", "pricing inconsistency", "exploratory audit", and "evidence-backed case file". It explicitly does **not** say:

- "Illegal discrimination detected."
- "This company discriminates."
- "Proof of algorithmic bias."
- "Statistically proven" (without replicated audit-grade evidence).
- "Reverse-engineered the algorithm."

Full policy: open the app and click **Claims policy** in the top bar, or read [`docs/CLAIMS_POLICY.md`](docs/CLAIMS_POLICY.md).

## Ethics / public-web boundary

JACOBI only fetches public web content. It does **not** submit payments, scrape behind logins with third-party credentials, collect personal data, or circumvent access controls. All synthetic identities are team-owned.

## Known limitations

- Fast Mode is a single OVAT pass — exploratory, not audit-grade. The architecture supports Audit-Grade Mode (3 randomised replicate blocks) but the demo runs Fast Mode for time.
- Screenshots are SVG placeholders unless `BRIGHTDATA_BROWSER_AUTH` and `playwright-core` are configured.
- Storage is in-process + JSON files. For multi-process / serverless deploys, swap `src/lib/store.ts` for a real KV/DB.
- The MCP and Unlocker adapters share the `api.brightdata.com/request` endpoint. When the official MCP TypeScript client is available, swap the call path inside `BrightDataMcpAdapter.capture()` only — the response normalises to the same `CaptureResponse` shape.

## Submission notes

- **Project title:** JACOBI: Multi-Identity Pricing Audit
- **Track:** 2 — Finance & Market Intelligence
- **One-line pitch:** JACOBI uses Bright Data to audit public-web pricing across controlled digital identities, preserving evidence and producing an exploratory audit score in a reproducible case file.
- **Tags:** Bright Data, Finance, Market Intelligence, Pricing, Web Data, Audit, Compliance, SERP API, Web Unlocker, Browser API, MCP, Data Extraction, AI Agents.

Demo script: [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md). Judge Q&A: [`docs/JUDGE_QA.md`](docs/JUDGE_QA.md).

## Deploying to Vercel

```bash
npm install -g vercel  # if you don't have it
vercel                 # follow prompts, accepts defaults

# Set environment variables in the Vercel dashboard or:
vercel env add BRIGHTDATA_BROWSER_WS
vercel env add BRIGHTDATA_API_KEY
vercel env add BRIGHTDATA_SERP_ZONE
vercel env add BRIGHTDATA_MCP_TOKEN     # optional
vercel env add BRIGHTDATA_MCP_ENDPOINT  # optional
vercel env add NEXT_PUBLIC_SITE_URL     # e.g. https://jacobi.your-domain.com
```

`vercel.json` sets:

- `maxDuration: 60` for `/api/runs` and `/api/runs/stream` (Hobby cap; Pro can extend).
- Security headers: `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`.
- `Cache-Control: no-store` for all `/api/*` routes.

Browser API live captures work on Vercel (outbound WSS is allowed). Per-observation evidence files (PRD §18.5) won't persist on serverless — they're written to `/tmp` on a hot lambda. For long-term storage point `ARTIFACT_DIR` at a real volume (S3/R2/durable disk) by extending `src/lib/store.ts`.

## Operations

| Command | Use |
|---|---|
| `npm run dev` | Local dev with hot reload |
| `npm run build && npm start` | Production build, run locally |
| `npm test` | Run vitest suite (38 unit tests) |
| `npm run smoke` | Hit live dev/prod server with all 3 demo scenarios |
| `curl /api/health` | Returns booleans only — never secret values |

Boot env validation runs on every cold start (see `src/lib/env.ts`); warnings are printed once to stdout. The structured logger (`src/lib/log.ts`) emits JSON lines and runs every error through the sanitizer.

## Screenshots

> Add screenshots here after running the app locally.
> - Run Composer landing page (3 demo cards + custom target form)
> - Probe Matrix (11 rows with Bright Data badges)
> - Findings Dashboard (Audit Score, PDI, factor sensitivity bars)
> - Evidence Viewer (screenshot, markdown, hashes, tool trace)
> - Case File HTML preview

## License

MIT — see [`LICENSE`](LICENSE).
