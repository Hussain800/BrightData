# JACOBI · 3-minute demo script

## 0:00–0:20 · Setup
> "Pricing on the public web is no longer static. The same offer can change with geography, device, session state, or referrer. Regulators and compliance teams care, but auditing it manually is fragile — screenshots have no provenance and prices move while you collect them."

## 0:20–0:35 · Pitch
> "JACOBI is a Bright Data-powered multi-identity pricing audit workbench. It probes a public target through controlled digital identities, preserves the returned evidence, and produces a conservative audit score in a reproducible case file. It does not claim illegal discrimination — it creates the evidence layer for analysts."

## 0:35–1:10 · Synthetic positive control
1. Open the app — show the Run Composer.
2. Click **Synthetic Positive Control**.
3. Live: the 11 probes render in the Probe Matrix with Bright Data badges.
4. Point at:
   - **Audit Score** (≈ 92/100)
   - **Price Differential Index** (~$38 / ~38% of baseline)
   - **Factor sensitivity bars** — geo, device, cookie, referrer
> "Every probe holds the target constant and varies one identity factor. The controls repeat the baseline so we can quantify control stability."

## 1:10–1:40 · Evidence
1. Click any probe row — open Evidence Viewer.
2. Show: screenshot placeholder, markdown extract, raw JSON, extraction candidates, SHA-256 hashes, Bright Data tool trace.
> "Every observation is reproducible. The hashes let an analyst verify the artefact didn't change after capture."

## 1:40–2:10 · Case file
1. Back to the run page → scroll to **Case File Export**.
2. Generate HTML, show the embedded preview.
3. Highlight: claims policy, limitations, alternative explanations.
> "This is what a regulator, consumer-protection group, or pricing-compliance team can review."

## 2:10–2:35 · Bright Data trace
1. Scroll to **Bright Data trace** card.
2. Open `/api/health` in a new tab — show `brightdata_configured`.
> "Bright Data is the core infrastructure. Without geo-routed, unblocked, browser-rendered captures, this workflow becomes manual screenshots and guesswork."

## 2:35–3:00 · Close
> "JACOBI is the smallest complete pricing-audit workbench: composed probes, preserved evidence, conservative scoring, and an exportable case file. Pricing compliance, marketplaces, travel auditors, consumer-protection groups — they all need this evidence layer, not just screenshots."

---

## Fallback plan if live mode fails
- The synthetic and cached scenarios run with no credentials and no network. They are the demo spine.
- Show the partial-failure scenario to demonstrate the bot-wall handler.
- All API endpoints render gracefully when keys are missing — no blank screens.
