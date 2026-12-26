import { SITE_PROFILE } from "@/lib/siteConfig";
import { computeGitHubStreaks, type StreakDay } from "@/lib/streaks";

export type GitHubDay = StreakDay;

export interface GitHubRepo {
  id: string;
  name: string;
  description: string | null;
  url: string;
  updatedAt: string;
  language: string | null;
}

export interface GitHubProgressData {
  username: string;
  totalContributions: number;
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
  totalDays: number;
  weeks: GitHubDay[][];
  repositories: GitHubRepo[];
}

export type GitHubResult =
  | { ok: true; data: GitHubProgressData }
  | { ok: false; error: string };

const LEVEL_MAP: Record<string, 0 | 1 | 2 | 3 | 4> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const GITHUB_QUERY = `
  query ($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 12
        privacy: PUBLIC
        ownerAffiliations: OWNER
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        nodes {
          id
          name
          description
          url
          updatedAt
          primaryLanguage {
            name
          }
        }
      }
    }
  }
`;

export async function fetchGitHubProgress(): Promise<GitHubResult> {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return {
      ok: false,
      error: "GITHUB_TOKEN is not set in .env.local, so GitHub data cannot be loaded yet.",
    };
  }

  try {
    const response = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "varish-sharma-portfolio",
      },
      body: JSON.stringify({
        query: GITHUB_QUERY,
        variables: { login: SITE_PROFILE.githubUsername },
      }),
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `GitHub API returned status ${response.status}. Check that GITHUB_TOKEN is valid.`,
      };
    }

    const json = (await response.json()) as {
      data?: {
        user?: {
          contributionsCollection?: {
            contributionCalendar?: {
              totalContributions: number;
              weeks: Array<{
                contributionDays: Array<{
                  date: string;
                  contributionCount: number;
                  contributionLevel: string;
                }>;
              }>;
            };
          };
          repositories?: {
            nodes?: Array<{
              id: string;
              name: string;
              description: string | null;
              url: string;
              updatedAt: string;
              primaryLanguage?: { name: string } | null;
            } | null>;
          };
        };
      };
      errors?: Array<{ message: string }>;
    };

    if (json.errors && json.errors.length > 0) {
      return {
        ok: false,
        error: json.errors[0].message || "GitHub GraphQL query returned an error.",
      };
    }

    const user = json.data?.user;
    const calendar = user?.contributionsCollection?.contributionCalendar;
    if (!user || !calendar) {
      return {
        ok: false,
        error: `GitHub user "${SITE_PROFILE.githubUsername}" was not found.`,
      };
    }

    const weeks: GitHubDay[][] = calendar.weeks.map((week) =>
      week.contributionDays.map((day) => ({
        date: day.date,
        count: day.contributionCount,
        level: LEVEL_MAP[day.contributionLevel] ?? 0,
      }))
    );

    const flatDays = weeks.flat();
    const { currentStreak, longestStreak, activeDays } = computeGitHubStreaks(flatDays);

    const repositories: GitHubRepo[] = (user.repositories?.nodes ?? [])
      .filter((repo): repo is NonNullable<typeof repo> => repo !== null)
      .map((repo) => ({
        id: repo.id,
        name: repo.name,
        description: repo.description,
        url: repo.url,
        updatedAt: repo.updatedAt,
        language: repo.primaryLanguage?.name ?? null,
      }));

    return {
      ok: true,
      data: {
        username: SITE_PROFILE.githubUsername,
        totalContributions: calendar.totalContributions,
        currentStreak,
        longestStreak,
        activeDays,
        totalDays: flatDays.length,
        weeks,
        repositories,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Could not reach GitHub: ${err.message}`
          : "Could not reach GitHub API.",
    };
  }
}
