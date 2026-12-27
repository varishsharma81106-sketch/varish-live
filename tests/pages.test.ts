import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { MORE_EVENT_PHOTOS } from "../src/content/moreEvents.ts";
import { STORY_ENTRIES } from "../src/content/story.ts";
import { fetchGitHubProgress } from "../src/lib/github.ts";
import { fetchLeetCodeProgress } from "../src/lib/leetcode.ts";
import {
  CALENDAR_UNAVAILABLE_MESSAGE,
  buildLeetCodeCalendar,
  parseSubmissionCalendar,
} from "../src/lib/leetcodeCalendar.ts";
import {
  PROGRESS_REDIRECT_PATH,
  getLegacyHashRedirect,
} from "../src/lib/legacyLinks.ts";
import {
  isMoreEventPhotoPath,
  isStoryPhotoPath,
  sanitizeMoreEventPhotos,
  sanitizeStoryEntries,
} from "../src/lib/story.ts";
import {
  MISSED_WINDOW_DAYS,
  getActivityTone,
} from "../src/lib/streaks.ts";
import {
  FALLBACK_SILKSCREEN_ROWS,
  VOXEL_BASE_COLOR,
  VOXEL_BREAK_COLOR,
  VOXEL_NAME_COLS,
  VOXEL_NAME_ROWS,
  buildVoxelNameBlocks,
  normalizeSampledRows,
} from "../src/lib/voxelName.ts";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("legacy section hashes redirect to the new pages", () => {
  assert.equal(getLegacyHashRedirect("#leetcode"), "/me#leetcode");
  assert.equal(getLegacyHashRedirect("#github"), "/me#github");
  assert.equal(getLegacyHashRedirect("#linkedin"), "/me#linkedin");
  assert.equal(getLegacyHashRedirect("#feed"), "/feed");
  assert.equal(getLegacyHashRedirect(""), null);
  assert.equal(getLegacyHashRedirect("#unknown"), null);
  assert.equal(getLegacyHashRedirect("#constructor"), null);
  assert.equal(PROGRESS_REDIRECT_PATH, "/me#leetcode");
});

test("GitHub fetch reports a missing token without calling the API or throwing", async () => {
  let called = false;
  const fetchImpl = (async () => {
    called = true;
    return jsonResponse({});
  }) as unknown as typeof fetch;

  const result = await fetchGitHubProgress({ token: null, fetchImpl });
  assert.equal(called, false);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /GITHUB_TOKEN/);
  }

  const blank = await fetchGitHubProgress({ token: "   ", fetchImpl });
  assert.equal(blank.ok, false);
  if (!blank.ok) {
    assert.match(blank.error, /GITHUB_TOKEN/);
  }
});

test("GitHub fetch returns an error instead of fake data when offline or rejected", async () => {
  const offline = await fetchGitHubProgress({
    token: "test-token",
    fetchImpl: (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch,
  });
  assert.equal(offline.ok, false);
  if (!offline.ok) {
    assert.match(offline.error, /Could not reach GitHub: network down/);
  }

  const rejected = await fetchGitHubProgress({
    token: "test-token",
    fetchImpl: (async () =>
      jsonResponse({ message: "Bad credentials" }, 401)) as unknown as typeof fetch,
  });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) {
    assert.match(rejected.error, /status 401/);
  }

  const graphQlError = await fetchGitHubProgress({
    token: "test-token",
    fetchImpl: (async () =>
      jsonResponse({
        errors: [{ message: "Could not resolve to a User" }],
      })) as unknown as typeof fetch,
  });
  assert.equal(graphQlError.ok, false);
  if (!graphQlError.ok) {
    assert.match(graphQlError.error, /Could not resolve to a User/);
  }
});

