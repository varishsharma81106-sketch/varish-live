"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { EventsCarousel } from "@/components/EventsCarousel";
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

/** Repeats the strip photos until one copy covers the widest banner. */
function buildStripLoop(photos: string[], minTiles = 5): string[] {
  if (photos.length === 0) {
    return [];
  }
  const loop: string[] = [];
  while (loop.length < minTiles) {
    loop.push(...photos);
  }
  return loop;
}

interface AboutSectionProps {
  entries: StoryEntry[];
  /** Optional photos from `story-originals/about/`; story photos are the fallback. */
  stripPhotos?: string[];
  /** Photos from `story-originals/more/` shown in the carousel under the heading. */
  carouselPhotos?: string[];
}

export function AboutSection({
  entries,
  stripPhotos = [],
  carouselPhotos = [],
}: AboutSectionProps) {
  const entryCount = entries.length;
  const stripSource =
    stripPhotos.length > 0
      ? stripPhotos
      : entries.flatMap((entry) => entry.photos);
  const stripLoop = buildStripLoop(stripSource);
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
      <div className="relative flex min-h-28 items-center overflow-hidden rounded border border-[#2e2e2e] bg-[#1a1a1a] px-5 py-8 sm:min-h-36 sm:px-8">
        {stripLoop.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 select-none overflow-hidden opacity-[0.16]"
          >
            <div className="story-strip flex h-full w-max">
              {[0, 1].map((copy) =>
                stripLoop.map((photo, index) => (
                  <div
                    key={`${copy}-${index}-${photo}`}
                    className="h-full w-44 shrink-0 pr-2 sm:w-64"
                  >
                    <img
                      src={photo}
                      alt=""
                      className="h-full w-full rounded object-contain"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <h2
          id="about-heading"
          className="relative font-pixel text-2xl leading-none text-[#f2f2f2] sm:text-3xl"
        >
          About Me
        </h2>
      </div>

      {carouselPhotos.length > 0 && (
        <EventsCarousel photos={carouselPhotos} />
      )}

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
