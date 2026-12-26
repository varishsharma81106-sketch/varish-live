import fs from "node:fs";
import path from "node:path";
import { FaDiscord, FaGithub, FaInstagram, FaLinkedin } from "react-icons/fa6";
import { SiLeetcode } from "react-icons/si";
import { getViewerState } from "@/auth";
import { ActivityGrid } from "@/components/ActivityGrid";
import { CircularRing } from "@/components/CircularRing";
import { FeedSection } from "@/components/FeedSection";
import { LinkedInSection } from "@/components/LinkedInSection";
import { getFeedPosts, getLinkedInPosts } from "@/lib/db";
import { fetchGitHubProgress } from "@/lib/github";
import { fetchLeetCodeProgress } from "@/lib/leetcode";
import { SITE_PROFILE } from "@/lib/siteConfig";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hasPhoto = fs.existsSync(path.join(process.cwd(), "public", "me.jpg"));

  const [viewer, leetcode, github, linkedinResult, feedResult] =
    await Promise.all([
      getViewerState(),
      fetchLeetCodeProgress(),
      fetchGitHubProgress(),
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
            <a
              href={SITE_PROFILE.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs text-[#999999] transition-colors duration-150 hover:text-[#ffb800]"
            >
              {SITE_PROFILE.leetcodeUsername} →
            </a>
          </div>

          {!leetcode.ok ? (
            <p className="text-xs text-[#ffb800]">{leetcode.error}</p>
          ) : (
            <div className="space-y-5">
              {/* Circular ring with total solved + Easy/Medium/Hard beside it */}
              <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                <CircularRing
                  value={leetcode.data.totalSolved}
                  max={leetcode.data.totalQuestions}
                  label="LeetCode total solved"
                  sublabel={`/ ${leetcode.data.totalQuestions}`}
                />

                <div className="grid w-full flex-1 grid-cols-3 gap-2">
                  {[
                    { label: "Easy", stat: leetcode.data.easy },
                    { label: "Medium", stat: leetcode.data.medium },
                    { label: "Hard", stat: leetcode.data.hard },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3 space-y-1"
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

              {/* Active days, max streak, and year activity grid with month labels */}
              <div className="space-y-3 border-t border-[#2e2e2e] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#999999]">
                    Yearly activity
                  </span>
                  <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                    <span className="text-[#999999]">
                      Active days:{" "}
                      <strong className="font-semibold text-[#f2f2f2]">
                        {leetcode.data.activeDays}
                      </strong>
                    </span>
                    <span className="text-[#999999]">
                      Max streak:{" "}
                      <strong className="font-semibold text-[#ffb800]">
                        {leetcode.data.currentStreak}
                      </strong>
                    </span>
                  </div>
                </div>

                <ActivityGrid
                  weeks={leetcode.data.weeks}
                  label="LeetCode yearly activity grid"
                />
              </div>

              {/* Recent accepted problems */}
              <div className="space-y-2 border-t border-[#2e2e2e] pt-4">
                <p className="text-xs font-medium text-[#999999]">
                  Recent accepted problems
                </p>
                {leetcode.data.recentSubmissions.length === 0 ? (
                  <p className="text-xs text-[#999999]">
                    No recent accepted submissions found.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded border border-[#2e2e2e] bg-[#0e0e0e]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#2e2e2e] text-[#999999]">
                          <th className="px-3 py-2 font-medium">Problem</th>
                          <th className="px-3 py-2 font-medium">Date</th>
                          <th className="px-3 py-2 font-medium">Link</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2e2e2e]">
                        {leetcode.data.recentSubmissions.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2 font-medium text-[#f2f2f2]">
                              {item.title}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-[#999999]">
                              {item.submittedAt.slice(0, 10)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2">
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-[#ffb800] transition-colors duration-150 hover:text-[#f2f2f2]"
                              >
                                Open →
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 2. GitHub Card */}
        <section
          id="github"
          aria-labelledby="github-heading"
          className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2e2e2e] pb-3">
            <h2
              id="github-heading"
              className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
            >
              GitHub
            </h2>
            <a
              href={SITE_PROFILE.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs text-[#999999] transition-colors duration-150 hover:text-[#ffb800]"
            >
              @{SITE_PROFILE.githubUsername} →
            </a>
          </div>

          {!github.ok ? (
            <p className="text-xs text-[#999999]">
              GitHub data unavailable — add{" "}
              <code className="font-mono text-[#f2f2f2]">GITHUB_TOKEN</code> in{" "}
              <code className="font-mono text-[#f2f2f2]">.env.local</code>.
            </p>
          ) : (
            <div className="space-y-5">
              {/* Circular ring showing active days out of past 365 + contributions & streaks */}
              <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                <CircularRing
                  value={github.data.activeDays}
                  max={365}
                  label="GitHub active days in past 365"
                  sublabel="/ 365 days"
                />

                <div className="grid w-full flex-1 grid-cols-3 gap-2">
                  <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3 space-y-1">
                    <p className="text-xs text-[#999999]">Contributions</p>
                    <p className="font-mono text-lg font-semibold tabular-nums text-[#f2f2f2]">
                      {github.data.totalContributions}
                    </p>
                    <p className="font-mono text-[11px] text-[#999999]">
                      past year
                    </p>
                  </div>

                  <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3 space-y-1">
                    <p className="text-xs text-[#999999]">Current streak</p>
                    <p className="font-mono text-lg font-semibold tabular-nums text-[#ffb800]">
                      {github.data.currentStreak}
                    </p>
                    <p className="font-mono text-[11px] text-[#999999]">
                      {github.data.currentStreak === 1 ? "day" : "days"}
                    </p>
                  </div>

                  <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3 space-y-1">
                    <p className="text-xs text-[#999999]">Longest streak</p>
                    <p className="font-mono text-lg font-semibold tabular-nums text-[#f2f2f2]">
                      {github.data.longestStreak}
                    </p>
                    <p className="font-mono text-[11px] text-[#999999]">
                      {github.data.longestStreak === 1 ? "day" : "days"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-[#2e2e2e] pt-4">
                <p className="text-xs font-medium text-[#999999]">
                  Year activity grid
                </p>
                <ActivityGrid
                  weeks={github.data.weeks}
                  label="GitHub yearly contribution grid"
                />
              </div>

              <div className="space-y-2 border-t border-[#2e2e2e] pt-4">
                <p className="text-xs font-medium text-[#999999]">
                  Public repositories
                </p>
                {github.data.repositories.length === 0 ? (
                  <p className="text-xs text-[#999999]">
                    No public repositories found yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {github.data.repositories.map((repo) => (
                      <a
                        key={repo.id}
                        href={repo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex flex-col justify-between gap-2 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3 transition-colors duration-150 hover:border-[#ffb800]"
                      >
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-[#f2f2f2] break-words">
                            {repo.name}
                          </h3>
                          {repo.description && (
                            <p className="text-xs leading-5 text-[#999999]">
                              {repo.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#999999]">
                          <span>{repo.language ?? "—"}</span>
                          <span>Updated {repo.updatedAt.slice(0, 10)}</span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 3. LinkedIn Card */}
        <LinkedInSection
          posts={linkedinResult.data}
          dbConfigured={linkedinResult.configured}
          dbError={linkedinResult.error}
          isOwner={viewer.isOwner}
        />

        {/* 4. Feed Card */}
        <FeedSection
          initialItems={feedResult.data.items}
          initialTotal={feedResult.data.total}
          initialHasMore={feedResult.data.hasMore}
          dbConfigured={feedResult.configured}
          dbError={feedResult.error}
          isOwner={viewer.isOwner}
        />
      </div>
    </div>
  );
}
