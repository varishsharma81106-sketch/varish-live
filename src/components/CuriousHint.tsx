"use client";

import { requestCuriousMode } from "@/lib/curious";

/**
 * Small, quiet trigger for curious mode under the home-page name — plain
 * text, not a big button. (On desktop, clicking the name also opens it;
 * that lives in VoxelName.tsx.)
 */
export function CuriousHint() {
  return (
    <button
      type="button"
      onClick={requestCuriousMode}
      className="relative min-h-11 px-3 text-[11px] lowercase tracking-wide text-[#999999] transition-colors duration-150 hover:text-[#ffb800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]"
    >
      curious? press here
    </button>
  );
}