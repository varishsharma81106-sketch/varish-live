import { ActivityGrid } from "@/components/ActivityGrid";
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
        <ActivityGrid
          weeks={github.data.weeks}
          label="GitHub yearly contribution grid"
          activityLabel="Commits"
          activityName="commit"
          emptyLabel="No commits"
        />
      )}
    </section>
  );
}
