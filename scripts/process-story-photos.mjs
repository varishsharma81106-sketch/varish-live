import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const SUPPORTED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const SAFE_BASENAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const DEFAULT_MAX_DIMENSION = 1600;
/** Small variants for the sliding strip behind "About Me" (keeps traffic low). */
const DEFAULT_THUMB_MAX_DIMENSION = 480;
const DEFAULT_INPUT_DIR = path.resolve(process.cwd(), "story-originals");
const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), "public", "story");
const DEFAULT_THUMB_OUTPUT_DIR = path.resolve(
  process.cwd(),
  "public",
  "story",
  "thumb"
);
const DEFAULT_THUMB_MORE_OUTPUT_DIR = path.resolve(
  process.cwd(),
  "public",
  "story",
  "thumb",
  "more"
);
const DEFAULT_THUMB_ABOUT_OUTPUT_DIR = path.resolve(
  process.cwd(),
  "public",
  "story",
  "thumb",
  "about"
);
const DEFAULT_MORE_INPUT_DIR = path.resolve(process.cwd(), "story-originals", "more");
const DEFAULT_MORE_OUTPUT_DIR = path.resolve(process.cwd(), "public", "story", "more");
const DEFAULT_MORE_MANIFEST_PATH = path.resolve(
  process.cwd(),
  "src",
  "content",
  "moreEvents.ts"
);
const DEFAULT_ABOUT_INPUT_DIR = path.resolve(
  process.cwd(),
  "story-originals",
  "about"
);
const DEFAULT_ABOUT_OUTPUT_DIR = path.resolve(
  process.cwd(),
  "public",
  "story",
  "about"
);
const DEFAULT_ABOUT_MANIFEST_PATH = path.resolve(
  process.cwd(),
  "src",
  "content",
  "aboutPhotos.ts"
);

/**
 * Safe names like "event1-1" are kept as-is. Names with spaces, parentheses,
 * etc. (for example WhatsApp exports) are turned into URL-safe slugs so they
 * can be used in `src` paths and generated manifests.
 */
