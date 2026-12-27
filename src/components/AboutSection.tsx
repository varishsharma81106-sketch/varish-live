"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/PhotoLightbox";
import type { StoryEntry } from "@/lib/story";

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
      <div className="overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e]">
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
    );
  }

  // 2+ photos: every story uses the same neat two-column rows as Event 2,
  // with natural aspect ratios so nothing (faces, certificate) gets cropped.
  return (
    <div className="grid grid-cols-2 items-start gap-2">
      {photos.map((photo, index) => (
        <div
          key={`${index}-${photo}`}
          className="overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e]"
        >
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
      ))}
    </div>
  );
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
  const scheduledRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const container = listRef.current;
    if (!container || entryCount === 0) {
      return;
    }

    const items = Array.from(
      container.querySelectorAll<HTMLElement>("[data-story-index]")
    );
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => {
        setVisible(Array.from({ length: entryCount }, () => true));
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const timers: number[] = [];
    const observer = new IntersectionObserver(
      (observed) => {
        const entering = observed
          .filter((entry) => entry.isIntersecting)
          .map((entry) =>
            Number((entry.target as HTMLElement).dataset.storyIndex)
          )
          .filter(
            (index) =>
              Number.isInteger(index) &&
              index >= 0 &&
              !scheduledRef.current.has(index)
          )
          .sort((a, b) => a - b);

        entering.forEach((index, order) => {
          scheduledRef.current.add(index);
          const target = items.find(
            (item) => Number(item.dataset.storyIndex) === index
          );
          if (target) {
            observer.unobserve(target);
          }
          timers.push(
            window.setTimeout(() => {
              setVisible((previous) => {
                if (previous[index]) {
                  return previous;
                }
                const next = [...previous];
                next[index] = true;
                return next;
              });
            }, order * 140)
          );
        });
      },
      // Low threshold so tall stories (more photos) still reveal as soon as
      // their top enters, using the exact same slide/fade as Event 2.
      { threshold: 0.05, rootMargin: "0px 0px -5% 0px" }
    );

    items.forEach((item) => observer.observe(item));
    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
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
                    src={photo}
                    alt=""
                    loading="lazy"
                    className="h-full w-full rounded object-cover"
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
                    src={photo}
                    alt=""
                    loading="lazy"
                    className="h-full w-full rounded object-cover"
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

      <div ref={listRef} className="space-y-6 sm:space-y-8">
        {entriesWithOffset.map(({ entry, index, offset }) => (
          <article
            key={`${index}-${entry.photos[0]}`}
            data-story-index={index}
            className={`story-reveal grid grid-cols-1 items-center gap-4 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] ${
              visible[index] ? "is-visible" : ""
            }`}
          >
            <div className="min-w-0 space-y-2">
              <h3 className="text-lg font-semibold tracking-tight text-[#f2f2f2] sm:text-xl">
                {entry.title}
              </h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#999999]">
                {entry.description}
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
