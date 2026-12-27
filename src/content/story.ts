import type { StoryEntry } from "../lib/story.ts";

/**
 * Story entries for the "About Me" section on the home page, shown top to
 * bottom. The section is hidden while this list is empty.
 *
 * How to add photos:
 * 1. Put the untouched originals in `story-originals/` (ignored by git).
 * 2. Run `npm run story:photos`; it resizes each image into `public/story/`
 *    (applying EXIF orientation) and strips all EXIF/GPS metadata, printing
 *    each output path.
 * 3. Add one object below using those `/story/...webp` paths in `photos`.
 *    Each entry takes any number of photos (1 or more): one shows large,
 *    while two or more sit in neat rows of two, never cropped.
 *
 * Extra event photos for the sliding strip behind the "About Me" heading go
 * in `story-originals/more/`; `npm run story:photos` processes them into
 * `public/story/more/` and updates `src/content/moreEvents.ts` automatically.
 * The strip mixes those with the story photos, except the certificate, which
 * appears only inside its story.
 *
 * Example:
 *   {
 *     photos: ["/story/example-1.webp", "/story/example-2.webp"],
 *     title: "Short title",
 *     description: "A sentence or two about this moment.",
 *   },
 */
export const STORY_ENTRIES: StoryEntry[] = [
  {
    photos: [
      "/story/event1-1.webp",
      "/story/event1-2.webp",
      "/story/event1-trophy.webp",
      "/story/event1-certificate.webp",
    ],
    title: "Meeting with Governor and First Place in Apartim",
    description:
      "AstroMesh is a real-time digital twin of Earth orbit, like air-traffic control for satellites. It screens about 31,000 tracked objects for collisions and plans avoidance manoeuvres. I built it with Harpreet Singh and Amitesh Singh. We were selected to represent Chandigarh College of Engineering and Technology, presented the project to the Governor, and won first place at the Apartim college competition.",
  },
  {
    photos: ["/story/event2-1.webp", "/story/event2-2.webp"],
    title: "Walk→3D at Hacktoberfest 2026",
    description:
      "I was selected as an MLH hacker for Hacktoberfest 2026 and built Walk→3D, which turns a short phone walkthrough into a coloured 3D point cloud and camera path on your own computer. It is a first version, and I'm still testing how accurate it is.",
  },
];
