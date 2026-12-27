"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { circleRing } from "@/lib/tracker";

/**
 * The radar map: MapLibre GL JS with free OpenFreeMap tiles (no API key),
 * rendered in black/white/grey via a CSS filter. Shows the ~1 km circle
 * around the rounded check-in location, a pulsing lime blip and a rotating
 * radar sweep (CSS animations; still under reduced motion, paused off screen
 * via the section's `is-paused` class).
 *
 * Privacy: it only ever receives the location ALREADY rounded to 2 decimals.
 * Page scrolling is never trapped on phones: the map container uses
 * `touch-action: pan-y` (single finger scrolls the page, two fingers pan and
 * zoom the map) and wheel zoom is disabled.
 *
 * If the map cannot load (no WebGL, tiles unreachable, timeout), `onError`
 * fires and the caller falls back to showing the area name as text.
 */

const OPENFREEMAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const RADAR_RADIUS_METERS = 500; // ~1 km wide circle
const MAP_LOAD_TIMEOUT_MS = 12_000;

interface TrackerMapProps {
  lat: number;
  lng: number;
  /** Show the sweep + blip marker (the check-in preview can skip them). */
  showRadar?: boolean;
  onError?: () => void;
  className?: string;
}

export function TrackerMap({
  lat,
  lng,
  showRadar = true,
  onError,
  className = "",
}: TrackerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let disposed = false;
    let loaded = false;
    let map: maplibregl.Map | null = null;

    const fail = () => {
      if (!disposed) {
        onErrorRef.current?.();
      }
    };

    // maplibre-gl v6 derives the worker URL from import.meta.url, which under
    // Turbopack points beside a chunk with no worker file ("Worker failed to
    // load"). Serve the worker statically instead — scripts/copy-maplibre-
    // worker.mjs copies it from the installed package on every install.
    maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

    try {
      map = new maplibregl.Map({
        container,
        style: OPENFREEMAP_STYLE,
        center: [lng, lat],
        zoom: 13,
        interactive: true,
        // Attribution stays visible: MapLibre enables it by default and
        // OpenFreeMap/OSM require it, so nothing here disables it.
        // Never trap page scrolling: wheel zoom off, drag pan on.
        scrollZoom: false,
        dragPan: true,
        dragRotate: false,
        pitchWithRotate: false,
        // Two-finger pan/zoom stays available on touch.
        touchZoomRotate: true,
        keyboard: false,
      });
    } catch {
      // No WebGL or similar: fall back to the text view.
      fail();
      return;
    }

    const timeout = window.setTimeout(() => {
      if (!loaded) {
        fail();
      }
    }, MAP_LOAD_TIMEOUT_MS);

    map.on("load", () => {
      loaded = true;
      window.clearTimeout(timeout);
      if (disposed || !map) {
        return;
      }
      try {
        // The ~1 km circle around the rounded location.
        const ring = circleRing(lat, lng, RADAR_RADIUS_METERS);
        map.addSource("radar-circle", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: { type: "Polygon", coordinates: [ring] },
          },
        });
        map.addLayer({
          id: "radar-circle-fill",
          type: "fill",
          source: "radar-circle",
          paint: { "fill-color": "#32cd32", "fill-opacity": 0.1 },
        });
        map.addLayer({
          id: "radar-circle-outline",
          type: "line",
          source: "radar-circle",
          paint: {
            "line-color": "#32cd32",
            "line-opacity": 0.4,
            "line-width": 1.5,
          },
        });

        if (showRadar) {
          // One blinking blip with the rotating sweep around it.
          const blip = document.createElement("div");
          blip.className = "tracker-blip-anchor";
          const sweep = document.createElement("span");
          sweep.className = "tracker-sweep";
          sweep.setAttribute("aria-hidden", "true");
          const pulse = document.createElement("span");
          pulse.className = "tracker-blip-pulse";
          pulse.setAttribute("aria-hidden", "true");
          const dot = document.createElement("span");
          dot.className = "tracker-blip";
          dot.setAttribute("aria-hidden", "true");
          blip.append(sweep, pulse, dot);

          new maplibregl.Marker({ element: blip, anchor: "center" })
            .setLngLat([lng, lat])
            .addTo(map);
        }
      } catch {
        fail();
      }
    });

    map.on("error", () => {
      // Before the style loads, any error means the map will not work —
      // fall back to text. After loading, keep whatever rendered.
      if (!loaded) {
        fail();
      }
    });

    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      if (map) {
        try {
          map.remove();
        } catch {
          // The container may already be gone; nothing else to clean up.
        }
      }
    };
  }, [lat, lng, showRadar]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`tracker-map ${className}`}
    />
  );
}