test("GitHub fetch parses contributions and repositories from a valid response", async () => {
  let sentAuth = "";
  let sentBody = "";
  const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    sentAuth = headers.get("Authorization") ?? "";
    sentBody = typeof init?.body === "string" ? init.body : "";
    return jsonResponse({
      data: {
        user: {
          contributionsCollection: {
            contributionCalendar: {
              totalContributions: 19,
              weeks: [
                {
                  contributionDays: [
                    {
                      date: "2026-12-24",
                      contributionCount: 3,
                      contributionLevel: "SECOND_QUARTILE",
                    },
                    {
                      date: "2026-12-25",
                      contributionCount: 0,
                      contributionLevel: "NONE",
                    },
                  ],
                },
                {
                  contributionDays: [
                    {
                      date: "2026-12-26",
                      contributionCount: 5,
                      contributionLevel: "FOURTH_QUARTILE",
                    },
                  ],
                },
              ],
            },
          },
          repositories: {
            nodes: [
              {
                id: "repo-1",
                name: "portfolio",
                description: "Personal site",
                url: "https://github.com/example/portfolio",
                updatedAt: "2026-12-26T10:00:00Z",
                primaryLanguage: { name: "TypeScript" },
              },
              null,
            ],
          },
        },
      },
    });
  }) as unknown as typeof fetch;

  const result = await fetchGitHubProgress({
    token: "test-token",
    username: "varishsharma81106-sketch",
    fetchImpl,
  });

  assert.equal(sentAuth, "Bearer test-token");
  assert.match(sentBody, /varishsharma81106-sketch/);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.totalContributions, 19);
    assert.equal(result.data.activeDays, 2);
    assert.equal(result.data.currentStreak, 1);
    assert.equal(result.data.longestStreak, 1);
    assert.equal(result.data.totalDays, 3);
    assert.equal(result.data.weeks[0][0].level, 2);
    assert.equal(result.data.weeks[1][0].level, 4);
    assert.equal(result.data.repositories.length, 1);
    assert.equal(result.data.repositories[0].language, "TypeScript");
  }
});

test("voxel name fallback letterforms are valid and stay inside the name grid", () => {
  assert.equal(FALLBACK_SILKSCREEN_ROWS.length, 2);
  for (const rows of FALLBACK_SILKSCREEN_ROWS) {
    assert.ok(normalizeSampledRows(rows));
  }

  const blocks = buildVoxelNameBlocks(FALLBACK_SILKSCREEN_ROWS);
  assert.ok(blocks.length > 100);
  assert.ok(
    blocks.every(
      (block) =>
        block.col >= 0 &&
        block.col < VOXEL_NAME_COLS &&
        block.row >= 0 &&
        block.row < VOXEL_NAME_ROWS
    )
  );

  assert.equal(normalizeSampledRows(["#", "#", "#", "#", "#"]), null);
  assert.equal(
    normalizeSampledRows([
      "##..##...###...####...##...####..##.##",
      "##..##..##.##..##.##..##..##.....##.##",
      ".####...#####..####...##...###...#####",
      ".####...##.##..####...##.....##..##.##",
      "..##....##.##..##.##..##..####...##.##x",
    ]),
    null
  );

  // Rest is solid off-white; detached blocks and particles are orange.
  assert.equal(VOXEL_BASE_COLOR, "#ffffff");
  assert.equal(VOXEL_BREAK_COLOR, "#ff8a00");
});

test("story entries accept any photo count and keep every valid story photo", () => {
  const entries = sanitizeStoryEntries([
    {
      title: "One",
      description: "One photo",
      photos: ["/story/one.webp"],
    },
    {
      title: "Two",
      description: "Two photos",
      photos: ["/story/two-a.webp", "/story/two-b.webp"],
    },
    {
      title: "Many",
      description: "Five photos",
      photos: [
        "/story/m1.webp",
        "/story/m2.webp",
        "/story/m3.webp",
        "/story/m4.webp",
        "/story/m5.webp",
      ],
    },
    {
      title: "Mixed",
      description: "Keeps valid photos",
      photos: [
        "/story/ok.webp",
        "/story/../secret.webp",
        "https://evil.example/x.webp",
        "/story/ok.webp",
      ],
    },
    { title: "No photos", description: "Missing photos", photos: [] },
    { title: " ", description: "Missing title", photos: ["/story/one.webp"] },
  ]);

  assert.equal(entries.length, 4);
  assert.deepEqual(entries[0].photos, ["/story/one.webp"]);
  assert.equal(entries[1].photos.length, 2);
  assert.equal(entries[2].photos.length, 5);
  assert.deepEqual(entries[3].photos, ["/story/ok.webp"]);

  assert.equal(isStoryPhotoPath("/story/ok.webp"), true);
  assert.equal(isStoryPhotoPath("/story/../secret.webp"), false);
  assert.equal(isStoryPhotoPath("https://example.com/story/ok.webp"), false);
  assert.equal(isStoryPhotoPath("/other/ok.webp"), false);
});

