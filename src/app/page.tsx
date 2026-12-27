import fs from "node:fs";
import path from "node:path";
import { FaDiscord, FaGithub, FaInstagram, FaLinkedin } from "react-icons/fa6";
import { SiLeetcode } from "react-icons/si";
import { getViewerState } from "@/auth";
import { CircularRing } from "@/components/CircularRing";
import { FeedSection } from "@/components/FeedSection";
import { LinkedInSection } from "@/components/LinkedInSection";
import { isBlobConfigured } from "@/lib/blobStorage";
import { getFeedPosts, getLinkedInPosts } from "@/lib/db";
import { fetchLeetCodeProgress } from "@/lib/leetcode";
import { SITE_PROFILE } from "@/lib/siteConfig";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hasPhoto = fs.existsSync(path.join(process.cwd(), "public", "me.jpg"));

  const [viewer, leetcode, linkedinResult, feedResult] = await Promise.all([
    getViewerState(),
    fetchLeetCodeProgress(),
    getLinkedInPosts(),
    getFeedPosts(0, 10),
  ]);

  const profileLinks = [
    {
      label: "GitHub",
      href: SITE_PROFILE.githubUrl,
      icon: <FaGithub aria-hidden="true" className="h-4 w-4 shrink-0" />,
    },
    {
      label: "LeetCode",
      href: SITE_PROFILE.leetcodeUrl,
      icon: <SiLeetcode aria-hidden="true" className="h-4 w-4 shrink-0" />,
    },
    {
      label: "LinkedIn",
      href: SITE_PROFILE.linkedinUrl,
      icon: <FaLinkedin aria-hidden="true" className="h-4 w-4 shrink-0" />,
    },
    {
      label: "Instagram",
      href: SITE_PROFILE.instagramUrl,
      icon: <FaInstagram aria-hidden="true" className="h-4 w-4 shrink-0" />,
    },
    {
      label: "Discord",
      href: SITE_PROFILE.discordUrl,
      icon: <FaDiscord aria-hidden="true" className="h-4 w-4 shrink-0" />,
    },
  ];

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[272px_minmax(0,1fr)]">
      {/* Left Sidebar: Photo, name, intro, education, icon buttons */}
      <aside
        aria-label="Profile sidebar"
        className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-5 space-y-5 lg:sticky lg:top-6"
      >
        <div className="flex items-center gap-4 lg:flex-col lg:items-start">
          {hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/me.jpg"
              alt={SITE_PROFILE.name}
              className="h-20 w-20 shrink-0 rounded border border-[#2e2e2e] object-cover lg:h-24 lg:w-24"
            />
          ) : (
            <div
              role="img"
              aria-label="Photo placeholder for Varish Sharma"
              title="Add public/me.jpg to display your photo"
              className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded border border-[#2e2e2e] bg-[#0e0e0e] lg:h-24 lg:w-24"
            >
              <span className="font-mono text-lg font-semibold text-[#ffb800]">
                VS
              </span>
              <span className="font-mono text-[10px] text-[#999999]">
                me.jpg
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#f2f2f2] sm:text-2xl">
              {SITE_PROFILE.name}
            </h1>
            <p className="font-mono text-xs text-[#ffb800]">
              {SITE_PROFILE.education}
            </p>
          </div>
        </div>

        <p className="text-sm leading-6 text-[#f2f2f2]">{SITE_PROFILE.intro}</p>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
          {profileLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded border border-[#2e2e2e] bg-[#0e0e0e] px-3 py-2 text-xs font-medium text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
            >
              {link.icon}
              <span>{link.label}</span>
            </a>
          ))}
        </div>
      </aside>

      {/* Right Column: Dashboard Cards in Order */}
      <div className="min-w-0 space-y-6">
        {/* 1. LeetCode Card */}
        <section
          id="leetcode"
          aria-labelledby="leetcode-heading"
          className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2e2e2e] pb-3">
            <h2
              id="leetcode-heading"
              className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
            >
              LeetCode
            </h2>
            <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
              {leetcode.ok && (
                <span className="text-[#999999]">
                  Streak:{" "}
                  <strong className="font-semibold text-[#ffb800]">
                    {leetcode.data.currentStreak}{" "}
                    {leetcode.data.currentStreak === 1 ? "day" : "days"}
                  </strong>
                </span>
              )}
              <a
                href={SITE_PROFILE.leetcodeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#999999] transition-colors duration-150 hover:text-[#ffb800]"
              >
                View profile →
              </a>
            </div>
          </div>

          {!leetcode.ok ? (
            <p className="text-xs text-[#ffb800]">{leetcode.error}</p>
          ) : (
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <a
                href={SITE_PROFILE.leetcodeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex shrink-0 flex-col items-center gap-2 rounded"
              >
                <CircularRing
                  value={leetcode.data.totalSolved}
                  max={leetcode.data.totalQuestions}
                  label="LeetCode total solved"
                  sublabel={`/ ${leetcode.data.totalQuestions}`}
                />
                <span className="font-mono text-xs text-[#999999] transition-colors duration-150 group-hover:text-[#ffb800]">
                  Solved
                </span>
              </a>

              <div className="grid w-full flex-1 grid-cols-3 gap-2">
                {[
                  { label: "Easy", stat: leetcode.data.easy },
                  { label: "Medium", stat: leetcode.data.medium },
                  { label: "Hard", stat: leetcode.data.hard },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="space-y-1 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3"
                  >
                    <p className="text-xs text-[#999999]">{item.label}</p>
                    <p className="font-mono text-lg font-semibold tabular-nums text-[#f2f2f2]">
                      {item.stat.solved}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-[#999999]">
                      / {item.stat.total}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 2. LinkedIn Card */}
        <LinkedInSection
          posts={linkedinResult.data}
          dbConfigured={linkedinResult.configured}
          dbError={linkedinResult.error}
          isOwner={viewer.isOwner}
        />

        {/* 3. Feed Card */}
        <FeedSection
          initialItems={feedResult.data.items}
          initialTotal={feedResult.data.total}
          initialHasMore={feedResult.data.hasMore}
          dbConfigured={feedResult.configured}
          photoStorageConfigured={isBlobConfigured()}
          dbError={feedResult.error}
          isOwner={viewer.isOwner}
        />
      </div>
    </div>
  );
}
