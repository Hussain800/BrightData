# Judge Q&A

## Q1. How do you know it's not random price noise?
JACOBI uses two control probes that repeat the baseline configuration. We compute control stability from the standard deviation of those controls and downgrade confidence if controls vary. Fast Mode is labelled "exploratory" — audit-grade evidence requires the 3-block randomised replicate mode that the architecture supports.

## Q2. Are you accusing companies of illegal discrimination?
No. JACOBI's product surface, UI, and case files only say "price differential", "pricing inconsistency", "exploratory audit signal", and "evidence preserved for analyst review". The claims policy is visible in-app and in every exported case file.

## Q3. Why Bright Data?
The hard part is reliable live-web access under controlled digital identities. Bright Data provides geo-routing, unblocking, browser rendering, structured scraping, and MCP orchestration. Without those, you can't probe the same page from 11 different identities and trust that what you got back is what the public web actually served. Every probe card shows the Bright Data tool that serviced the call.

## Q4. Is this just VPN price checking?
VPN checks vary one factor manually and produce screenshots with no provenance. JACOBI runs a controlled probe matrix, preserves raw HTML/markdown + hashes + tool trace, extracts prices with a layered extractor, computes control stability, and exports a case file. The evidence is reproducible.

## Q5. Who pays for this?
Pricing compliance teams, marketplaces, travel auditors, procurement teams, consumer-protection groups, regulators. Anyone who currently has to defend a pricing-anomaly claim with screenshots.

## Q6. What if all prices are the same?
That's a valid audit result. JACOBI's uniform negative-control scenario shows exactly this case — the run completes with a low audit score and a "uniform" label, and the case file documents the result.

## Q7. What if the site blocks you?
Also useful metadata. The bot-wall handler marks the observation `blocked`, preserves the response, lowers run confidence, and the partial-failure demo scenario shows the workflow. Live mode escalates from MCP → Web Unlocker → Browser API.

## Q8. Why not just be a generic AI market-intelligence agent?
Most teams will build that. JACOBI is a focused workflow product: controlled probes, preserved evidence, scoring, exportable case files for a specific high-stakes problem. That's harder to copy and easier for judges to remember.

## Q9. Statistical rigour?
Fast Mode is intentionally exploratory — one OVAT pass plus two controls. The scoring model separates effect size, persistence, specificity, and evidence completeness so users see *why* a score is what it is. Audit-grade evidence requires 3 randomised replicate blocks (architecture supports this; not run in the hackathon demo for time).

## Q10. Why not airline tickets / ride-share / Instacart as the demo?
Those targets are noisy and adversarial — inventory changes, fare buckets shift, session tokens expire. They make for an unreliable hackathon demo. JACOBI is built to handle them via the Browser API adapter, but the **demo spine** is the synthetic positive control because it's deterministic and impossible to break on stage.
