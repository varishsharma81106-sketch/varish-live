"use client";

import { requestCuriousMode } from "@/lib/curious";

/**
 * Quiet "curious? click here" trigger under the name: crisp white Silkscreen
 * pixel text (much smaller than the name), a thin underline that turns lime
 * green on hover, and a small lime square that blinks slowly beside it.
 * Styled as plain text — not a button — with no glow. The square stays
 * still under prefers-reduced-motion (CSS in globals.css).
 */
export function CuriousHint() {
  return (
    <button
      type="button"
      onClick={requestCuriousMode}
      className="group inline-flex min-h-11 items-center gap-2 bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#32cd32]"
    >
      <span
        aria-hidden="true"
        className="curious-blink-square h-2 w-2 shrink-0 bg-[#32cd32]"
      />
      <span className="font-pixel text-[10px] leading-none text-white underline decoration-1 underline-offset-4 transition-colors duration-150 group-hover:decoration-[#32cd32] sm:text-xs">
        curious? click here
      </span>
    </button>
  );
}