test("configured story entries are complete and every photo exists in public/story", () => {
  const clean = sanitizeStoryEntries(STORY_ENTRIES);
  assert.equal(clean.length, STORY_ENTRIES.length);
  assert.ok(clean.length >= 1);
  for (const entry of clean) {
    assert.ok(entry.title.length > 0);
    assert.ok(entry.description.length > 0);
    assert.ok(entry.photos.length >= 1);
    for (const photo of entry.photos) {
      assert.ok(isStoryPhotoPath(photo), photo);
      const filePath = path.join(
        process.cwd(),
        "public",
        photo.replace(/^\//, "")
      );
      assert.ok(existsSync(filePath), `missing story photo file: ${photo}`);
    }
  }
});

test("more event photos accept any number of generated /story/more/ paths", () => {
  assert.equal(isMoreEventPhotoPath("/story/more/a.webp"), true);
  assert.equal(isMoreEventPhotoPath("/story/a.webp"), false);
  assert.equal(isMoreEventPhotoPath("/story/more/../a.webp"), false);
  assert.equal(isMoreEventPhotoPath("/story/more/sub/a.webp"), false);
  assert.equal(
    isMoreEventPhotoPath("https://example.com/story/more/a.webp"),
    false
  );
  assert.equal(isMoreEventPhotoPath("/story/more/.hidden.webp"), false);

  assert.deepEqual(
    sanitizeMoreEventPhotos([
      "/story/more/a.webp",
      "/story/more/a.webp",
      " /story/more/b.webp ",
      "/story/c.webp",
      "/story/more/../secret.webp",
      42,
      null,
    ]),
    ["/story/more/a.webp", "/story/more/b.webp"]
  );
  assert.deepEqual(sanitizeMoreEventPhotos([]), []);
  assert.deepEqual(
    sanitizeMoreEventPhotos(null as unknown as unknown[]),
    []
  );
});

test("configured extra event photos are valid and exist in public/story/more", () => {
  const clean = sanitizeMoreEventPhotos(MORE_EVENT_PHOTOS);
  assert.equal(clean.length, MORE_EVENT_PHOTOS.length);
  assert.equal(new Set(MORE_EVENT_PHOTOS).size, MORE_EVENT_PHOTOS.length);
  for (const photo of clean) {
    assert.ok(isMoreEventPhotoPath(photo), photo);
    const filePath = path.join(
      process.cwd(),
      "public",
      photo.replace(/^\//, "")
    );
    assert.ok(existsSync(filePath), `missing extra event photo file: ${photo}`);
  }
});

test("LeetCode submission calendar builds continuous weeks from real counts", () => {
  const utcSeconds = (date: string) =>
    String(Date.parse(`${date}T00:00:00Z`) / 1000);

  const raw = JSON.stringify({
    [utcSeconds("2024-01-01")]: 99,
    [utcSeconds("2026-12-13")]: 7,
  });

  const parsed = parseSubmissionCalendar(raw);
  assert.ok(parsed);
  assert.equal(parsed.get("2026-12-13"), 7);
  assert.equal(parseSubmissionCalendar("not json"), null);
  assert.equal(parseSubmissionCalendar(""), null);
  assert.equal(parseSubmissionCalendar("[1,2]"), null);
  assert.equal(parseSubmissionCalendar({ "1797120000": -1 }), null);
  assert.equal(parseSubmissionCalendar({ notATimestamp: 2 }), null);
  assert.equal(parseSubmissionCalendar("{}")?.size, 0);

  const calendar = buildLeetCodeCalendar(raw, "2026-12-27");
  assert.equal(calendar.error, null);
  assert.equal(calendar.weeks.length, 53);
  assert.equal(calendar.weeks[0].length, 7);
  assert.equal(calendar.weeks[0][0].date, "2025-12-28");
  assert.equal(calendar.weeks[calendar.weeks.length - 1].length, 1);
  assert.equal(
    calendar.weeks[calendar.weeks.length - 1][0].date,
    "2026-12-27"
  );

  const days = calendar.weeks.flat();
  assert.equal(days.length, 365);
  assert.ok(days.every((day) => day.date >= "2025-12-28" && day.date <= "2026-12-27"));
  assert.deepEqual(
    days.find((day) => day.date === "2026-12-13"),
    { date: "2026-12-13", count: 7, level: 4 }
  );
  assert.deepEqual(
    days.find((day) => day.date === "2026-12-27"),
    { date: "2026-12-27", count: 0, level: 0 }
  );

  // A mid-week "today" still starts on Sunday and ends today.
  const midweek = buildLeetCodeCalendar("{}", "2026-12-30");
  assert.equal(midweek.error, null);
  const midweekDays = midweek.weeks.flat();
  assert.equal(midweek.weeks.length, 53);
  assert.equal(midweek.weeks[0][0].date, "2025-12-28");
  assert.equal(midweekDays.length, 368);
  assert.equal(midweek.weeks[midweek.weeks.length - 1].length, 4);
  assert.equal(midweekDays[midweekDays.length - 1].date, "2026-12-30");

  // Counts map to four green levels (and equal counts stay bright).
  const levelled = buildLeetCodeCalendar(
    JSON.stringify({
      [utcSeconds("2026-12-20")]: 1,
      [utcSeconds("2026-12-21")]: 2,
      [utcSeconds("2026-12-22")]: 3,
      [utcSeconds("2026-12-23")]: 4,
    }),
    "2026-12-27"
  );
  assert.equal(levelled.error, null);
  const levelledDays = levelled.weeks.flat();
  assert.equal(levelledDays.find((d) => d.date === "2026-12-20")?.level, 1);
  assert.equal(levelledDays.find((d) => d.date === "2026-12-21")?.level, 2);
  assert.equal(levelledDays.find((d) => d.date === "2026-12-22")?.level, 3);
  assert.equal(levelledDays.find((d) => d.date === "2026-12-23")?.level, 4);

  const equalCounts = buildLeetCodeCalendar(
    JSON.stringify({
      [utcSeconds("2026-12-20")]: 5,
      [utcSeconds("2026-12-21")]: 5,
    }),
    "2026-12-27"
  );
  assert.ok(equalCounts.weeks.flat().filter((d) => d.count > 0).every((d) => d.level === 4));

  // Invalid payloads or dates produce an honest error, never a fake grid.
  const invalid = buildLeetCodeCalendar("{broken", "2026-12-27");
  assert.deepEqual(invalid.weeks, []);
  assert.equal(invalid.error, CALENDAR_UNAVAILABLE_MESSAGE);
  const invalidToday = buildLeetCodeCalendar("{}", "2026-02-31");
  assert.deepEqual(invalidToday.weeks, []);
  assert.equal(invalidToday.error, CALENDAR_UNAVAILABLE_MESSAGE);
});

test("LeetCode fetch reads the real submission calendar and reports errors honestly", async () => {
  let sentBody = "";
  let sentReferer = "";
  const utcSeconds = (date: string) =>
    String(Date.parse(`${date}T00:00:00Z`) / 1000);

  const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    sentBody = typeof init?.body === "string" ? init.body : "";
    sentReferer = new Headers(init?.headers).get("Referer") ?? "";
    return jsonResponse({
      data: {
        allQuestionsCount: [
          { difficulty: "All", count: 4000 },
          { difficulty: "Easy", count: 900 },
          { difficulty: "Medium", count: 2100 },
          { difficulty: "Hard", count: 1000 },
        ],
        matchedUser: {
          username: "VARISH_SHARMA_01",
          submitStatsGlobal: {
            acSubmissionNum: [
              { difficulty: "All", count: 9 },
              { difficulty: "Easy", count: 5 },
              { difficulty: "Medium", count: 3 },
              { difficulty: "Hard", count: 1 },
            ],
          },
          userCalendar: {
            streak: 2,
            submissionCalendar: JSON.stringify({
              [utcSeconds("2026-12-13")]: 7,
              [utcSeconds("2026-12-26")]: 4,
            }),
          },
        },
      },
    });
  }) as unknown as typeof fetch;

  const result = await fetchLeetCodeProgress({
    fetchImpl,
    username: "VARISH_SHARMA_01",
    today: "2026-12-27",
  });

  assert.match(sentBody, /submissionCalendar/);
  assert.match(sentBody, /VARISH_SHARMA_01/);
  assert.equal(sentReferer, "https://leetcode.com");
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.currentStreak, 2);
    assert.equal(result.data.totalSolved, 9);
    assert.equal(result.data.totalQuestions, 4000);
    // Per-difficulty counts come straight from the API response.
    assert.deepEqual(result.data.easy, { solved: 5, total: 900 });
    assert.deepEqual(result.data.medium, { solved: 3, total: 2100 });
    assert.deepEqual(result.data.hard, { solved: 1, total: 1000 });
    assert.equal(result.data.calendarError, null);
    const days = result.data.weeks.flat();
    assert.equal(days.length, 365);
    assert.equal(days.find((day) => day.date === "2026-12-13")?.count, 7);
    assert.equal(days.find((day) => day.date === "2026-12-26")?.count, 4);
    assert.equal(days.find((day) => day.date === "2026-12-27")?.count, 0);
  }

  // A broken submission calendar keeps the solved circle data but flags the calendar.
  const partial = await fetchLeetCodeProgress({
    today: "2026-12-27",
    fetchImpl: (async () =>
      jsonResponse({
        data: {
          allQuestionsCount: [{ difficulty: "All", count: 100 }],
          matchedUser: {
            username: "VARISH_SHARMA_01",
            submitStatsGlobal: {
              acSubmissionNum: [{ difficulty: "All", count: 4 }],
            },
            userCalendar: { streak: 1, submissionCalendar: "{broken" },
          },
        },
      })) as unknown as typeof fetch,
  });
  assert.equal(partial.ok, true);
  if (partial.ok) {
    assert.equal(partial.data.totalSolved, 4);
    assert.equal(partial.data.currentStreak, 1);
    // The response omitted per-difficulty entries: parsed as zeros, and the
    // "All" totals still drive the ring — nothing invented.
    assert.deepEqual(partial.data.easy, { solved: 0, total: 0 });
    assert.deepEqual(partial.data.medium, { solved: 0, total: 0 });
    assert.deepEqual(partial.data.hard, { solved: 0, total: 0 });
    assert.deepEqual(partial.data.weeks, []);
    assert.equal(partial.data.calendarError, CALENDAR_UNAVAILABLE_MESSAGE);
  }

  // Missing users, GraphQL errors, and HTTP errors never fabricate data.
  const missing = await fetchLeetCodeProgress({
    today: "2026-12-27",
    fetchImpl: (async () =>
      jsonResponse({ data: { matchedUser: null } })) as unknown as typeof fetch,
  });
  assert.equal(missing.ok, false);

  const graphQlError = await fetchLeetCodeProgress({
    today: "2026-12-27",
    fetchImpl: (async () =>
      jsonResponse({
        errors: [{ message: "LeetCode is down" }],
      })) as unknown as typeof fetch,
  });
  assert.equal(graphQlError.ok, false);
  if (!graphQlError.ok) {
    assert.match(graphQlError.error, /LeetCode is down/);
  }

  const httpError = await fetchLeetCodeProgress({
    today: "2026-12-27",
    fetchImpl: (async () => jsonResponse({}, 503)) as unknown as typeof fetch,
  });
  assert.equal(httpError.ok, false);
  if (!httpError.ok) {
    assert.match(httpError.error, /status 503/);
  }
});

test("GitHub activity tones mark commits green, recent empty days red, older empty days dark", () => {
  assert.equal(getActivityTone({ count: 3, level: 1 }, 100), 1);
  assert.equal(getActivityTone({ count: 3, level: 4 }, 100), 4);
  assert.equal(getActivityTone({ count: 2, level: 0 }, 100), 1);
  assert.equal(getActivityTone({ count: 0, level: 0 }, 0), "missed");
  assert.equal(
    getActivityTone({ count: 0, level: 0 }, MISSED_WINDOW_DAYS - 1),
    "missed"
  );
  assert.equal(
    getActivityTone({ count: 0, level: 0 }, MISSED_WINDOW_DAYS),
    "empty"
  );
  assert.equal(getActivityTone({ count: 0, level: 0 }, -1), "empty");
});
