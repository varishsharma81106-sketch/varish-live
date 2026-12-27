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

Rules reminder: never commit `.env.local`, keep `story-originals/` out of git,
never edit original photos, never invent events or data, respect reduced
motion, work on phones, don't push.