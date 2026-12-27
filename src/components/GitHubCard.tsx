import { ActivityGrid } from "@/components/ActivityGrid";
import { CountUpNumber } from "@/components/CountUpNumber";
import type { GitHubResult } from "@/lib/github";
import { SITE_PROFILE } from "@/lib/siteConfig";

export function GitHubCard({ github }: { github: GitHubResult }) {
  return (
    <section
      id="github"
      aria-labelledby="github-heading"
      className="scroll-mt-6 space-y-4 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6"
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
        <p role="status" className="text-xs leading-5 text-[#ffb800]">
          {github.error}
        </p>
      ) : (
        <div className="space-y-4">
          {/* Compact stats above the graph, matching the LeetCode boxes.
              Real GitHub data only; the graph itself is unchanged. */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              {
                label: "Contributions (last year)",
                value: github.data.totalContributions,
                unit: "",
              },
              {
                label: "Current streak",
                value: github.data.currentStreak,
                unit: "days",
              },
              {
                label: "Longest streak",
                value: github.data.longestStreak,
                unit: "days",
              },
              {
                label: "Active days",
                value: github.data.activeDays,
                unit: "",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="space-y-1 rounded border border-[#2e2e2e] bg-[#0e0e0e] p-3"
              >
                <p className="text-[11px] text-[#999999]">{item.label}</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#f2f2f2]">
                  <CountUpNumber value={item.value} durationMs={1100} />
                  {item.unit ? (
                    <span className="ml-1 text-[11px] font-normal text-[#999999]">
                      {item.unit}
                    </span>
                  ) : null}
                </p>
              </div>
            ))}
          </div>

          <ActivityGrid
            weeks={github.data.weeks}
            label="GitHub yearly contribution grid"
            activityLabel="Commits"
            activityName="commit"
            emptyLabel="No commits"
          />
        </div>
      )}
    </section>
  );
}
