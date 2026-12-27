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
| 7 | Single "SEE MORE ON LINKEDIN" button below stories, new tab | NOT STARTED | |

Rules reminder: never commit `.env.local`, keep `story-originals/` out of git,
never edit original photos, never invent events or data, respect reduced
motion, work on phones, don't push.