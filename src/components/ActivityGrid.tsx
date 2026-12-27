"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  MISSED_WINDOW_DAYS,
  getActivityTone,
  type ActivityTone,
} from "@/lib/streaks";

export interface ActivityCellItem {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

interface ActivityGridProps {
  weeks: ActivityCellItem[][];
  label: string;
  /** Legend heading for active days, e.g. "Commits" or "Submissions". */
  activityLabel: string;
  /** Lowercase singular noun for per-day tooltips, e.g. "commit". */
  activityName: string;
  /** Legend label for empty days, e.g. "No commits". */
  emptyLabel: string;
}

const TONE_CLASS: Record<ActivityTone, string> = {
  empty: "bg-[#242424]",
  missed: "bg-[#9b3b3b]",
  1: "bg-[#14532d]",
  2: "bg-[#15803d]",
  3: "bg-[#16a34a]",
  4: "bg-[#22c55e]",
};

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function getMonthLabels(
  weeks: ActivityCellItem[][]
): Array<{ weekIdx: number; label: string }> {
  const labels: Array<{ weekIdx: number; label: string }> = [];
  let prevMonth = "";

  for (let i = 0; i < weeks.length; i += 1) {
    const firstDay = weeks[i]?.[0];
    if (!firstDay) continue;
    const monthKey = firstDay.date.slice(0, 7);
    if (monthKey === prevMonth) continue;

    // Avoid crowding week 0 if the next month starts in 1-2 weeks
    if (i === 0) {
      const twoWeeksLaterMonth = weeks[i + 2]?.[0]?.date.slice(0, 7);
      if (twoWeeksLaterMonth && twoWeeksLaterMonth !== monthKey) {
        prevMonth = monthKey;
        continue;
      }
    }

    const monthNumber = Number(firstDay.date.slice(5, 7));
    const label = MONTH_NAMES[monthNumber - 1];
    if (label) {
      labels.push({ weekIdx: i, label });
    }
    prevMonth = monthKey;
  }

  return labels;
}

export function ActivityGrid({
  weeks,
  label,
  activityLabel,
  activityName,
  emptyLabel,
}: ActivityGridProps) {
  const monthLabels = getMonthLabels(weeks);
  const [inView, setInView] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const totalDays = weeks.reduce((sum, week) => sum + week.length, 0);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setInView(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const weekOffsets = weeks.map((_, weekIndex) =>
    weeks
      .slice(0, weekIndex)
      .reduce((sum, week) => sum + week.length, 0)
  );
  const renderedWeeks = weeks.map((week, weekIndex) =>
    week.map((day, dayIndex) => {
      const cellIndex = weekOffsets[weekIndex] + dayIndex;
      const daysFromEnd = totalDays - 1 - cellIndex;
      return {
        day,
        cellIndex,
        tone: getActivityTone(day, daysFromEnd),
        daysFromEnd,
      };
    })
  );

  return (
    <div ref={rootRef} className="min-w-0 space-y-2">
      <div
        className="activity-scroll w-full overflow-x-auto pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        <div
          className={`activity-grid inline-block ${
            inView ? "is-in" : ""
          }`}
        >
          <div className="relative mb-1.5 h-3.5 text-[10px] font-mono text-[#999999]">
            {monthLabels.map((item) => (
              <span
                key={`${item.weekIdx}-${item.label}`}
                style={{ left: `${item.weekIdx * 12}px` }}
                className="absolute top-0 whitespace-nowrap leading-none"
              >
                {item.label}
              </span>
            ))}
          </div>

          <div className="inline-flex gap-[3px]">
            {renderedWeeks.map((week, weekIdx) => (
              <div key={weekIdx} className="flex flex-col gap-[3px]">
                {week.map(({ day, cellIndex, tone, daysFromEnd }) => (
                  <div
                    key={day.date}
                    title={
                      day.count > 0
                        ? `${day.date}: ${day.count} ${activityName}${
                            day.count === 1 ? "" : "s"
                          }`
                        : `${day.date}: no ${activityName}s${
                            tone === "missed" &&
                            daysFromEnd < MISSED_WINDOW_DAYS
                              ? " (missed day)"
                              : ""
                          }`
                    }
                    style={{ "--cell-index": cellIndex } as CSSProperties}
                    className={`activity-cell h-[9px] w-[9px] rounded-[2px] ${TONE_CLASS[tone]}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label={`${activityLabel} legend`}
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[#999999] sm:justify-end"
      >
        <span className="inline-flex items-center gap-1">
          <span>{activityLabel}</span>
          <span className="ml-0.5">Less</span>
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#14532d]" />
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#15803d]" />
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#16a34a]" />
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#22c55e]" />
          <span>More</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#9b3b3b]" />
          <span>Missed (last 30 days)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#242424]" />
          <span>{emptyLabel}</span>
        </span>
      </div>
    </div>
  );
}
