import fs from "node:fs";
import path from "node:path";
import { FaDiscord, FaGithub, FaInstagram, FaLinkedin } from "react-icons/fa6";
import { SiLeetcode } from "react-icons/si";
import { getViewerState } from "@/auth";
import { ActivityGrid } from "@/components/ActivityGrid";
import { FeedSection } from "@/components/FeedSection";
import { LinkedInSection } from "@/components/LinkedInSection";
import { getFeedPosts, getLinkedInPosts } from "@/lib/db";
import { fetchGitHubProgress } from "@/lib/github";
import { fetchLeetCodeProgress } from "@/lib/leetcode";
import { SITE_PROFILE } from "@/lib/siteConfig";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hasPhoto = fs.existsSync(path.join(process.cwd(), "public", "me.jpg"));

  const [viewer, feedResult, github, leetcode, linkedinResult] =
    await Promise.all([
      getViewerState(),
      getFeedPosts(0, 10),
      fetchGitHubProgress(),
      fetchLeetCodeProgress(),
      getLinkedInPosts(),
    ]);

  return (
    <div className="space-y-12">
      {/* 1. Header: Photo, name, one-line intro, links */}
      <section aria-label="Profile header" className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          {hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/me.jpg"
              alt={SITE_PROFILE.name}
              className="h-20 w-20 shrink-0 rounded border border-[#2e2e2e] object-cover sm:h-24 sm:w-24"
            />
          ) : (
            <div
              role="img"
              aria-label="Photo placeholder for Varish Sharma"
              title="Add public/me.jpg to display your photo"
              className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded border border-[#2e2e2e] bg-[#1a1a1a] sm:h-24 sm:w-24"
            >
              <span className="font-mono text-lg font-semibold text-[#ffb800]">
                VS
              </span>
              <span className="font-mono text-[10px] text-[#999999]">
                me.jpg
              </span>
            </div>
          )}

          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[#f2f2f2] sm:text-3xl">
              {SITE_PROFILE.name}
            </h1>
            <p className="text-base leading-6 text-[#f2f2f2]">
              {SITE_PROFILE.intro}
            </p>
            <p className="font-mono text-xs text-[#999999]">
              {SITE_PROFILE.education}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {[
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
          ].map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded border border-[#2e2e2e] bg-[#1a1a1a] px-3.5 py-2 text-sm font-medium text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
            >
              {link.icon}
              <span>{link.label}</span>
            </a>
          ))}
        </div>
      </section>

      {/* 2. Feed: short tweet-style updates */}
      <FeedSection
        initialItems={feedResult.data.items}
        initialTotal={feedResult.data.total}
        initialHasMore={feedResult.data.hasMore}
        dbConfigured={feedResult.configured}
        dbError={feedResult.error}
        isOwner={viewer.isOwner}
      />

      {/* 3. GitHub: streak, contribution grid, public repositories */}
      <section
        id="github"
        aria-labelledby="github-heading"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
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

        <div className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6 space-y-6">
          {!github.ok ? (
            <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4">
              <p className="text-sm text-[#ffb800]">{github.error}</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 space-y-1">
                  <p className="text-xs text-[#999999]">Current streak</p>
                  <p className="font-mono text-3xl font-semibold tabular-nums text-[#ffb800]">
                    {github.data.currentStreak}
                    <span className="ml-1.5 text-sm font-normal text-[#999999]">
                      {github.data.currentStreak === 1 ? "day" : "days"}
                    </span>
                  </p>
                </div>

                <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 space-y-1">
                  <p className="text-xs text-[#999999]">Longest streak</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#f2f2f2]">
                    {github.data.longestStreak}
                    <span className="ml-1.5 text-sm font-normal text-[#999999]">
                      {github.data.longestStreak === 1 ? "day" : "days"}
                    </span>
                  </p>
                </div>

                <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 space-y-1">
                  <p className="text-xs text-[#999999]">Contributions (1y)</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#f2f2f2]">
                    {github.data.totalContributions}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#999999]">
                  Yearly contribution grid
                </p>
                <ActivityGrid
                  weeks={github.data.weeks}
                  label="GitHub yearly contribution grid"
                />
              </div>

              <div className="space-y-3">
                <p className="text-xs font-medium text-[#999999]">
                  Public repositories
                </p>
                {github.data.repositories.length === 0 ? (
                  <p className="text-sm text-[#999999]">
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
                        className="flex flex-col justify-between gap-3 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 transition-colors duration-150 hover:border-[#ffb800]"
                      >
                        <div className="space-y-1.5">
                          <h3 className="text-sm font-semibold text-[#f2f2f2] break-words">
                            {repo.name}
                          </h3>
                          {repo.description ? (
                            <p className="text-xs leading-5 text-[#999999]">
                              {repo.description}
                            </p>
                          ) : (
                            <p className="text-xs text-[#999999]">
                              No description
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[#999999]">
                          <span>{repo.language ?? "—"}</span>
                          <span>Updated {repo.updatedAt.slice(0, 10)}</span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* 4. LeetCode: streak, activity grid, Easy/Medium/Hard table, recent accepted problems table */}
      <section
        id="leetcode"
        aria-labelledby="leetcode-heading"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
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

        <div className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6 space-y-6">
          {!leetcode.ok ? (
            <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4">
              <p className="text-sm text-[#ffb800]">{leetcode.error}</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 space-y-1">
                  <p className="text-xs text-[#999999]">Current streak</p>
                  <p className="font-mono text-3xl font-semibold tabular-nums text-[#ffb800]">
                    {leetcode.data.currentStreak}
                    <span className="ml-1.5 text-sm font-normal text-[#999999]">
                      {leetcode.data.currentStreak === 1 ? "day" : "days"}
                    </span>
                  </p>
                </div>

                <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 space-y-1">
                  <p className="text-xs text-[#999999]">Active days</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#f2f2f2]">
                    {leetcode.data.activeDays}
                    <span className="ml-1.5 text-sm font-normal text-[#999999]">
                      {leetcode.data.activeDays === 1 ? "day" : "days"}
                    </span>
                  </p>
                </div>

                <div className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 space-y-1">
                  <p className="text-xs text-[#999999]">Total solved</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#f2f2f2]">
                    {leetcode.data.totalSolved}
                    <span className="ml-1.5 text-xs font-normal text-[#999999]">
                      / {leetcode.data.totalQuestions}
                    </span>
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#999999]">
                  Yearly activity grid
                </p>
                <ActivityGrid
                  weeks={leetcode.data.weeks}
                  label="LeetCode yearly activity grid"
                />
              </div>

              {/* Easy / Medium / Hard solved vs total table */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#999999]">
                  Solved by difficulty
                </p>
                <div className="overflow-x-auto rounded border border-[#2e2e2e] bg-[#0e0e0e]">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#2e2e2e] text-xs text-[#999999]">
                        <th className="px-4 py-2.5 font-medium">Difficulty</th>
                        <th className="px-4 py-2.5 font-medium">Solved</th>
                        <th className="px-4 py-2.5 font-medium">Total</th>
                        <th className="px-4 py-2.5 font-medium">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2e2e2e] font-mono text-xs tabular-nums">
                      {[
                        { name: "Easy", stat: leetcode.data.easy },
                        { name: "Medium", stat: leetcode.data.medium },
                        { name: "Hard", stat: leetcode.data.hard },
                      ].map((row) => {
                        const pct =
                          row.stat.total > 0
                            ? ((row.stat.solved / row.stat.total) * 100).toFixed(1)
                            : "0.0";
                        return (
                          <tr key={row.name}>
                            <td className="px-4 py-2.5 font-sans font-medium text-[#f2f2f2]">
                              {row.name}
                            </td>
                            <td className="px-4 py-2.5 text-[#ffb800]">
                              {row.stat.solved}
                            </td>
                            <td className="px-4 py-2.5 text-[#999999]">
                              {row.stat.total}
                            </td>
                            <td className="px-4 py-2.5 text-[#999999]">
                              {pct}%
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-[#141414]">
                        <td className="px-4 py-2.5 font-sans font-semibold text-[#f2f2f2]">
                          Total
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#f2f2f2]">
                          {leetcode.data.totalSolved}
                        </td>
                        <td className="px-4 py-2.5 text-[#999999]">
                          {leetcode.data.totalQuestions}
                        </td>
                        <td className="px-4 py-2.5 text-[#999999]">
                          {leetcode.data.totalQuestions > 0
                            ? (
                                (leetcode.data.totalSolved /
                                  leetcode.data.totalQuestions) *
                                100
                              ).toFixed(1)
                            : "0.0"}
                          %
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent accepted problems table */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#999999]">
                  Recent accepted problems
                </p>
                {leetcode.data.recentSubmissions.length === 0 ? (
                  <p className="text-sm text-[#999999]">
                    No recent accepted submissions found.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded border border-[#2e2e2e] bg-[#0e0e0e]">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#2e2e2e] text-xs text-[#999999]">
                          <th className="px-4 py-2.5 font-medium">Problem</th>
                          <th className="px-4 py-2.5 font-medium">Date</th>
                          <th className="px-4 py-2.5 font-medium">Link</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2e2e2e] text-xs">
                        {leetcode.data.recentSubmissions.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-2.5 font-medium text-[#f2f2f2]">
                              {item.title}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-[#999999]">
                              {item.submittedAt.slice(0, 10)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5">
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-[#ffb800] transition-colors duration-150 hover:text-[#f2f2f2]"
                              >
                                Solve →
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* 5. LinkedIn: profile button and embedded posts */}
      <LinkedInSection
        posts={linkedinResult.data}
        dbConfigured={linkedinResult.configured}
        dbError={linkedinResult.error}
        isOwner={viewer.isOwner}
      />
    </div>
  );
}
