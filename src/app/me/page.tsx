import type { Metadata } from "next";
import { FaDiscord, FaGithub, FaInstagram, FaLinkedin } from "react-icons/fa6";
import { SiLeetcode } from "react-icons/si";
import { getViewerState } from "@/auth";
import { ActivityGrid } from "@/components/ActivityGrid";
import { CircularRing } from "@/components/CircularRing";
import { CountUpNumber } from "@/components/CountUpNumber";
import { GitHubCard } from "@/components/GitHubCard";
import { LinkedInSection } from "@/components/LinkedInSection";
import { getLinkedInPosts } from "@/lib/db";
import { fetchGitHubProgress, type GitHubResult } from "@/lib/github";
import { fetchLeetCodeProgress } from "@/lib/leetcode";
import { withServerCache } from "@/lib/serverCache";
import { SITE_PROFILE } from "@/lib/siteConfig";

export const dynamic = "force-dynamic";

/** LeetCode/GitHub progress is cached server-side for about an hour. */
const PROGRESS_CACHE_MS = 60 * 60 * 1000;

export const metadata: Metadata = {
  title: "Me — Varish Sharma",
  description: SITE_PROFILE.intro,
};

export default async function MePage() {
  // Successful results are cached for an hour; failures are never stored,
  // so a transient outage shows a fresh retry on the next visit.
  const githubPromise = withServerCache(
    "progress:github",
    PROGRESS_CACHE_MS,
    () =>
      fetchGitHubProgress().catch(
        (): GitHubResult => ({
          ok: false,
          error: "Could not load GitHub contributions right now.",
        })
      ),
    (result) => result.ok
  );

  const [viewer, leetcode, github, linkedinResult] = await Promise.all([
    getViewerState(),
    withServerCache(
      "progress:leetcode",
      PROGRESS_CACHE_MS,
      () => fetchLeetCodeProgress(),
      (result) => result.ok
    ),
    githubPromise,
    getLinkedInPosts(),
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
      {/* Left Sidebar: name, intro, education, links (no photo box) */}
      <aside
        aria-label="Profile sidebar"
        className="space-y-5 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-5 lg:sticky lg:top-6"
      >
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-[#f2f2f2] sm:text-2xl">
            {SITE_PROFILE.name}
          </h1>
          <p className="font-mono text-xs text-[#ffb800]">
            {SITE_PROFILE.education}
          </p>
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

      {/* Right Column: LeetCode, GitHub contribution graph, then LinkedIn */}
      <div className="min-w-0 space-y-6">
        <section
          id="leetcode"
          aria-labelledby="leetcode-heading"
          className="scroll-mt-6 space-y-5 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2e2e2e] pb-3">
            <h2
              id="leetcode-heading"
              className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
            >
              LeetCode
            </h2>
            <a
              href={SITE_PROFILE.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs text-[#999999] transition-colors duration-150 hover:text-[#ffb800]"
            >
              View profile →
            </a>
          </div>

          {!leetcode.ok ? (
            <p role="status" className="text-xs leading-5 text-[#ffb800]">
              {leetcode.error}
            </p>
          ) : (
            <div className="min-w-0 space-y-5">
              {/* Solved ring with the Easy/Medium/Hard boxes beside it;
                  the boxes wrap below the ring on phones. */}
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-4 py-1">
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
                    displayValue={
                      <CountUpNumber
                        value={leetcode.data.totalSolved}
                        durationMs={1100}
                      />
                    }
                  />
                  <span className="font-mono text-xs text-[#999999] transition-colors duration-150 group-hover:text-[#ffb800]">
                    Solved
                  </span>
                </a>

                <div className="grid w-full max-w-xs basis-56 grid-cols-3 gap-2 sm:w-auto sm:max-w-none sm:flex-1">
                  {[
                    {
                      label: "Easy",
                      stat: leetcode.data.easy,
                      color: "text-[#22c55e]",
                    },
                    {
                      label: "Medium",
                      stat: leetcode.data.medium,
                      color: "text-[#ffb800]",
                    },
                    {
                      label: "Hard",
                      stat: leetcode.data.hard,
                      color: "text-[#ff3b30]",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="space-y-1 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3"
                    >
                      <p
                        className={`font-mono text-[11px] font-semibold uppercase tracking-wider ${item.color}`}
                      >
                        {item.label}
                      </p>
                      <p
                        className={`font-mono text-lg font-semibold tabular-nums ${item.color}`}
                      >
                        <CountUpNumber
                          value={item.stat.solved}
                          durationMs={1100}
                        />
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-[#999999]">
                        /{" "}
                        <CountUpNumber
                          value={item.stat.total}
                          durationMs={1100}
                        />
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="min-w-0 space-y-2 border-t border-[#2e2e2e] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <p className="text-xs font-medium text-[#999999]">
                    Submission calendar
                  </p>
                  <p className="font-mono text-xs text-[#999999]">
                    Current streak:{" "}
                    <strong className="font-semibold text-[#ffb800]">
                      <CountUpNumber value={leetcode.data.currentStreak} />{" "}
                      {leetcode.data.currentStreak === 1 ? "day" : "days"}
                    </strong>
                  </p>
                </div>

                {leetcode.data.calendarError ? (
                  <p role="status" className="text-xs leading-5 text-[#ffb800]">
                    {leetcode.data.calendarError}
                  </p>
                ) : (
                  <ActivityGrid
                    weeks={leetcode.data.weeks}
                    label="LeetCode submission calendar"
                    activityLabel="Submissions"
                    activityName="submission"
                    emptyLabel="No submissions"
                  />
                )}
              </div>
            </div>
          )}
        </section>

        <GitHubCard github={github} />

        <LinkedInSection
          posts={linkedinResult.data}
          dbConfigured={linkedinResult.configured}
          dbError={linkedinResult.error}
          isOwner={viewer.isOwner}
        />
      </div>
    </div>
  );
}