export function getStoryOutputName(file) {
  const base = path.basename(file, path.extname(file));
  if (SAFE_BASENAME_PATTERN.test(base) && !base.includes("..")) {
    return `${base}.webp`;
  }
  const slug = base
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "photo"}.webp`;
}

/**
 * Resizes every JPG/PNG/WebP in `inputDir` to fit inside `maxDimension` and
 * writes EXIF/GPS-free WebP files to `outputDir`. `.rotate()` applies the EXIF
 * orientation before resizing, so sideways phone photos come out upright.
 */
export async function processStoryPhotos({
  inputDir = DEFAULT_INPUT_DIR,
  outputDir = DEFAULT_OUTPUT_DIR,
  maxDimension = DEFAULT_MAX_DIMENSION,
  publicPathPrefix = "/story/",
  thumbnailOutputDir = null,
  thumbnailMaxDimension = DEFAULT_THUMB_MAX_DIMENSION,
  thumbnailPublicPathPrefix = null,
} = {}) {
  let entries;
  try {
    entries = await readdir(inputDir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return { inputMissing: true, outputs: [], skipped: [] };
    }
    throw err;
  }

  const prefix = publicPathPrefix.endsWith("/")
    ? publicPathPrefix
    : `${publicPathPrefix}/`;

  const files = [];
  const skipped = [];
  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }
    const extension = path.extname(entry.name).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) {
      skipped.push(entry.name);
      continue;
    }
    files.push(entry.name);
  }
  files.sort((a, b) => a.localeCompare(b));

  const outputSources = new Map();
  for (const file of files) {
    const outputName = getStoryOutputName(file);
    if (outputSources.has(outputName)) {
      throw new Error(
        `Story photos "${outputSources.get(outputName)}" and "${file}" would both write "${outputName}". Rename one of them.`
      );
    }
    outputSources.set(outputName, file);
  }

  if (files.length > 0) {
    await mkdir(outputDir, { recursive: true });
    if (thumbnailOutputDir) {
      await mkdir(thumbnailOutputDir, { recursive: true });
    }
  }

  const thumbPrefix =
    thumbnailPublicPathPrefix ??
    (thumbnailOutputDir ? `${prefix}thumb/` : "");

  const outputs = [];
  for (const file of files) {
    const inputPath = path.join(inputDir, file);
    const outputName = getStoryOutputName(file);
    const outputPath = path.join(outputDir, outputName);

    // `.rotate()` bakes EXIF orientation into the pixels, and sharp drops all
    // other metadata unless `.withMetadata()` is called, so EXIF/GPS is gone.
    const info = await sharp(inputPath, { failOn: "error" })
      .rotate()
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82, effort: 4 })
      .toFile(outputPath);

    let thumbnail = null;
    if (thumbnailOutputDir) {
      // Small strip variant: same pipeline (orientation + metadata stripped),
      // just capped at thumbnailMaxDimension with a lighter quality.
      const thumbInfo = await sharp(inputPath, { failOn: "error" })
        .rotate()
        .resize({
          width: thumbnailMaxDimension,
          height: thumbnailMaxDimension,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 72, effort: 4 })
        .toFile(path.join(thumbnailOutputDir, outputName));
      thumbnail = {
        filename: outputName,
        publicPath: `${thumbPrefix}${outputName}`,
        width: thumbInfo.width,
        height: thumbInfo.height,
      };
    }

    outputs.push({
      input: file,
      filename: outputName,
      publicPath: `${prefix}${outputName}`,
      width: info.width,
      height: info.height,
      thumbnail,
    });
  }

  return { inputMissing: false, outputs, skipped };
}

async function writePhotoManifest(
  manifestPath,
  exportName,
  publicPaths,
  headerLines
) {
  const sorted = [...publicPaths].sort((a, b) => a.localeCompare(b));
  await mkdir(path.dirname(manifestPath), { recursive: true });
  const lines = [
    ...headerLines,
    "",
    `export const ${exportName}: string[] = [`,
    ...sorted.map((publicPath) => `  ${JSON.stringify(publicPath)},`),
    "];",
    "",
  ];
  await writeFile(manifestPath, lines.join("\n"), "utf8");
  return sorted;
}

/**
 * Writes the generated list of extra event photo paths used by the home page
 * "MORE FROM MY EVENTS" gallery. Always rewritten (even when empty) so removing
 * the last photo hides the gallery.
 */
export async function writeMoreEventsManifest(manifestPath, publicPaths) {
  return writePhotoManifest(manifestPath, "MORE_EVENT_PHOTOS", publicPaths, [
    "// Generated by `npm run story:photos` from photos in story-originals/more/.",
    "// Do not edit by hand: add/remove photos there and re-run the script.",
  ]);
}

/**
 * Writes the generated list of photos for the sliding strip behind the
 * "About Me" heading. When empty, the site falls back to the story photos.
 */
export async function writeAboutPhotosManifest(manifestPath, publicPaths) {
  return writePhotoManifest(manifestPath, "ABOUT_STRIP_PHOTOS", publicPaths, [
    "// Generated by `npm run story:photos` from photos in story-originals/about/.",
    "// Do not edit by hand: add/remove photos there and re-run the script.",
    '// When this list is empty, the "About Me" strip falls back to the story photos.',
  ]);
}

async function syncGeneratedFolder({
  inputDir,
  outputDir,
  manifestPath,
  publicPathPrefix,
  maxDimension,
  writeManifest,
  thumbnailOutputDir = null,
  thumbnailPublicPathPrefix = null,
}) {
  let exists = true;
  try {
    await readdir(inputDir);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      exists = false;
    } else {
      throw err;
    }
  }

  if (!exists) {
    return {
      inputMissing: true,
      outputs: [],
      skipped: [],
      pruned: [],
      manifestPaths: null,
    };
  }

  const result = await processStoryPhotos({
    inputDir,
    outputDir,
    maxDimension,
    publicPathPrefix,
    thumbnailOutputDir,
    thumbnailPublicPathPrefix,
  });

  const keep = new Set(result.outputs.map((output) => output.filename));
  const prunedNames = new Set();
  for (const dir of [outputDir, thumbnailOutputDir]) {
    if (!dir) {
      continue;
    }
    try {
      const existing = await readdir(dir, { withFileTypes: true });
      for (const entry of existing) {
        if (
          entry.isFile() &&
          entry.name.toLowerCase().endsWith(".webp") &&
          !keep.has(entry.name)
        ) {
          await unlink(path.join(dir, entry.name));
          prunedNames.add(entry.name);
        }
      }
    } catch (err) {
      if (!err || err.code !== "ENOENT") {
        throw err;
      }
    }
  }
  const pruned = [...prunedNames];

  const manifestPaths = await writeManifest(
    manifestPath,
    result.outputs.map((output) => output.publicPath)
  );

  return {
    inputMissing: false,
    outputs: result.outputs,
    skipped: result.skipped,
    pruned,
    manifestPaths,
  };
}

/**
 * Processes `story-originals/more/` into `public/story/more/`, removes stale
 * generated WebP files for photos that no longer exist, and refreshes the
 * generated gallery manifest. If the `more/` folder itself is missing (for
 * example on a fresh clone without originals), nothing is touched.
 */
export async function syncMoreEventPhotos({
  inputDir = DEFAULT_MORE_INPUT_DIR,
  outputDir = DEFAULT_MORE_OUTPUT_DIR,
  manifestPath = DEFAULT_MORE_MANIFEST_PATH,
  maxDimension = DEFAULT_MAX_DIMENSION,
  thumbnailOutputDir = null,
  thumbnailPublicPathPrefix = null,
} = {}) {
  return syncGeneratedFolder({
    inputDir,
    outputDir,
    manifestPath,
    maxDimension,
    publicPathPrefix: "/story/more/",
    writeManifest: writeMoreEventsManifest,
    thumbnailOutputDir,
    thumbnailPublicPathPrefix,
  });
}

/**
 * Processes `story-originals/about/` into `public/story/about/` for the strip
 * behind the "About Me" heading, pruning stale outputs and refreshing the
 * generated manifest. When the folder is empty the manifest becomes empty and
 * the site falls back to the story photos. If the folder is missing, nothing
 * is touched.
 */
export async function syncAboutStripPhotos({
  inputDir = DEFAULT_ABOUT_INPUT_DIR,
  outputDir = DEFAULT_ABOUT_OUTPUT_DIR,
  manifestPath = DEFAULT_ABOUT_MANIFEST_PATH,
  maxDimension = DEFAULT_MAX_DIMENSION,
  thumbnailOutputDir = null,
  thumbnailPublicPathPrefix = null,
} = {}) {
  return syncGeneratedFolder({
    inputDir,
    outputDir,
    manifestPath,
    maxDimension,
    publicPathPrefix: "/story/about/",
    writeManifest: writeAboutPhotosManifest,
    thumbnailOutputDir,
    thumbnailPublicPathPrefix,
  });
}

async function main() {
  const result = await processStoryPhotos({
    thumbnailOutputDir: DEFAULT_THUMB_OUTPUT_DIR,
    thumbnailPublicPathPrefix: "/story/thumb/",
  });

  if (result.inputMissing) {
    console.log(
      "No story-originals/ folder found. Create it, add original JPG/PNG/WebP photos, then run `npm run story:photos` again."
    );
    return;
  }

  if (result.outputs.length === 0) {
    console.log("No JPG, PNG or WebP photos found in story-originals/.");
  } else {
    console.log(
      `Processed ${result.outputs.length} story photo${
        result.outputs.length === 1 ? "" : "s"
      } into public/story/ (resized, EXIF/GPS stripped, EXIF orientation applied):`
    );
    for (const output of result.outputs) {
      console.log(
        `  ${output.input} -> public/story/${output.filename} (${output.width}x${output.height})  use: ${output.publicPath}`
      );
    }
    const thumbCount = result.outputs.filter(
      (output) => output.thumbnail
    ).length;
    if (thumbCount > 0) {
      console.log(
        `Also wrote ${thumbCount} small strip thumbnail${
          thumbCount === 1 ? "" : "s"
        } (max ${DEFAULT_THUMB_MAX_DIMENSION}px) into public/story/thumb/.`
      );
    }
    console.log("Add or update the matching entries in src/content/story.ts.");
  }

  if (result.skipped.length > 0) {
    console.log(`Skipped unsupported files: ${result.skipped.join(", ")}`);
  }

  const more = await syncMoreEventPhotos({
    thumbnailOutputDir: DEFAULT_THUMB_MORE_OUTPUT_DIR,
    thumbnailPublicPathPrefix: "/story/thumb/more/",
  });

  if (more.inputMissing) {
    console.log(
      "No story-originals/more/ folder found. Extra event photos were left unchanged."
    );
  } else if (more.outputs.length === 0) {
    console.log(
      'No JPG, PNG or WebP photos found in story-originals/more/. The "MORE FROM MY EVENTS" gallery is hidden (the LinkedIn button still shows).'
    );
  } else {
    console.log(
      `Processed ${more.outputs.length} extra event photo${
        more.outputs.length === 1 ? "" : "s"
      } into public/story/more/ (resized, EXIF/GPS stripped, EXIF orientation applied):`
    );
    for (const output of more.outputs) {
      console.log(
        `  ${output.input} -> public/story/more/${output.filename} (${output.width}x${output.height})  use: ${output.publicPath}`
      );
    }
    console.log(
      'Updated src/content/moreEvents.ts for the "MORE FROM MY EVENTS" gallery.'
    );
  }

  if (more.pruned.length > 0) {
    console.log(`Removed stale extra event photos: ${more.pruned.join(", ")}`);
  }

  if (more.skipped.length > 0) {
    console.log(
      `Skipped unsupported files in story-originals/more/: ${more.skipped.join(", ")}`
    );
  }

  const about = await syncAboutStripPhotos({
    thumbnailOutputDir: DEFAULT_THUMB_ABOUT_OUTPUT_DIR,
    thumbnailPublicPathPrefix: "/story/thumb/about/",
  });

  if (about.inputMissing) {
    console.log(
      'No story-originals/about/ folder found. About Me strip photos were left unchanged (if none are set, the story photos are used).'
    );
  } else if (about.outputs.length === 0) {
    console.log(
      'No JPG, PNG or WebP photos found in story-originals/about/. The "About Me" strip falls back to the story photos.'
    );
  } else {
    console.log(
      `Processed ${about.outputs.length} About Me strip photo${
        about.outputs.length === 1 ? "" : "s"
      } into public/story/about/ (resized, EXIF/GPS stripped, EXIF orientation applied):`
    );
    for (const output of about.outputs) {
      console.log(
        `  ${output.input} -> public/story/about/${output.filename} (${output.width}x${output.height})  use: ${output.publicPath}`
      );
    }
    console.log(
      'Updated src/content/aboutPhotos.ts for the "About Me" strip (it takes priority over the story photos).'
    );
  }

  if (about.pruned.length > 0) {
    console.log(`Removed stale About Me strip photos: ${about.pruned.join(", ")}`);
  }

  if (about.skipped.length > 0) {
    console.log(
      `Skipped unsupported files in story-originals/about/: ${about.skipped.join(", ")}`
    );
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
