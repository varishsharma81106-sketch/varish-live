"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AboutPanel } from "@/components/AboutPanel";
import { PhotoLightbox, type LightboxPhoto } from "@/components/PhotoLightbox";
import type { StoryEntry } from "@/lib/story";

/**
 * Phrases spotlighted inside story descriptions (flat yellow, no glow).
 * The wording is never changed — matches are only wrapped in a span.
 */
const STORY_HIGHLIGHT_PHRASES = [
  "presented the project to the Governor",
  "MLH hacker for Hacktoberfest 2026",
];

function renderStoryDescription(description: string): ReactNode[] {
  let nodes: ReactNode[] = [description];
  STORY_HIGHLIGHT_PHRASES.forEach((phrase, phraseIndex) => {
    nodes = nodes.flatMap((node, nodeIndex) => {
      if (typeof node !== "string" || !node.includes(phrase)) {
        return [node];
      }
      const parts = node.split(phrase);
      const out: ReactNode[] = [];
      parts.forEach((part, partIndex) => {
        if (part) {
          out.push(part);
        }
        if (partIndex < parts.length - 1) {
          out.push(
            <span
              key={`story-highlight-${phraseIndex}-${nodeIndex}-${partIndex}`}
              className="font-medium text-[#ffb800]"
            >
              {phrase}
            </span>
          );
        }
      });
      return out;
    });
  });
  return nodes;
}

/** How long each photo waits before popping in, one after another. */
const PHOTO_STAGGER_MS = 90;

/** Per-element reveal delay consumed by the CSS `--reveal-delay` variable. */
function revealDelay(step: number): CSSProperties {
  return {
    "--reveal-delay": `${step * PHOTO_STAGGER_MS}ms`,
  } as CSSProperties;
}

interface StoryPhotoGridProps {
  entry: StoryEntry;
  photoOffset: number;
  onOpenPhoto: (index: number) => void;
}

