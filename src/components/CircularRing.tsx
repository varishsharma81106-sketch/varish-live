import type { CSSProperties, ReactNode } from "react";

interface CircularRingProps {
  value: number;
  max: number;
  label: string;
  sublabel: string;
  displayValue?: ReactNode;
}

export function CircularRing({
  value,
  max,
  label,
  sublabel,
  displayValue,
}: CircularRingProps) {
  const size = 120;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const offset = circumference * (1 - ratio);

  return (
    <div
      className="relative flex h-[120px] w-[120px] shrink-0 items-center justify-center"
      role="img"
      aria-label={`${label}: ${value} ${sublabel}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#2e2e2e"
          strokeWidth={strokeWidth}
        />
        {ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#ffb800"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="ring-progress"
            style={
              {
                "--ring-circumference": circumference,
                "--ring-offset": offset,
              } as CSSProperties
            }
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-2xl font-semibold tabular-nums leading-none text-[#f2f2f2]">
          {displayValue ?? value}
        </span>
        <span className="mt-1 font-mono text-[11px] tabular-nums text-[#999999]">
          {sublabel}
        </span>
      </div>
    </div>
  );
}
