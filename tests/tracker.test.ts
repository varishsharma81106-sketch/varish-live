import assert from "node:assert/strict";
import test from "node:test";
import {
  AREA_NAME_MAX_LENGTH,
  RADAR_CIRCLE_RADIUS_METERS,
  RADAR_EXPIRY_MS,
  circleRing,
  formatRadarAgo,
  isRadarExpired,
  isValidLatitude,
  isValidLongitude,
  normalizeAreaName,
  roundLocationValue,
} from "../src/lib/tracker.ts";

test("locations round to 2 decimals (~1 km) and stay in range", () => {
  assert.equal(roundLocationValue(30.73394), 30.73);
  assert.equal(roundLocationValue(77.21945), 77.22);
  assert.equal(roundLocationValue(121.00499), 121);
  assert.equal(roundLocationValue(-30.734), -30.73);
  assert.equal(roundLocationValue(0.001), 0);
  // Rounding never pushes a valid coordinate out of its range.
  assert.ok(isValidLatitude(roundLocationValue(89.999)));
  assert.ok(isValidLongitude(roundLocationValue(-179.999)));
});

test("coordinate validation accepts only finite in-range numbers", () => {
  assert.equal(isValidLatitude(30.73), true);
  assert.equal(isValidLatitude(90), true);
  assert.equal(isValidLatitude(-90), true);
  assert.equal(isValidLatitude(90.01), false);
  assert.equal(isValidLatitude(-90.01), false);
  assert.equal(isValidLatitude(Number.NaN), false);
  assert.equal(isValidLatitude(Number.POSITIVE_INFINITY), false);
  assert.equal(isValidLatitude("30.73"), false);
  assert.equal(isValidLongitude(180), true);
  assert.equal(isValidLongitude(180.1), false);
  assert.equal(isValidLongitude(null), false);
});

test("area names are trimmed, collapsed and capped, never invented", () => {
  assert.equal(normalizeAreaName("  Chandigarh  "), "Chandigarh");
  assert.equal(normalizeAreaName("Sector   17 A"), "Sector 17 A");
  assert.equal(normalizeAreaName("   "), null);
  assert.equal(normalizeAreaName(""), null);
  assert.equal(normalizeAreaName(null), null);
  assert.equal(normalizeAreaName(42), null);
  const long = "x".repeat(AREA_NAME_MAX_LENGTH + 25);
  assert.equal(normalizeAreaName(long)?.length, AREA_NAME_MAX_LENGTH);
});

test("radar expires after exactly 6 hours", () => {
  const created = Date.parse("2026-12-27T10:00:00Z");
  assert.equal(isRadarExpired(created, created + RADAR_EXPIRY_MS - 1), false);
  assert.equal(isRadarExpired(created, created + RADAR_EXPIRY_MS), false);
  assert.equal(isRadarExpired(created, created + RADAR_EXPIRY_MS + 1), true);
  assert.equal(RADAR_EXPIRY_MS, 6 * 60 * 60 * 1000);
});

test("ago text uses real elapsed time", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  assert.equal(formatRadarAgo(now - 30_000, now), "just now");
  assert.equal(formatRadarAgo(now - 60_000, now), "1 minute ago");
  assert.equal(formatRadarAgo(now - 5 * 60_000, now), "5 minutes ago");
  assert.equal(formatRadarAgo(now - 2 * 3_600_000, now), "2 hours ago");
  assert.equal(formatRadarAgo(now - 3 * 86_400_000, now), "3 days ago");
  // Future timestamps (clock skew) never go negative.
  assert.equal(formatRadarAgo(now + 60_000, now), "just now");
});

test("the ~1 km circle ring closes and keeps a ~500 m radius", () => {
  const centerLat = 30.73;
  const centerLng = 76.78;
  const ring = circleRing(centerLat, centerLng, RADAR_CIRCLE_RADIUS_METERS);
  assert.equal(ring.length, 49);
  // Closed ring: first point equals last.
  assert.deepEqual(ring[0], ring[ring.length - 1]);
  // Every point sits at roughly the radius from the centre.
  for (const [lng, lat] of ring) {
    const dxMeters = (lng - centerLng) * 111_320 * Math.cos((centerLat * Math.PI) / 180);
    const dyMeters = (lat - centerLat) * 110_540;
    const distance = Math.hypot(dxMeters, dyMeters);
    assert.ok(
      Math.abs(distance - RADAR_CIRCLE_RADIUS_METERS) < 5,
      `ring point ${lat}, ${lng} was ${distance}m from centre`
    );
  }
});