import type { Metadata } from "next";
import Link from "next/link";
import { getViewerState } from "@/auth";
import { FeedSection } from "@/components/FeedSection";
import { VarishTracker } from "@/components/VarishTracker";
import { isBlobConfigured } from "@/lib/blobStorage";
import { getFeedPosts } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Feed — Varish Sharma",
  description: "Posts and photos from Varish Sharma.",
};

export default async function FeedPage() {
  const [viewer, feedResult] = await Promise.all([
    getViewerState(),
    getFeedPosts(0, 10),
  ]);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="sr-only">Feed</h1>
      <FeedSection
        initialItems={feedResult.data.items}
        initialTotal={feedResult.data.total}
        initialHasMore={feedResult.data.hasMore}
        dbConfigured={feedResult.configured}
        photoStorageConfigured={isBlobConfigured()}
        dbError={feedResult.error}
        isOwner={viewer.isOwner}
      />

      {/* Radar check-in board below the posts (owner-only writes). */}
      <VarishTracker isOwner={viewer.isOwner} />

      <div className="mt-6 flex justify-center">
        <Link
          href="/me"
          className="inline-flex min-h-11 max-w-full items-center justify-center rounded border border-[#ffb800] px-5 py-3 text-center text-xs font-semibold uppercase leading-5 tracking-wider text-[#ffb800] transition-colors duration-150 hover:bg-[#ffb800] hover:text-[#0e0e0e] sm:text-sm sm:tracking-widest"
        >
          FIND MORE ABOUT ME
        </Link>
      </div>
    </div>
  );
}
