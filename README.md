# Varish Sharma — Personal Site

A personal website for Varish Sharma: a dark, pixel-styled site with a big
blocky name you can break apart with your cursor, a snake that learns to play
by itself in the background, photo posts, live LeetCode and GitHub stats, and
a "radar" that shows the last area Varish checked in from.

**Live site:** https://varish-sharma-01.vercel.app/

This project was built with AI coding agents (see the note at the bottom).

---

## Pages

### Home (`/`)

- **Pixel name effect** — the name VARISH SHARMA is drawn as solid white
  pixel blocks. Moving the pointer over it breaks blocks apart; each block
  regrows on its own timer exactly 1 second after it broke. A small
  "curious? click here" hint and a "FIND ME OUT" button sit on one row below.
- **Learning snake** — a dim snake game plays itself behind the name, drawn on
  a canvas. It uses Q-learning (see below) and gets better the longer the page
  stays open. It never blocks clicks or scrolling, pauses when the tab is
  hidden, and goes static under reduced-motion settings. Clicking the "curious"
  hint opens a compact panel with live stats and a "play yourself" mode
  (arrow keys or swipe) that does not affect what the snake learns.
- **About Me** — two rows of photos sliding in opposite directions (with small
  pre-sized thumbnails, full photos as fallback), then a dark panel with a
  tagline that types itself in once, four numbered bio layers that slide in on
  scroll, a highlighted quote, a thin animated line, and interest tags coloured
  like the falling puzzle pieces.
- **MY EVENTS** — story cards (AstroMesh: first place / Governor meeting,
  Hacktoberfest, etc.) that pop in with staggered photo reveals, replay on
  re-entry, and highlight key moments in yellow. A certificate photo is shown
  whole (never cropped). One "SEE MORE ON LINKEDIN" button opens LinkedIn in a
  new tab.
- **Falling blocks** — colourful tetromino puzzle pieces drift down the whole
  page behind all content, slowly rotating, with occasional small purple-star
  sparkles. One canvas per page, never blocks clicks, pauses when hidden,
  blank under reduced motion, hidden while the curious panel is open.

### Feed (`/feed`)

- **Photo posts** — the owner (only) can post text with photos. Photos upload
  to Vercel Blob after server-side validation (type and size limits, metadata
  re-encoded). Visitors see the posts with a lightbox gallery.
- **LinkedIn section** — embedded LinkedIn posts (the parser only accepts
  real `linkedin.com/embed` URLs).
- **VARISH TRACKER** — a radar section below the posts. The owner can "Check
  in": the browser asks for location permission, the owner confirms and types
  an area name, and the site stores the location **rounded to 2 decimal places
  (~1 km)** — never the exact coordinates. Visitors see a grayscale map
  (MapLibre GL + OpenFreeMap tiles, no API key) with a lime dot pulsing inside
  a ~1 km circle, a radar sweep, and "Varish was last seen in *<area>* … x
  hours ago". After 6 hours the stored location is deleted and the section
  says "Off the radar". If the map fails to load, a plain text fallback shows
  the same information. The map lazy-loads when scrolled into view; on phones
  one finger scrolls the page and two fingers pan the map.

### Me (`/me`)

- **LeetCode** — solved-count ring, Easy/Medium/Hard boxes with count-up
  numbers, streak, and a submission calendar. If the LeetCode service fails,
  an error is shown — never fake numbers.
- **GitHub** — contribution graph plus four stat boxes (contributions in the
  last year, current streak, longest streak, active days). Same rule: real
  data or an error, never invented numbers.
- These external calls are cached in memory for ~1 hour to reduce traffic.

There are also two small redirect routes kept for old links: `/progress` and
`/writing` redirect to the current pages.

---

## Tech used

| Tool | What it is | Why it's here |
|------|-----------|---------------|
| Next.js 16 (App Router, Turbopack) | React full-stack framework | One codebase for pages, API routes and server rendering; deploy target is Vercel |
| React 19 | UI library | Component model for all the interactive pieces |
| TypeScript | Typed JavaScript | Catches shape errors early (e.g. stats parsing, tracker payloads) |
| Tailwind CSS 4 | Utility CSS | Fast styling for the dark/yellow design |
| NextAuth v5 (Auth.js) | Sign-in library | Google sign-in; only one configured email is treated as the owner |
| TiDB (MySQL-compatible, via `mysql2`) | Serverless database | Stores feed posts and radar check-ins; parameterised SQL everywhere |
| Vercel Blob | File storage | Hosts uploaded feed photos |
| sharp | Image library | Validates and re-encodes uploads; also used by the offline photo script to strip EXIF/GPS and make thumbnails |
| MapLibre GL JS v6 | Open-source map renderer | Renders the tracker map in the browser (WebGL), fully client-side |
| OpenFreeMap | Free map tiles | Free vector tiles and style, no API key needed |
| react-icons | Icon set | Small UI icons |
| ESLint + eslint-config-next | Linter | Keeps the codebase consistent; `public/**` ignored (vendor map worker file) |
| node:test | Built-in test runner | 41 unit tests for pure logic (validation, Q-learning, tracker, photos, pages) — no extra test framework |
| Playwright | Browser testing (dev-time only) | Automated browser checks used during development (layout, animations, reduced motion, phone viewports) |

