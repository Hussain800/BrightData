# JACOBI Claims Policy

JACOBI documents observed public-web price differences under controlled probe conditions. It is **exploratory technical evidence** and does not constitute a legal conclusion, accusation, or proof of unlawful discrimination.

## Approved language

- "Price differential observed."
- "Pricing inconsistency under controlled probe conditions."
- "Exploratory audit signal."
- "Repeated under probe conditions."
- "Controls stable / controls unstable."
- "Evidence preserved for analyst review."
- "Alternative explanations remain possible."

## Forbidden language

- "Illegal discrimination detected."
- "This company discriminates."
- "Proof of algorithmic bias."
- "Statistically proven" (without replicated audit-grade evidence).
- "Reverse-engineered the algorithm."

## Claim tiers

| Tier | Label | Requirements |
|---|---|---|
| 0 | Synthetic | Controlled positive-control target. Pipeline validation only. |
| 1 | Exploratory | One Fast Mode OVAT run with controls. |
| 2 | Repeated | ≥3 randomised replicate blocks. |
| 3 | Audit-grade | Repeated with larger sample, negative controls, manual review. |
| 4 | Legal conclusion | Out of scope — JACOBI does not produce these. |

## Alternative explanations always disclosed

Every finding card and every case file lists the alternative explanations that could account for a price differential, including but not limited to:

- Inventory changes during the run.
- Taxes, fees, or shipping computed differently.
- Currency conversion or locale formatting differences.
- Cache layer or CDN edge serving different content.
- A/B test assignment differing across identities.
- Parser selecting the wrong candidate price.
- Target page content changing between captures.
- Website detecting automation and altering response.
- Geo-specific legal or shipping constraints.
- Membership, loyalty, or login state differences.

## Public-web-only rule

JACOBI only fetches public web content. It does not submit payments, scrape behind logins with third-party credentials, collect personal data, or circumvent access controls.
