# JACOBI — agent operating notes

## Repo

- Origin: `https://github.com/Hussain800/BrightData.git`
- Default branch: `main`

## Auto-commit rule (user instruction, 2026-05-26)

> After **every** code/doc change, commit and push to `origin/main`.

Process per change-set:

1. After landing a coherent change (one feature / one bugfix / one doc update), run:
   ```bash
   git add -A
   git status --short
   git commit -m "<short imperative subject>" -m "<one-paragraph body explaining the why>"
   git push origin main
   ```
2. Commit messages: imperative, present tense, one-line subject ≤ 72 chars, optional body.
3. Never commit `.env`, `.env.local`, or anything under `data/artifacts/` or `data/runs/` — these are gitignored. If `git status` ever surfaces them, abort the commit.
4. Never include real Bright Data / Gemini / Groq keys in any committed file. `.env.example` carries blank placeholders only.
5. The `agency-agents/` and `Jacobi-reference/` sibling clones are excluded from this repo — don't add them.

## Quick recovery if `git push` fails

- 401/403 → credential manager forgot the GitHub PAT. The user's `git config --global` already has name + email. Push prompts will surface in the terminal; tell the user to authenticate via the GitHub credential manager dialog.
- Non-fast-forward → `git pull --rebase origin main` then push again.
- Pre-receive hook rejection → read the message and fix at root; never `--force` to `main`.

## Stack reminders

- Single Next.js 14 app (App Router) — no separate backend.
- Tests: `npx vitest run` (52 tests at last check).
- Local: `npx next dev -p 3000`, prod: `npx next build && npx next start`.
- Smoke: `node scripts/smoke.mjs` (hits /api/runs against running server with the 3 demo scenarios).
- LLM provider abstraction in `src/lib/ai/`; never read `process.env.*_KEY` from a client component.

## What's off-limits

- Removing or weakening the claims-policy language in `src/lib/ai/jacobi-system-prompt.ts`, `src/components/ClaimBanner.tsx`, or `docs/CLAIMS_POLICY.md`.
- Hardcoding any API key in source.
- Bypassing `src/lib/sanitize.ts` when surfacing adapter errors to the UI or storage.
