import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

/**
 * maplibre-gl v6 resolves its worker URL from import.meta.url, which under
 * Turbopack points beside a chunk with no worker file ("Worker failed to
 * load"). TrackerMap therefore serves the worker statically and calls
 * maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs").
 *
 * The worker imports maplibre-gl-shared.mjs, so both are copied out of the
 * installed package — the served copies always match the installed
 * maplibre-gl version. Runs via the postinstall, predev and prebuild hooks;
 * safe to run any time. Files missing from a given maplibre-gl version are
 * skipped quietly (the tracker then degrades to its text fallback).
 */

const FILES = ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"];

async function main() {
  const sourceDir = path.resolve(
    process.cwd(),
    "node_modules",
    "maplibre-gl",
    "dist"
  );
  const targetDir = path.resolve(process.cwd(), "public", "maplibre");

  try {
    await mkdir(targetDir, { recursive: true });
  } catch (err) {
    console.warn(
      `maplibre copy skipped (cannot create ${targetDir}): ${
        err instanceof Error ? err.message : err
      }`
    );
    return;
  }

  for (const file of FILES) {
    try {
      await copyFile(path.join(sourceDir, file), path.join(targetDir, file));
      console.log(
        `Copied maplibre-gl/${file} -> ${path
          .relative(process.cwd(), path.join(targetDir, file))
          .replace(/\\/g, "/")}`
      );
    } catch (err) {
      const code =
        err instanceof Error && "code" in err ? String(err.code) : "";
      if (code === "ENOENT") {
        console.warn(`maplibre-gl/${file} not present in this version; skipped`);
      } else {
        console.warn(
          `maplibre ${file} copy skipped: ${
            err instanceof Error ? err.message : err
          }`
        );
      }
    }
  }
}

await main();