export interface ActivityCellItem {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const LEVEL_COLOR: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-[#242424]",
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

function getMonthLabels(weeks: ActivityCellItem[][]): Array<{ weekIdx: number; label: string }> {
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
}: {
  weeks: ActivityCellItem[][];
  label: string;
}) {
  const monthLabels = getMonthLabels(weeks);

  return (
    <div className="space-y-2">
      <div
        className="w-full overflow-x-auto pb-1"
        role="region"
        aria-label={label}
      >
        <div className="inline-block">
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
            {weeks.map((week, weekIdx) => (
              <div key={weekIdx} className="flex flex-col gap-[3px]">
                {week.map((day) => (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.count}`}
                    className={`h-[9px] w-[9px] rounded-[2px] ${LEVEL_COLOR[day.level]}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 text-[11px] text-[#999999]">
        <span>Less</span>
        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#242424]" />
        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#14532d]" />
        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#15803d]" />
        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#16a34a]" />
        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#22c55e]" />
        <span>More</span>
      </div>
    </div>
  );
}
