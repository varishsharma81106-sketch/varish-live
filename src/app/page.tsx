import type { Metadata } from "next";
import Link from "next/link";
import { AboutSection } from "@/components/AboutSection";
import { CuriousHint } from "@/components/CuriousHint";
import { FeedPostPreview } from "@/components/FeedPostPreview";
import { HeroSnake } from "@/components/HeroSnake";
import { LegacyHashRedirect } from "@/components/LegacyHashRedirect";
import { VoxelName } from "@/components/VoxelName";
import { MORE_EVENT_PHOTOS } from "@/content/moreEvents";
import { STORY_ENTRIES } from "@/content/story";
import { getFeedPosts } from "@/lib/db";
import { SITE_PROFILE } from "@/lib/siteConfig";
import { sanitizeMoreEventPhotos, sanitizeStoryEntries } from "@/lib/story";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Varish Sharma",
  description:
    "Varish Sharma — computer science student working towards becoming an AI engineer.",
};

export default async function HomePage() {
  const feedResult = await getFeedPosts(0, 3);
  const latestPosts =
    feedResult.configured && !feedResult.error ? feedResult.data.items : [];
  const storyEntries = sanitizeStoryEntries(STORY_ENTRIES);
  const hasStory = storyEntries.length > 0;
  const moreEventPhotos = sanitizeMoreEventPhotos(MORE_EVENT_PHOTOS);

  return (
    <div className="space-y-10 sm:space-y-14">
      <LegacyHashRedirect />

      {/* `hero-section` grows ~250ms while curious mode is open so the
          board gets bigger and the content below is pushed down. */}
      <section className="hero-section relative flex flex-col items-center justify-center py-6 text-center sm:py-10">
        {/* Dim self-playing snake on a pixel grid, behind the name. */}
        <HeroSnake />
        {/* Fades out in place while curious mode is open. */}
        <div className="hero-content relative flex flex-col items-center gap-8 sm:gap-10">
          <VoxelName />
          {/* Hint and button share one row; wraps only on very narrow phones. */}
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 sm:gap-x-8">
            <CuriousHint />
            {hasStory ? (
              <a
                href="#about"
                className="relative inline-flex min-h-11 items-center justify-center rounded bg-[#ffb800] px-6 py-3 text-sm font-semibold uppercase tracking-widest text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600]"
              >
                FIND ME OUT
              </a>
            ) : (
              <Link
                href="/feed"
                className="relative inline-flex min-h-11 items-center justify-center rounded bg-[#ffb800] px-6 py-3 text-sm font-semibold uppercase tracking-widest text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600]"
              >
                FIND ME OUT
              </Link>
            )}
          </div>
        </div>
      </section>

      {hasStory && (
        <AboutSection
          entries={storyEntries}
          morePhotos={moreEventPhotos}
        />
      )}

      <div className="flex justify-center">
        <a
          href={SITE_PROFILE.linkedinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 max-w-full items-center justify-center rounded bg-[#ffb800] px-6 py-3 text-center text-xs font-semibold uppercase leading-5 tracking-wider text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] sm:text-sm sm:tracking-widest"
        >
          SEE MORE ON LINKEDIN
        </a>
      </div>

      {latestPosts.length > 0 && (
        <section
          aria-labelledby="home-posts-heading"
          className="mx-auto w-full max-w-3xl space-y-4 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6"
        >
          <div className="border-b border-[#2e2e2e] pb-3">
            <h2
              id="home-posts-heading"
              className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
            >
              Latest posts
            </h2>
          </div>

          <div className="divide-y divide-[#2e2e2e]">
            {latestPosts.map((post) => (
              <FeedPostPreview key={post.id} item={post} />
            ))}
          </div>
        </section>
      )}

      <div className="flex justify-center pb-2">
        <Link
          href="/feed"
          className="inline-flex min-h-11 max-w-full items-center justify-center rounded border border-[#ffb800] px-4 py-3 text-center text-xs font-semibold uppercase leading-5 tracking-wider text-[#ffb800] transition-colors duration-150 hover:bg-[#ffb800] hover:text-[#0e0e0e] sm:px-6 sm:text-sm sm:tracking-widest"
        >
          FIND WHAT I&apos;M CURRENTLY DOING
        </Link>
      </div>
    </div>
  );
}
