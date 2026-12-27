# Progress

Working checklist for the home-page photo/name updates. One task at a time;
each task is tested and committed before moving on.

| # | Task | Status | Notes |
|---|------|--------|-------|
| 0 | Checkpoint commit of all in-progress work | DONE | page.tsx verified clean (AboutSection + LinkedIn button once each); fixed a render-time counter lint error in AboutSection.tsx; build + lint pass; 26/27 tests pass — the one failure is the missing `public/story/event1-certificate.webp`, which task 1 generates |
| 1 | Re-run photo script for replaced originals (incl. more/) | DONE | 6 story + 10 more photos processed, 0 skipped, 0 duplicate names; certificate found (`event1-certificate.jpeg` → `event1-certificate.webp`); all outputs verified EXIF/GPS-free; dev server serves the new bytes; lint + 27/27 tests + build pass |
| 2 | "About Me" strip: two rows sliding opposite directions (~450px desktop / 300px phone), all 10 more/ photos + event photos (no certificate), light dark overlay, heading readable, static under reduced motion | DONE | 15 unique photos per row (10 more/ + 5 event photos, certificate excluded); EventsCarousel and MoreEventsGallery deleted; their CSS removed; build + lint + 27/27 tests pass |
| 3 | Auto-sliding carousel below "About Me" | REMOVED (replaced by task 2 per new instructions) | Carousel component, arrows and swipe removed completely |
| 4 | Every story uses Event 2's pop-in/slide animation; rows of two for 3-4 photos | NOT STARTED | |
| 5 | Certificate added to Event 1, shown whole | NOT STARTED | |
| 6 | Name effect: sparkle at rest, pointer-local breaks, ~1.5s per-block regrow, all back ~1s after leaving | NOT STARTED | |
| 7 | Single "SEE MORE ON LINKEDIN" button below stories, new tab | DONE (shipped in checkpoint) | Verified once in page.tsx, opens the LinkedIn URL in a new tab |
| A | Story pop-up: rise + scale in, photos one-after-another then title/text, replay on re-entry, framed card + yellow pixel-block accent + number (01, 02) + photo hover lift, phones + any photo count + no certificate cropping | DONE | Replaced the once-only observer (which never replayed and faded the whole card at once) with a replaying toggle + CSS stagger via --reveal-delay; build + lint + 27/27 tests pass |
| B | Self-learning snake (tabular Q-learning) behind the home name: dim, pointer-events-none, yellow apple, grows, pop on eat, localStorage stats/Q, pause when hidden/offscreen, static under reduced motion, learning-improves test | DONE | `src/lib/snakeGame.ts` (pure sim) + `src/components/HeroSnake.tsx` (canvas) wired behind the name; 6 new tests (33/33 pass): avg score 3.73 → 12.23 over 400 games, best 30; 12/12 Playwright checks (animates, never blocks name/button/scroll, dim 30%, persists Q + stats, static under reduced motion, no h-scroll at 390px) |
| C | Name blocks: each regrows exactly 1s after it broke, on its own timer, even while hovering; desktop name-click opens curious mode; phone taps only break blocks | DONE | Per-cell `rebuildAt = breakTime + 1000ms`; removed the old pointer-leave rebuild. Verified in browser: canvas returns to baseline while still hovering. Also fixed: font-letterform upgrade now retries when the loop goes idle instead of being skipped forever |
| D | Snake colours: lime green snake (#32cd32), red apple, visible yellow walls; stays dim in normal mode | DONE | Pixel-sampled in browser: lime/red/yellow all present; background stays at 30% opacity |
| E | Curious mode v1: fullscreen dialog with captions, live stats, average chart, play-yourself (arrow keys/swipe, never learns), X/Esc close | DONE (being reworked — see task 1) | Manual play uses `step(action, false)` so the Q-table/games/best are untouched (tested); close hands the board back to the AI |

## New master-prompt tasks (this round)

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Curious mode must stay inside the name/button area on the home page (no full screen, no layout jump); name fades, board sharp/bright, everything compact incl. phones | DONE | Panel is now `absolute inset-0` inside the hero section (verified: exactly 1104x676 = section bounds on desktop, same on phone); name/hint/button wrap in `.hero-content` which fades to opacity 0 via `html.curious-open` (no layout jump, scroll unchanged); compact captions/stats/chart/button fit on 390px phones; 17/17 Playwright checks |
| 2 | One snake per visitor, in-browser only; remove ALL saving of learning/scores/games; reload = brand new; show "Reload, and it forgets everything." | DONE | Removed every localStorage read/write from HeroSnake (Q-table, stats, history); a fresh `SnakeLearnSim` is created per page load; panel shows "Reload, and it forgets everything."; browser-verified: zero snake keys in localStorage after playing and after reload |
| 3 | Traffic: ~1h cache for LeetCode/GitHub, brief cache for public feed reads (fresh after owner post/edit/delete), never cache owner-only data; lazy-load photos + small sizes for the sliding strip; failing service must not break the page | DONE | New `src/lib/serverCache.ts` (in-memory TTL, failures never cached); /me wraps LeetCode+GitHub in a 1h cache; db.ts caches public feed/LinkedIn reads 15s and invalidates instantly on owner post/edit/delete (owner-only reads/mutations never cached); photo script now also writes ≤480px strip thumbnails (6 main + 10 more, committed) and the About Me strip uses them with a full-photo onError fallback; all photos lazy (verified in browser: thumbnails ~8x smaller, all 15 served 200); /me renders 200 with real services |
| 4 | Falling colourful block shapes + small purple-gradient star sparkles behind /feed, /me and About Me: side margins, subtle, never blocking, one lightweight canvas, fewer on phones, paused when hidden, off with reduced motion | NOT STARTED | |
| 5 | Security audit: owner checks on every write/upload/delete route, parameterised SQL, no script execution in posts/links, upload type+size limits, no secrets in browser code or git history, security headers, npm audit; fix small safe problems, ask before big changes | NOT STARTED | |

Rules reminder: never commit `.env.local`, keep `story-originals/` out of git,
never edit original photos, never invent events or data, respect reduced
motion, work on phones, don't push.