function StoryPhotoGrid({
  entry,
  photoOffset,
  onOpenPhoto,
}: StoryPhotoGridProps) {
  const { photos, title } = entry;

  if (photos.length === 1) {
    return (
      <div className="story-photo" style={revealDelay(0)}>
        <div className="overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#ffb800]">
          <button
            type="button"
            onClick={() => onOpenPhoto(photoOffset)}
            aria-label={`View ${title} larger`}
            className="block w-full cursor-zoom-in"
          >
            <img
              src={photos[0]}
              alt={title}
              loading="lazy"
              className="block h-auto w-full"
            />
          </button>
        </div>
      </div>
    );
  }

  // 2+ photos: every story uses the same neat two-column rows, with natural
  // aspect ratios so nothing (faces, the certificate) gets cropped. Each
  // photo pops in one after another via its --reveal-delay.
  return (
    <div className="grid grid-cols-2 items-start gap-2">
      {photos.map((photo, index) => (
        <div
          key={`${index}-${photo}`}
          className="story-photo"
          style={revealDelay(index)}
        >
          <div className="overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#ffb800]">
            <button
              type="button"
              onClick={() => onOpenPhoto(photoOffset + index)}
              aria-label={`View ${title} photo ${index + 1} larger`}
              className="block w-full cursor-zoom-in"
            >
              <img
                src={photo}
                alt={`${title} photo ${index + 1}`}
                loading="lazy"
                className="block h-auto w-full"
              />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The sliding strip uses the small pre-generated thumbnails (max 480px) to
 * keep traffic low; `/story/x.webp` maps to `/story/thumb/x.webp`. If a
 * thumbnail is ever missing, the img falls back to the full photo.
 */
function toStripThumbPath(photo: string): string {
  return photo.startsWith("/story/")
    ? `/story/thumb/${photo.slice("/story/".length)}`
    : photo;
}

/**
 * Photos for the two sliding strip rows: every `story-originals/more/` photo
 * mixed with the story photos, minus the certificate (it lives only in the
 * Event 1 story). Duplicated once so the -50% slide loops seamlessly.
 */
function buildStripRows(
  entries: StoryEntry[],
  morePhotos: string[]
): { forward: string[]; reverse: string[] } {
  const eventPhotos = entries
    .flatMap((entry) => entry.photos)
    .filter((photo) => !photo.includes("certificate"));
  const all = [...new Set([...morePhotos, ...eventPhotos])];
  if (all.length === 0) {
    return { forward: [], reverse: [] };
  }
  return {
    forward: [...all, ...all],
    reverse: [...all].reverse().concat([...all].reverse()),
  };
}

interface AboutSectionProps {
  entries: StoryEntry[];
  /** Photos from `story-originals/more/` mixed into the sliding strip. */
  morePhotos?: string[];
}

export function AboutSection({
  entries,
  morePhotos = [],
}: AboutSectionProps) {
  const entryCount = entries.length;
  const stripRows = buildStripRows(entries, morePhotos);
  const storyPhotos: LightboxPhoto[] = entries.flatMap((entry) =>
    entry.photos.map((src, index) => ({
      src,
      alt:
        entry.photos.length === 1
          ? entry.title
          : `${entry.title} photo ${index + 1}`,
    }))
  );
  const [visible, setVisible] = useState<boolean[]>(() =>
    entries.map(() => false)
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = listRef.current;
    if (!container || entryCount === 0) {
      return;
    }

    const items = Array.from(
      container.querySelectorAll<HTMLElement>("[data-story-index]")
    );
    if (typeof IntersectionObserver === "undefined") {
      // Show everything immediately when observers are unavailable.
      const timer = window.setTimeout(() => {
        setVisible(Array.from({ length: entryCount }, () => true));
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (observed) => {
        for (const item of observed) {
          const index = Number(
            (item.target as HTMLElement).dataset.storyIndex
          );
          if (!Number.isInteger(index) || index < 0) {
            continue;
          }
          // Toggle on both entering and leaving so the pop-in replays
          // every time the story scrolls back into view.
          setVisible((previous) => {
            if (previous[index] === item.isIntersecting) {
              return previous;
            }
            const next = [...previous];
            next[index] = item.isIntersecting;
            return next;
          });
        }
      },
      // Low threshold so tall stories (more photos) trigger as soon as
      // their top enters, on any screen size.
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" }
    );

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [entryCount]);

  // Offset of each entry's first photo inside the flat story photo list
  // (used for lightbox indexing). Computed without mutating during render.
  const entriesWithOffset = entries.map((entry, index) => ({
    entry,
    index,
    offset: entries
      .slice(0, index)
      .reduce((total, previous) => total + previous.photos.length, 0),
  }));

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-6 space-y-5 sm:space-y-7"
    >
      <div className="relative h-[300px] overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] sm:h-[450px]">
        {(stripRows.forward.length > 0 || stripRows.reverse.length > 0) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex select-none flex-col"
          >
            <div className="story-strip flex h-1/2 w-max">
              {stripRows.forward.map((photo, index) => (
                <div
                  key={`f-${index}-${photo}`}
                  className="h-full w-40 shrink-0 p-1 sm:w-64"
                >
                  <img
                    src={toStripThumbPath(photo)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full rounded object-cover"
                    onError={(event) => {
                      const img = event.currentTarget;
                      if (img.dataset.fullFallback !== "1") {
                        img.dataset.fullFallback = "1";
                        img.src = photo;
                      }
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="story-strip-reverse flex h-1/2 w-max">
              {stripRows.reverse.map((photo, index) => (
                <div
                  key={`r-${index}-${photo}`}
                  className="h-full w-40 shrink-0 p-1 sm:w-64"
                >
                  <img
                    src={toStripThumbPath(photo)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full rounded object-cover"
                    onError={(event) => {
                      const img = event.currentTarget;
                      if (img.dataset.fullFallback !== "1") {
                        img.dataset.fullFallback = "1";
                        img.src = photo;
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Light dark overlay so the heading stays readable over the photos. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#0e0e0e]/40"
        />

        <div className="relative flex h-full items-center justify-center px-5">
          <h2
            id="about-heading"
            className="text-center font-pixel text-3xl leading-none text-[#f2f2f2] [text-shadow:0_2px_12px_rgba(0,0,0,0.9)] sm:text-5xl"
          >
            About Me
          </h2>
        </div>
      </div>

      {/* About text panel — layers, quote, neural line and interactive
          interest blocks (wording stays verbatim in src/content/aboutMe.ts). */}
      <AboutPanel />

      <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]">
        My events
      </h3>

      <div ref={listRef} className="space-y-8 sm:space-y-10">
        {entriesWithOffset.map(({ entry, index, offset }) => (
          <article
            key={`${index}-${entry.photos[0]}`}
            data-story-index={index}
            className={`story-reveal relative grid grid-cols-1 items-center gap-4 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 outline outline-1 outline-offset-4 outline-[#2e2e2e]/60 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] ${
              visible[index] ? "is-visible" : ""
            }`}
          >
            {/* Pixel-block accent perched on the frame, yellow and dark. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 left-5 flex gap-1.5"
            >
              {Array.from({ length: 7 }).map((_, blockIndex) => (
                <span
                  key={blockIndex}
                  className={`h-2 w-2 ${
                    blockIndex % 2 === 0 ? "bg-[#ffb800]" : "bg-[#2e2e2e]"
                  }`}
                />
              ))}
            </div>

            <div
              className="story-text min-w-0 space-y-2"
              style={revealDelay(entry.photos.length + 1)}
            >
              <span
                aria-hidden="true"
                className="block font-mono text-xs font-semibold tracking-[0.3em] text-[#ffb800]"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="text-lg font-semibold tracking-tight text-[#f2f2f2] sm:text-xl">
                {entry.title}
              </h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#999999]">
                {renderStoryDescription(entry.description)}
              </p>
            </div>

            <div className="min-w-0">
              <StoryPhotoGrid
                entry={entry}
                photoOffset={offset}
                onOpenPhoto={setLightboxIndex}
              />
            </div>
          </article>
        ))}
      </div>

      <PhotoLightbox
        photos={storyPhotos}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
      />
    </section>
  );
}