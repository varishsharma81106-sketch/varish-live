/* eslint-disable @next/next/no-img-element */
import type { FeedPhoto } from "@/lib/feedValidation";

interface FeedPhotoGalleryProps {
  photos: FeedPhoto[];
  altPrefix: string;
}

export function FeedPhotoGallery({
  photos,
  altPrefix,
}: FeedPhotoGalleryProps) {
  if (photos.length === 0) {
    return null;
  }

  return (
    <div
      className={`grid gap-2 ${
        photos.length === 1 ? "grid-cols-1" : "grid-cols-2"
      }`}
    >
      {photos.map((photo, index) => (
        <a
          key={photo.pathname}
          href={photo.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open photo ${index + 1} of ${photos.length} full size`}
          className="block overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] transition-colors duration-150 hover:border-[#ffb800]"
        >
          <img
            src={photo.url}
            alt={`${altPrefix} - photo ${index + 1} of ${photos.length}`}
            width={photo.width}
            height={photo.height}
            loading="lazy"
            decoding="async"
            className={
              photos.length === 1
                ? "max-h-[560px] w-full object-contain"
                : "aspect-square w-full object-cover"
            }
          />
        </a>
      ))}
    </div>
  );
}