---

## What we did NOT use, and why

- **Google Maps / paid map APIs** — the tracker uses MapLibre GL + OpenFreeMap,
  which are free and need no API key or billing account.
- **A reverse-geocoding lookup service (e.g. Nominatim)** — not used. The
  tracker only stores the area name the owner types. The project rule is to
  ask before adding any external lookup service, and none was approved.
- **A GPU or model server for the snake** — the snake is plain tabular
  Q-learning running in the browser on a CPU. A neural network would be overkill
  for a grid this small and would add server cost.
- **Background location tracking** — deliberately not built. The browser only
  reads location when the owner taps "Check in", and nothing is stored until
  they confirm. There is no phone number or exact-coordinate storage anywhere.
- **A Content-Security-Policy header** — not added yet. Basic security headers
  are set (nosniff, SAMEORIGIN frame policy, referrer policy, permissions
  policy); a CSP would need its own careful pass (map tiles, blobs and inline
  styles), so it was left out on purpose rather than added hastily.
- **A CSS/JS animation library** — the falling blocks, name effect and radar
  animations are hand-written canvas/CSS to keep dependencies small.

---

## How the snake learns (Q-learning, in simple words)

The snake is a tiny reinforcement-learning agent:

- **State** — a simplified view of the board around the snake's head (direction
  it's moving, whether food and walls are ahead/left/right, etc.).
- **Actions** — go straight, turn left, turn right.
- **Rewards** — eating the apple is good; hitting a wall or itself is bad
  (a big penalty); each step is neutral.
- **The Q-table** — a simple lookup table: "in this state, how good is this
  action?". After every move the snake updates the number for the action it
  took, using the classic Q-learning formula: keep what it learned, blended
  with the best thing it saw next. It learns rate `alpha = 0.2`, discount
  `gamma = 0.9`, and it starts by trying random moves a lot (exploration
  `epsilon`), which slowly fades as it plays more games.
- **Results** — in automated tests the average score went from ~3.7 (first
  games, mostly random) to ~12.2 over 400 games, with a best game of 30.
- **It resets on reload.** Nothing is saved — no localStorage, no server. Every
  page load starts a brand-new snake that knows nothing. The curious panel says
  so: "Reload, and it forgets everything." This keeps one snake per visitor and
  zero stored data.
- **Play-yourself mode** never touches the learning: manual moves use a
  separate step that leaves the table, game count and best score untouched.

---

## Security and privacy

- **Owner-only writes** — every write, upload and delete route checks the
  session server-side (`requireOwnerOnServer`) before touching data. Only the
  email configured in `OWNER_EMAIL` counts as owner. Unauthenticated writes get
  401/403 — this is verified by tests, not just assumed.
- **Public reads only** — public GET endpoints return only safe data (rounded
  tracker coordinates + typed area name; post text; cached stats).
- **SQL injection** — all queries are parameterised (`?` placeholders),
  including bulk inserts.
- **No script execution** — no `dangerouslySetInnerHTML`, `innerHTML` or
  `eval` anywhere. React escapes post text; the LinkedIn parser allows only
  `linkedin.com/embed` URLs.
- **Uploads** — owner-only, size-limited (15 MB), only JPG/PNG/WebP accepted
  (validated with sharp), stored under UUID pathnames, and re-encoded so
  metadata is dropped.
- **Photo EXIF/GPS removal** — the offline photo script
  (`npm run story:photos`) strips all EXIF/GPS/orientation metadata from every
  processed photo; all 44 generated webp files were verified metadata-free.
  Original photos in `story-originals/` are never edited and never committed.
