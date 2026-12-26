# Redesign Audit — Commit `fde3278`

Date: 2026-12-26

## What Antigravity finished in the redesign

- Wide dashboard layout: `max-w-6xl` on main, navbar, and footer.
- Left profile sidebar with photo/placeholder, name, education, intro, and all 5 social links (GitHub, LeetCode, LinkedIn, Instagram, Discord).
- Right-hand card stack in order:
  1. **LeetCode** — score ring, Easy/Medium/Hard stats, activity grid with month labels, recent accepted problems table.
  2. **GitHub** — score ring, contributions/current streak/longest streak stats, activity grid, public repositories.
  3. **LinkedIn** — profile summary, "View profile" button, owner embed form, embedded posts.
  4. **Feed** — owner composer, edit/delete controls, load more.
- Navbar section links reordered to match the card order (LeetCode, GitHub, LinkedIn, Feed).
- `ActivityGrid` gained month labels and tightened spacing.

## Build and verification status

| Check | Command | Result |
| --- | --- | --- |
| Production build | `npm run build` | Passes |
| Lint | `npm run lint` | Passes |
| Tests | `node --test tests/security.test.ts` | 4/4 pass |
| Homepage smoke test | `next start` + HTTP request | 200 OK, live LeetCode data rendered |

## Errors fixed in `src/app/page.tsx`

1. **LeetCode "Max streak" mislabel** — the card displayed `leetcode.data.currentStreak` under the label "Max streak". LeetCode's calendar data has no max-streak field, so the label was corrected to "Current streak" (matching the pre-redesign UI).
2. **GitHub error details hidden** — the failure branch ignored `github.error` and always displayed a hardcoded "add `GITHUB_TOKEN`" message, even for invalid-token, rate-limit, or network failures. It now displays the actual `github.error` in the accent error style.
3. **GitHub activity ring denominator hardcoded** — the ring used a fixed `max={365}` and `/ 365 days` sublabel despite the data exposing `totalDays`. It now uses `github.data.totalDays` with a fallback of 365.

## Configuration notes

`.env.local` currently has no values for `GITHUB_TOKEN`, `DATABASE_URL`, or the auth keys (`AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `OWNER_EMAIL`). As a result:

- The GitHub card shows the token setup message.
- LinkedIn and Feed sections show the `DATABASE_URL` setup message.
- Footer shows "Owner login pending setup" and owner controls are hidden.

These are environment configuration gaps, not code errors.

## Scope

No new features were added; only the three regression fixes above were made before any further work.
