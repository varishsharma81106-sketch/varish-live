import { FeedPhotoGallery } from "@/components/FeedPhotoGallery";
import type { FeedPost } from "@/lib/db";
import { formatFeedDateTime } from "@/lib/feedFormat";

export function FeedPostPreview({ item }: { item: FeedPost }) {
  return (
    <article className="space-y-2 py-4 first:pt-0 last:pb-0">
      <time
        dateTime={item.createdAt}
        suppressHydrationWarning
        className="block font-mono text-xs tabular-nums text-[#999999]"
      >
        {formatFeedDateTime(item.createdAt)}
      </time>

      {item.content && (
        <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#f2f2f2]">
          {item.content}
        </p>
      )}

      {item.photos.length > 0 && (
        <FeedPhotoGallery
          photos={item.photos}
          altPrefix={item.content ? item.content.slice(0, 100) : "Feed post"}
        />
      )}
    </article>
  );
}