- **Tracker privacy** — location is rounded to 2 decimals (~1 km) *before it
  leaves the browser*, the server re-rounds it anyway, and only the latest
  check-in is stored. It hard-deletes after 6 hours. No background tracking,
  no exact coordinates, no phone number, and the privacy line ("Check-ins
  expire after 6 hours. No background tracking.") is always visible.
- **Secrets** — `.env.local` is gitignored and never committed; no `process.env`
  secrets reach client code; `npm audit` reports 0 vulnerabilities.
- **Known limits (honest list):**
  - No CSP header yet (see above).
  - The DB has no row-level security; safety comes from parameterised queries
    and server-side owner checks in the app code.
  - The in-memory server cache is per-instance; on Vercel that's fine but it
    means caches don't share across regions.
  - The LeetCode/GitHub stats depend on third-party services; failures show
    errors instead of numbers, but the page is less useful when they're down.

---

## Folder structure

```
├── public/
│   ├── story/               # processed, EXIF-free story/about photos (committed)
│   └── maplibre/            # maplibre worker copies (generated, gitignored)
├── scripts/
│   ├── process-story-photos.mjs   # strips EXIF/GPS, makes webp + thumbnails
│   └── copy-maplibre-worker.mjs   # copies maplibre worker to public/ (postinstall/predev/prebuild)
├── src/
│   ├── app/
│   │   ├── page.tsx         # Home
│   │   ├── feed/            # Feed page
│   │   ├── me/              # Stats page
│   │   ├── auth/error/      # sign-in error page
│   │   ├── progress/, writing/   # legacy redirects
│   │   └── api/
│   │       ├── auth/[...nextauth]/   # Auth.js handler
│   │       ├── feed/                 # posts CRUD + photo upload
│   │       ├── linkedin/             # LinkedIn embeds
│   │       └── tracker/              # radar GET/POST/DELETE
│   ├── components/          # VoxelName, HeroSnake, FallingBlocks, AboutPanel,
│   │                        # AboutSection, FeedSection, LeetCode/GitHub cards,
│   │                        # VarishTracker, TrackerMap, etc.
│   ├── content/             # verbatim copy: aboutMe.ts, story.ts, etc.
│   ├── lib/                 # snakeGame (Q-learning), tracker, db, auth/owner,
│   │                        # leetcode, github, serverCache, blobStorage, ...
│   ├── types/               # next-auth type additions
│   └── auth.ts              # NextAuth config (Google provider)
├── tests/                   # node:test suites (snake Q-learning, tracker,
│                            # security, photos, pages)
├── story-originals/         # raw photos — gitignored, never committed
├── .env.example             # variable names only, no values
└── PROGRESS.md              # build log: every task, decision and test result
```

---

## Running it

### 1. Install

```bash
npm install
```

(The postinstall step copies the MapLibre worker into `public/maplibre/`.)

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values. Names only — no
real values belong in this README or in git:

| Variable | What it is |
|----------|-----------|
| `AUTH_SECRET` | random secret for signing sessions |
| `AUTH_GOOGLE_ID` | Google OAuth client ID |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret |
| `OWNER_EMAIL` | the one email treated as site owner |
| `DATABASE_URL` | TiDB (MySQL) connection string |
| `GITHUB_TOKEN` | read-only GitHub token for contribution stats |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token for photo uploads |

### 3. Develop

```bash
npm run dev        # http://localhost:3000
```

Owner-only features (posting, tracker check-in) require signing in with the
owner Google account.

### 4. Test and lint

```bash
npm test           # 41 unit tests (node:test)
npm run lint       # ESLint
```

### 5. Build and run production

```bash
npm run build
npm run start
```

### 6. Deploy on Vercel

Push to the connected GitHub repo (or use the Vercel CLI). Add every variable
from the table above in the Vercel project settings. The database (TiDB) and
Blob store are external — the app connects to them with `DATABASE_URL` and
`BLOB_READ_WRITE_TOKEN`. Tables are created automatically on first use
(`CREATE TABLE IF NOT EXISTS`, guarded by a schema version).

---

## Known limitations & future ideas

**Limitations**

- The snake's learning resets on every reload (by design, but it does mean a
  long-open tab is the only way to see real improvement).
- Tracker area names are typed by hand — no automatic place lookup.
- LeetCode and GitHub stats are only as fresh as the ~1 hour cache.
- No CSP header yet; DB security relies on application-level checks.
- Tests cover pure logic and (during development) browser behaviour via
  Playwright scripts that are not part of CI in this repo.

**Ideas for later**

- Ask-and-add a reverse-geocoding service for automatic area names.
- A careful CSP pass (map tiles, blob images, styles).
- Persisting snake learning per visitor with consent, instead of resetting.
- More tests in CI (GitHub Actions) for the Playwright checks.

---

## Built with AI assistance

Honest note: this site was built with AI coding agents. Varish Sharma gave the
direction — the design, the feature list, the privacy rules — and did the
testing: checking pages on phones and desktop, reporting bugs, and approving
each change. The AI agents wrote the code, the tests and the docs from those
instructions.