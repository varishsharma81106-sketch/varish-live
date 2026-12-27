import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import {
  clearRadarCheckins,
  createRadarCheckin,
  getRadarStatus,
} from "@/lib/db";
import {
  AREA_NAME_MAX_LENGTH,
  isValidLatitude,
  isValidLongitude,
  normalizeAreaName,
  roundLocationValue,
} from "@/lib/tracker";

/**
 * VARISH TRACKER API.
 *
 * GET    (public):  the current radar status — the latest rounded check-in
 *                   or null ("Off the radar"). Expired check-ins are deleted
 *                   server-side on read.
 * POST   (owner):   stores a check-in. The server re-validates and re-rounds
 *                   the location to 2 decimals (~1 km); exact coordinates
 *                   are never trusted or stored.
 * DELETE (owner):   clears the stored check-in.
 *
 * Owner checks happen on the server for both write routes. There is no
 * background or automatic tracking anywhere — a check-in only exists because
 * the signed-in owner explicitly created it.
 */

export async function GET() {
  const result = await getRadarStatus();

  if (!result.configured) {
    return NextResponse.json(
      { checkin: null, error: result.error },
      { status: 503 }
    );
  }
  if (result.error) {
    return NextResponse.json(
      { checkin: null, error: result.error },
      { status: 500 }
    );
  }

  return NextResponse.json({ checkin: result.data });
}

export async function POST(request: Request) {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  let body: { lat?: unknown; lng?: unknown; areaName?: unknown };
  try {
    body = (await request.json()) as {
      lat?: unknown;
      lng?: unknown;
      areaName?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Never trust the client: re-validate the range and re-round to 2 decimals
  // (~1 km) server-side before anything is stored.
  const rawLat = typeof body.lat === "number" ? body.lat : Number.NaN;
  const rawLng = typeof body.lng === "number" ? body.lng : Number.NaN;
  if (!isValidLatitude(rawLat) || !isValidLongitude(rawLng)) {
    return NextResponse.json(
      { error: "A valid location is required to check in." },
      { status: 400 }
    );
  }

  const areaName = normalizeAreaName(body.areaName);
  if (!areaName) {
    return NextResponse.json(
      { error: `Name the area (up to ${AREA_NAME_MAX_LENGTH} characters).` },
      { status: 400 }
    );
  }

  try {
    const checkin = await createRadarCheckin({
      areaName,
      lat: roundLocationValue(rawLat),
      lng: roundLocationValue(rawLng),
    });
    return NextResponse.json({ checkin }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save check-in.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  try {
    await clearRadarCheckins();
    return NextResponse.json({ cleared: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to clear the radar.",
      },
      { status: 500 }
    );
  }
}