/**
 * VARISH TRACKER: pure radar logic shared by the API routes, the UI and the
 * tests. No DOM, no libraries — everything here is deterministic and unit
 * tested.
 *
 * Privacy rules baked into this module:
 *  - Locations are rounded to 2 decimals (~1 km) BEFORE they are sent or
 *    stored; exact coordinates are never kept.
 *  - Check-ins expire after 6 hours.
 *  - Nothing here tracks automatically or in the background.
 */

/** A check-in goes dark after 6 hours. */
export const RADAR_EXPIRY_MS = 6 * 60 * 60 * 1000;

/** Stored/sent locations are rounded to this many decimals (~1 km). */
export const LOCATION_DECIMALS = 2;

/** Maximum length of a user-typed area name. */
export const AREA_NAME_MAX_LENGTH = 80;

/** Radius of the displayed circle, in metres (about a 1 km wide circle). */
export const RADAR_CIRCLE_RADIUS_METERS = 500;

export function roundLocationValue(
  value: number,
  decimals: number = LOCATION_DECIMALS
): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function isValidLatitude(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= -90 &&
    value <= 90
  );
}

export function isValidLongitude(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= -180 &&
    value <= 180
  );
}

/**
 * Trims, collapses whitespace and caps the area name. Returns null when
 * nothing usable is left — callers reject instead of inventing a name.
 */
export function normalizeAreaName(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const cleaned = raw
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, AREA_NAME_MAX_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

export function isRadarExpired(
  createdAtMs: number,
  now: number = Date.now()
): boolean {
  return now - createdAtMs > RADAR_EXPIRY_MS;
}

/** "just now", "5 minutes ago", "2 hours ago", "3 days ago". */
export function formatRadarAgo(
  createdAtMs: number,
  now: number = Date.now()
): string {
  const elapsedMs = Math.max(0, now - createdAtMs);
  const minutes = Math.floor(elapsedMs / 60_000);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/**
 * Closes a ring of [lng, lat] coordinates at `radiusMeters` around a centre,
 * used for the ~1 km circle drawn on the map. Small-degree approximation is
 * plenty at this scale (a few metres of error over 500 m).
 */
export function circleRing(
  lat: number,
  lng: number,
  radiusMeters: number = RADAR_CIRCLE_RADIUS_METERS,
  points = 48
): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  const latDelta = radiusMeters / 110_540;
  const lngDelta = radiusMeters / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    ring.push([
      Number((lng + Math.cos(angle) * lngDelta).toFixed(6)),
      Number((lat + Math.sin(angle) * latDelta).toFixed(6)),
    ]);
  }
  return ring;
}