"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef } from "react";

export interface LightboxPhoto {
  src: string;
  alt: string;
}

interface PhotoLightboxProps {
  photos: LightboxPhoto[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

/**
 * Full-screen photo viewer. Shows the whole image with object-contain (never
 * cropped), supports Escape to close, ArrowLeft/ArrowRight to browse, and
 * restores focus to the photo that opened it.
 */
export function PhotoLightbox({
  photos,
  index,
  onClose,
  onIndexChange,
}: PhotoLightboxProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const isOpen =
    index !== null && photos.length > 0 && index >= 0 && index < photos.length;
  const safeIndex = isOpen ? (index as number) : 0;
  const photo = photos[safeIndex];

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowRight" && photos.length > 1) {
        event.preventDefault();
        onIndexChange((safeIndex + 1) % photos.length);
      } else if (event.key === "ArrowLeft" && photos.length > 1) {
        event.preventDefault();
        onIndexChange((safeIndex - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, safeIndex, photos.length, onClose, onIndexChange]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  if (!isOpen || !photo) {
    return null;
  }

  const showNavigation = photos.length > 1;
  const goPrevious = () =>
    onIndexChange((safeIndex - 1 + photos.length) % photos.length);
  const goNext = () => onIndexChange((safeIndex + 1) % photos.length);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo viewer: ${photo.alt}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#0e0e0e]/95 p-3 sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between gap-3">
        <span
          aria-live="polite"
          className="font-mono text-xs text-[#999999]"
        >
          {safeIndex + 1} / {photos.length}
        </span>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close photo viewer"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-[#2e2e2e] bg-[#1a1a1a] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
        >
          Close
        </button>
      </div>

      <figure className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col items-center justify-center gap-3 py-3">
        <div
          className="flex min-h-0 w-full flex-1 items-center justify-center"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
        >
          <img
            src={photo.src}
            alt={photo.alt}
            className="block h-auto max-h-[calc(100svh-9.5rem)] w-auto max-w-full rounded border border-[#2e2e2e] bg-[#1a1a1a] object-contain"
          />
        </div>
        <figcaption className="flex w-full shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-2">
          {showNavigation && (
            <button
              type="button"
              onClick={goPrevious}
              aria-label="Previous photo"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#2e2e2e] bg-[#1a1a1a] text-lg leading-none text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
            >
              <span aria-hidden="true">&larr;</span>
            </button>
          )}
          <span className="max-w-full truncate text-center text-xs text-[#999999] sm:max-w-xl sm:text-sm">
            {photo.alt}
          </span>
          {showNavigation && (
            <button
              type="button"
              onClick={goNext}
              aria-label="Next photo"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#2e2e2e] bg-[#1a1a1a] text-lg leading-none text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
            >
              <span aria-hidden="true">&rarr;</span>
            </button>
          )}
        </figcaption>
      </figure>
    </div>
  );
}
