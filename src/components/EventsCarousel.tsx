"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type SyntheticEvent,
} from "react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/PhotoLightbox";

/** Timing and gesture settings for the "More from my events" carousel. */
const CAROUSEL_SETTINGS = {
  autoplayDelayMs: 4200,
  transitionDurationMs: 520,
  transitionEasing: "cubic-bezier(0.22, 0.61, 0.36, 1)",
  swipeThresholdPx: 44,
  swipeSlopPx: 8,
  edgeResistance: 0.25,
  stageMaxHeight: "min(70svh, 620px)",
} as const;

interface EventsCarouselProps {
  photos: string[];
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastDx: number;
  horizontal: boolean | null;
}

/**
 * Large, full-opacity photo carousel for extra event photos. Auto-slides
 * through every photo, pauses on hover/focus/touch, supports arrows, keyboard
 * and swipe on phones, and opens any photo in a full-screen viewer on click.
 *
 * At the first/last boundary for 3+ photos the track cuts to the other end
 * instead of rewinding across every slide in half a second.
 */
export function EventsCarousel({ photos }: EventsCarouselProps) {
  if (photos.length === 0) {
    return null;
  }
  return <EventsCarouselTrack photos={photos} />;
}

function EventsCarouselTrack({ photos }: EventsCarouselProps) {
  const count = photos.length;
  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [hovered, setHovered] = useState(false);
  const [touchActive, setTouchActive] = useState(false);
  const [focused, setFocused] = useState(false);
  const [aspects, setAspects] = useState<Record<string, string>>({});
  const [reducedMotion, setReducedMotion] = useState(false);

  const dragRef = useRef<DragState | null>(null);
  const dragOffsetRef = useRef(0);
  const didSwipeRef = useRef(false);

  const currentIndex = Math.min(index, count - 1);

  const lightboxPhotos = useMemo<LightboxPhoto[]>(
    () =>
      photos.map((src, photoIndex) => ({
        src,
        alt: `More event photo ${photoIndex + 1}`,
      })),
    [photos]
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // After an instant wrap cut, restore the slide transition for the next move.
  useEffect(() => {
    if (animate) {
      return;
    }
    const frame = window.requestAnimationFrame(() => setAnimate(true));
    return () => window.cancelAnimationFrame(frame);
  }, [animate]);

  const goTo = useCallback(
    (rawIndex: number) => {
      const target = ((rawIndex % count) + count) % count;
      if (target === currentIndex) {
        return;
      }
      const wrapsAcrossAllSlides =
        count > 2 &&
        ((currentIndex === count - 1 && target === 0) ||
          (currentIndex === 0 && target === count - 1));
      setAnimate(!wrapsAcrossAllSlides);
      setIndex(target);
      dragOffsetRef.current = 0;
      setDragOffset(0);
    },
    [count, currentIndex]
  );

  const paused =
    hovered ||
    touchActive ||
    focused ||
    dragging ||
    lightboxIndex !== null ||
    reducedMotion;

  useEffect(() => {
    if (count <= 1 || paused) {
      return;
    }
    const timer = window.setTimeout(() => {
      goTo(currentIndex + 1);
    }, CAROUSEL_SETTINGS.autoplayDelayMs);
    return () => window.clearTimeout(timer);
  }, [count, paused, currentIndex, goTo]);

  const recordAspect = useCallback(
    (src: string, image: HTMLImageElement) => {
      if (image.naturalWidth <= 0 || image.naturalHeight <= 0) {
        return;
      }
      const value = `${image.naturalWidth} / ${image.naturalHeight}`;
      setAspects((previous) =>
        previous[src] === value ? previous : { ...previous, [src]: value }
      );
    },
    []
  );

  const handleImageLoad = (
    src: string,
    event: SyntheticEvent<HTMLImageElement>
  ) => {
    recordAspect(src, event.currentTarget);
  };

  const resetDrag = () => {
    dragRef.current = null;
    dragOffsetRef.current = 0;
    setDragOffset(0);
    setDragging(false);
    setTouchActive(false);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    if (dragRef.current) {
      return;
    }
    didSwipeRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastDx: 0,
      horizontal: null,
    };
    if (event.pointerType !== "mouse") {
      setTouchActive(true);
    }
    if (count > 1) {
      setDragging(true);
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is a progressive enhancement for dragging outside.
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (drag.horizontal === null) {
      if (
        Math.abs(dx) < CAROUSEL_SETTINGS.swipeSlopPx &&
        Math.abs(dy) < CAROUSEL_SETTINGS.swipeSlopPx
      ) {
        return;
      }
      drag.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!drag.horizontal) {
        // Vertical gesture: hand control back to the page immediately.
        resetDrag();
        return;
      }
    }
    if (!drag.horizontal || count <= 1) {
      return;
    }
    if (event.cancelable) {
      event.preventDefault();
    }
    drag.lastDx = dx;
    const atStart = currentIndex === 0 && dx > 0;
    const atEnd = currentIndex === count - 1 && dx < 0;
    const offset =
      atStart || atEnd ? dx * CAROUSEL_SETTINGS.edgeResistance : dx;
    dragOffsetRef.current = offset;
    setDragOffset(offset);
  };

  const finishDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    const rawDx = drag.lastDx;
    const wasHorizontal = drag.horizontal === true;
    dragOffsetRef.current = 0;
    setDragOffset(0);
    setDragging(false);
    setTouchActive(false);

    if (
      !cancelled &&
      wasHorizontal &&
      count > 1 &&
      Math.abs(rawDx) >= CAROUSEL_SETTINGS.swipeThresholdPx
    ) {
      didSwipeRef.current = true;
      goTo(currentIndex + (rawDx < 0 ? 1 : -1));
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 0);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    finishDrag(event, false);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    finishDrag(event, true);
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (didSwipeRef.current) {
      event.preventDefault();
      event.stopPropagation();
      didSwipeRef.current = false;
    }
  };

  const handleBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFocused(false);
    }
  };

  const activePhoto = photos[currentIndex];
  const activeAspect = aspects[activePhoto];
  const stageStyle: CSSProperties = {
    aspectRatio: activeAspect ?? "16 / 9",
    maxHeight: CAROUSEL_SETTINGS.stageMaxHeight,
    touchAction: "pan-y",
  };
  const trackStyle: CSSProperties = {
    transform: `translate3d(calc(${-currentIndex * 100}% + ${dragOffset}px), 0, 0)`,
    transition:
      animate && !reducedMotion && !dragging
        ? `transform ${CAROUSEL_SETTINGS.transitionDurationMs}ms ${CAROUSEL_SETTINGS.transitionEasing}`
        : "none",
    willChange: "transform",
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="More from my events"
      className="events-carousel select-none"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          setHovered(true);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          setHovered(false);
        }
      }}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
    >
      <div
        className="events-carousel-stage relative w-full overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e]"
        style={stageStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClickCapture={handleClickCapture}
        onDragStart={(event) => event.preventDefault()}
      >
        <div className="events-carousel-track flex h-full w-full" style={trackStyle}>
          {photos.map((photo, photoIndex) => {
            const isActive = photoIndex === currentIndex;
            return (
              <div
                key={photo}
                className="events-carousel-slide flex h-full w-full shrink-0 items-center justify-center p-2 sm:p-3"
                aria-hidden={isActive ? undefined : "true"}
                data-carousel-index={photoIndex}
                data-carousel-active={isActive ? "true" : "false"}
              >
                <button
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setLightboxIndex(photoIndex)}
                  aria-label={`View event photo ${photoIndex + 1} larger`}
                  className="flex h-full w-full cursor-zoom-in items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
                >
                  <img
                    src={photo}
                    alt={`More event photo ${photoIndex + 1}`}
                    loading={photoIndex === 0 ? "eager" : "lazy"}
                    decoding="async"
                    draggable={false}
                    onLoad={(event) => handleImageLoad(photo, event)}
                    ref={(element) => {
                      if (element?.complete) {
                        recordAspect(photo, element);
                      }
                    }}
                    className="block h-auto max-h-full w-auto max-w-full rounded-sm object-contain"
                  />
                </button>
              </div>
            );
          })}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => goTo(currentIndex - 1)}
              aria-label="Previous event photo"
              className="absolute left-2 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#2e2e2e] bg-[#0e0e0e]/85 text-lg leading-none text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] sm:left-4 sm:h-12 sm:w-12"
            >
              <span aria-hidden="true">&larr;</span>
            </button>
            <button
              type="button"
              onClick={() => goTo(currentIndex + 1)}
              aria-label="Next event photo"
              className="absolute right-2 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#2e2e2e] bg-[#0e0e0e]/85 text-lg leading-none text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] sm:right-4 sm:h-12 sm:w-12"
            >
              <span aria-hidden="true">&rarr;</span>
            </button>
            <span
              aria-live="polite"
              aria-label={`Photo ${currentIndex + 1} of ${count}`}
              className="pointer-events-none absolute bottom-3 right-3 z-10 rounded border border-[#2e2e2e] bg-[#0e0e0e]/85 px-2.5 py-1 font-mono text-xs text-[#f2f2f2]"
            >
              {currentIndex + 1} / {count}
            </span>
          </>
        )}
      </div>

      <PhotoLightbox
        photos={lightboxPhotos}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
      />
    </div>
  );
}
