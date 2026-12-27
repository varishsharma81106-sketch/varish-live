"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "varish-linkedin-pointer-seen-v1";

/**
 * Small dismissible pointer beside the LinkedIn heading. Shown once per
 * visitor (remembered in localStorage).
 */
export function LinkedInHint() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let alreadySeen = false;
    try {
      alreadySeen = Boolean(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      // Storage can be unavailable; treat it as not seen yet.
    }
    if (alreadySeen) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) {
        return;
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, "1");
      } catch {
        // Ignore storage failures; showing the hint once is enough.
      }
      setVisible(true);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  function dismiss() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore storage failures; hiding it now is enough.
    }
    setVisible(false);
  }

  if (!visible) {
    return null;
  }

  return (
    <span className="relative inline-flex max-w-full items-center gap-1.5 rounded border border-[#ffb800] bg-[#0e0e0e] py-1 pl-2.5 pr-1 text-[11px] font-medium text-[#ffb800]">
      <span
        aria-hidden="true"
        className="absolute -left-[5px] top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-b border-l border-[#ffb800] bg-[#0e0e0e]"
      />
      <span className="relative">Connect with me on LinkedIn</span>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss LinkedIn hint"
        className="relative inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-sm leading-none text-[#ffb800] transition-colors duration-150 hover:bg-[#ffb800] hover:text-[#0e0e0e]"
      >
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
}
