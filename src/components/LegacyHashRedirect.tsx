"use client";

import { useEffect } from "react";
import { getLegacyHashRedirect } from "@/lib/legacyLinks";

/**
 * Keeps old bookmarks such as `/#leetcode` working after the site was split
 * into separate pages. Renders nothing.
 */
export function LegacyHashRedirect() {
  useEffect(() => {
    function redirectLegacyHash() {
      const target = getLegacyHashRedirect(window.location.hash);
      if (target) {
        window.location.replace(target);
      }
    }

    redirectLegacyHash();
    window.addEventListener("hashchange", redirectLegacyHash);
    return () => window.removeEventListener("hashchange", redirectLegacyHash);
  }, []);

  return null;
}
