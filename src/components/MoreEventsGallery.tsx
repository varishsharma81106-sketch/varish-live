/* eslint-disable @next/next/no-img-element */

interface MoreEventsGalleryProps {
  photos: string[];
}

/**
 * Auto-sliding gallery for extra event photos. The photo list is duplicated
 * once for a seamless CSS loop; the duplicate copy is hidden from assistive
 * tech. Under reduced motion the track stops, the duplicate is hidden, and the
 * row can be scrolled horizontally instead.
 */
export function MoreEventsGallery({ photos }: MoreEventsGalleryProps) {
  if (photos.length === 0) {
    return null;
  }

  return (
    <div
      className="more-events-viewport w-full overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
      role="region"
      aria-label="More photos from my events"
      tabIndex={0}
    >
      <div className="more-events-track flex w-max">
        {[0, 1].map((copy) => (
          <div
            key={copy}
            aria-hidden={copy === 1 ? "true" : undefined}
            className="more-events-group flex min-w-full shrink-0 items-center justify-around gap-3 px-3 py-3"
          >
            {photos.map((photo, index) => (
              <div
                key={`${copy}-${index}-${photo}`}
                className="h-40 shrink-0 sm:h-64"
              >
                <img
                  src={photo}
                  alt={copy === 0 ? `Event photo ${index + 1}` : ""}
                  loading="lazy"
                  className="block h-full w-auto rounded border border-[#2e2e2e] bg-[#1a1a1a] object-contain"
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
