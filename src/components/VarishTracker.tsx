"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AREA_NAME_MAX_LENGTH,
  formatRadarAgo,
  roundLocationValue,
} from "@/lib/tracker";

/**
 * VARISH TRACKER: an original radar-style check-in board for /feed.
 *
 * - Public: shows "Varish was last seen in <area>" + how long ago, with the
 *   map, or "Off the radar" when there is no fresh check-in (6 h expiry).
 * - Owner only (server-verified on every write): "Check in" asks the browser
 *   for location permission, then a panel shows the spot on a map and lets
 *   the owner confirm or edit the area name. Locations are rounded to 2
 *   decimals (~1 km) before they are sent; exact coordinates are never
 *   stored. "Clear" removes the stored check-in.
 * - No background or automatic tracking anywhere, and no phone number.
 * - The map (MapLibre GL + free OpenFreeMap tiles) loads only when this
 *   section scrolls into view; if it fails, the area name shows as text.
 * - Radar animations pause while the section is off screen and stop under
 *   prefers-reduced-motion.
 */

const TrackerMap = dynamic(
  () =>
    import("@/components/TrackerMap").then((module) => ({
      default: module.TrackerMap,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full animate-pulse bg-[#1a1a1a]" />
    ),
  }
);

interface RadarCheckin {
  areaName: string;
  lat: number;
  lng: number;
  createdAt: string;
}

type RadarState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "off" }
  | { kind: "seen"; checkin: RadarCheckin };

interface VarishTrackerProps {
  isOwner: boolean;
}

export function VarishTracker({ isOwner }: VarishTrackerProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [state, setState] = useState<RadarState>({ kind: "loading" });
  const [inView, setInView] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Owner check-in flow.
  const [flow, setFlow] = useState<"idle" | "locating" | "confirm">("idle");
  const [pending, setPending] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [areaName, setAreaName] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/tracker", { cache: "no-store" });
      const json = (await response.json()) as {
        checkin?: RadarCheckin | null;
        error?: string;
      };
      if (!response.ok) {
        setState({
          kind: "error",
          message: json.error ?? "Radar is unreachable right now.",
        });
        return;
      }
      if (json.checkin) {
        setMapFailed(false);
        setState({ kind: "seen", checkin: json.checkin });
      } else {
        setState({ kind: "off" });
      }
    } catch {
      setState({ kind: "error", message: "Radar is unreachable right now." });
    }
  }, []);

  useEffect(() => {
    // Deferred so no setState runs synchronously inside the effect body.
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  // Track visibility: lazy-loads the map, pauses radar animations off
  // screen, and keeps the "ago" text fresh while visible.
  useEffect(() => {
    const element = sectionRef.current;
    if (!element) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setInView(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.1 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) {
      return;
    }
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [inView]);

  const startCheckIn = useCallback(() => {
    setActionError(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setActionError("This browser cannot share a location.");
      return;
    }
    setFlow("locating");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Round to ~1 km right here: exact coordinates never leave the
        // browser (the server rounds again regardless).
        setPending({
          lat: roundLocationValue(position.coords.latitude),
          lng: roundLocationValue(position.coords.longitude),
        });
        setAreaName("");
        setFlow("confirm");
      },
      (error) => {
        setFlow("idle");
        setActionError(
          error.code === error.PERMISSION_DENIED
            ? "Location permission is needed to check in. Allow it for this site and try again."
            : "Could not get your location. Try again."
        );
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 120_000 }
    );
  }, []);

  const confirmCheckIn = useCallback(async () => {
    if (!pending || submitting) {
      return;
    }
    const area = areaName.trim();
    if (!area) {
      setActionError("Name the area (city or neighbourhood).");
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      const response = await fetch("/api/tracker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: pending.lat,
          lng: pending.lng,
          areaName: area,
        }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        setActionError(json.error ?? "Check-in failed. Try again.");
        return;
      }
      setPending(null);
      setAreaName("");
      setFlow("idle");
      await refresh();
    } catch {
      setActionError("Check-in failed. Try again.");
    } finally {
      setSubmitting(false);
    }
  }, [pending, submitting, areaName, refresh]);

  const cancelCheckIn = useCallback(() => {
    setPending(null);
    setAreaName("");
    setFlow("idle");
    setActionError(null);
  }, []);

  const clearRadar = useCallback(async () => {
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      const response = await fetch("/api/tracker", { method: "DELETE" });
      if (!response.ok) {
        const json = (await response.json()) as { error?: string };
        setActionError(json.error ?? "Could not clear the radar.");
        return;
      }
      await refresh();
    } catch {
      setActionError("Could not clear the radar.");
    } finally {
      setSubmitting(false);
    }
  }, [submitting, refresh]);

  const agoText =
    state.kind === "seen"
      ? formatRadarAgo(new Date(state.checkin.createdAt).getTime(), now)
      : "";

  const confirmPanel =
    flow === "confirm" && pending ? (
      <div className="space-y-3 rounded border border-[#ffb800]/40 bg-[#0e0e0e] p-3">
        <p className="text-xs leading-5 text-[#999999]">
          This is where you are — saved rounded to ~1 km, never the exact
          spot. Name the area:
        </p>
        {!mapFailed && inView && (
          <div className="h-44 w-full overflow-hidden rounded border border-[#2e2e2e]">
            <TrackerMap
              lat={pending.lat}
              lng={pending.lng}
              showRadar={false}
              className="h-full w-full"
              onError={() => setMapFailed(true)}
            />
          </div>
        )}
        <input
          value={areaName}
          onChange={(event) => setAreaName(event.target.value)}
          maxLength={AREA_NAME_MAX_LENGTH}
          placeholder="City or neighbourhood"
          aria-label="Area name"
          className="w-full rounded border border-[#2e2e2e] bg-[#1a1a1a] px-3 py-2 text-sm text-[#f2f2f2] outline-none placeholder:text-[#999999] focus:border-[#ffb800]"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={confirmCheckIn}
            disabled={submitting || areaName.trim().length === 0}
            className="inline-flex min-h-11 items-center justify-center rounded bg-[#ffb800] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Confirm check-in"}
          </button>
          <button
            type="button"
            onClick={cancelCheckIn}
            disabled={submitting}
            className="inline-flex min-h-11 items-center justify-center rounded border border-[#2e2e2e] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#999999] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    ) : null;

  return (
    <section
      ref={sectionRef}
      id="tracker"
      aria-labelledby="tracker-heading"
      className={`tracker-section relative mt-6 scroll-mt-6 rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:mt-8 sm:p-6 ${
        inView ? "" : "is-paused"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2e2e] pb-3">
        <h2
          id="tracker-heading"
          className="font-mono text-xs font-medium uppercase tracking-wider text-[#ffb800]"
        >
          Varish Tracker
        </h2>
        {isOwner && state.kind === "seen" && flow !== "confirm" && (
          <button
            type="button"
            onClick={clearRadar}
            disabled={submitting}
            className="inline-flex min-h-9 items-center justify-center rounded border border-[#2e2e2e] px-3 py-1.5 font-mono text-[11px] text-[#999999] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear
          </button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {state.kind === "loading" && (
          <p className="text-xs text-[#999999]">Loading radar…</p>
        )}

        {state.kind === "error" && (
          <p role="status" className="text-xs leading-5 text-[#ffb800]">
            {state.message}
          </p>
        )}

        {state.kind === "off" && (
          <div className="space-y-3">
            <div className="relative flex h-32 items-center justify-center overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e] sm:h-36">
              <span
                aria-hidden="true"
                className="absolute h-16 w-16 rounded-full border border-[#2e2e2e]"
              />
              <span
                aria-hidden="true"
                className="absolute h-28 w-28 rounded-full border border-[#2e2e2e]"
              />
              <p className="relative font-mono text-sm text-[#999999]">
                Off the radar
              </p>
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={startCheckIn}
                disabled={flow === "locating"}
                className="inline-flex min-h-11 items-center justify-center rounded bg-[#ffb800] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {flow === "locating" ? "Asking for location…" : "Check in"}
              </button>
            )}
          </div>
        )}

        {state.kind === "seen" && (
          <div className="space-y-3">
            {mapFailed ? (
              <p className="rounded border border-[#2e2e2e] bg-[#0e0e0e] p-4 text-sm text-[#f2f2f2]">
                {state.checkin.areaName}
              </p>
            ) : inView ? (
              <div className="h-64 w-full overflow-hidden rounded border border-[#2e2e2e] sm:h-72">
                <TrackerMap
                  lat={state.checkin.lat}
                  lng={state.checkin.lng}
                  className="h-full w-full"
                  onError={() => setMapFailed(true)}
                />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="h-64 w-full rounded border border-[#2e2e2e] bg-[#0e0e0e] sm:h-72"
              />
            )}

            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-sm text-[#f2f2f2]">
                Varish was last seen in{" "}
                <strong className="font-semibold text-[#ffb800]">
                  {state.checkin.areaName}
                </strong>
              </p>
              <p className="font-mono text-xs text-[#999999]">{agoText}</p>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={startCheckIn}
                disabled={flow !== "idle"}
                className="inline-flex min-h-11 items-center justify-center rounded bg-[#ffb800] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#0e0e0e] transition-colors duration-150 hover:bg-[#e5a600] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {flow === "locating" ? "Asking for location…" : "Check in again"}
              </button>
            )}
          </div>
        )}

        {/* Always-visible privacy line, in every radar state. */}
        <p className="text-[11px] leading-5 text-[#999999]">
          Check-ins expire after 6 hours. No background tracking.
        </p>

        {actionError && (
          <p role="alert" className="text-xs leading-5 text-[#ffb800]">
            {actionError}
          </p>
        )}

        {confirmPanel}
      </div>
    </section>
  );
}