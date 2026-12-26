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

export function ActivityGrid({
  weeks,
  label,
}: {
  weeks: ActivityCellItem[][];
  label: string;
}) {
  return (
    <div className="space-y-2">
      <div
        className="w-full overflow-x-auto pb-2"
        role="region"
        aria-label={label}
      >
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

      <div className="flex items-center justify-end gap-1.5 text-xs text-[#999999]">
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
