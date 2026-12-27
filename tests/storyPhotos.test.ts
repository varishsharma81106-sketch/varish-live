import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import {
  processStoryPhotos,
  syncMoreEventPhotos,
} from "../scripts/process-story-photos.mjs";

async function makeJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 30, g: 90, b: 180 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function makePng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 200, g: 100, b: 50 },
    },
  })
    .png()
    .toBuffer();
}

/**
 * Inserts an APP1 EXIF segment with Orientation=6 (rotate 90 CW) and a GPS
 * IFD containing latitude 28°36'50"N, to verify EXIF/GPS is stripped and the
 * rotation is baked into the pixels.
 */
function injectExifWithGps(jpeg: Buffer): Buffer {
  const tiff = Buffer.alloc(92);

  tiff.write("II", 0, "ascii");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);

  let offset = 8;
  tiff.writeUInt16LE(2, offset);
  offset += 2;

  // Orientation (0x0112), SHORT, count 1, value 6.
  tiff.writeUInt16LE(0x0112, offset);
  tiff.writeUInt16LE(3, offset + 2);
  tiff.writeUInt32LE(1, offset + 4);
  tiff.writeUInt16LE(6, offset + 8);
  offset += 12;

  // GPS IFD pointer (0x8825), LONG, count 1, points to offset 38.
  tiff.writeUInt16LE(0x8825, offset);
  tiff.writeUInt16LE(4, offset + 2);
  tiff.writeUInt32LE(1, offset + 4);
  tiff.writeUInt32LE(38, offset + 8);
  offset += 12;

  tiff.writeUInt32LE(0, offset);

  let gps = 38;
  tiff.writeUInt16LE(2, gps);
  gps += 2;

  // GPSLatitudeRef (0x0001), ASCII, count 2, "N\0".
  tiff.writeUInt16LE(0x0001, gps);
  tiff.writeUInt16LE(2, gps + 2);
  tiff.writeUInt32LE(2, gps + 4);
  tiff.write("N", gps + 8, "ascii");
  gps += 12;

  // GPSLatitude (0x0002), RATIONAL, count 3, points to offset 68.
  tiff.writeUInt16LE(0x0002, gps);
  tiff.writeUInt16LE(5, gps + 2);
  tiff.writeUInt32LE(3, gps + 4);
  tiff.writeUInt32LE(68, gps + 8);
  gps += 12;
  tiff.writeUInt32LE(0, gps);

  // 28/1, 36/1, 50/1.
  tiff.writeUInt32LE(28, 68);
  tiff.writeUInt32LE(1, 72);
  tiff.writeUInt32LE(36, 76);
  tiff.writeUInt32LE(1, 80);
  tiff.writeUInt32LE(50, 84);
  tiff.writeUInt32LE(1, 88);

  const payload = Buffer.concat([Buffer.from("Exif\0\0", "ascii"), tiff]);
  const segment = Buffer.alloc(4 + payload.length);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment.writeUInt16BE(2 + payload.length, 2);
  payload.copy(segment, 4);

  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}

test("story photo script resizes into public-ready WebP and strips EXIF/GPS", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "story-photos-"));
  const inputDir = path.join(root, "story-originals");
  const outputDir = path.join(root, "public", "story");

  try {
    await mkdir(path.join(inputDir, "nested"), { recursive: true });
    const wide = await makeJpeg(4000, 2000);
    await writeFile(path.join(inputDir, "wide.jpg"), wide);
    const withGps = injectExifWithGps(await makeJpeg(400, 200));
    await writeFile(path.join(inputDir, "portrait.jpeg"), withGps);
    await writeFile(path.join(inputDir, "small.PNG"), await makePng(300, 200));
    await writeFile(path.join(inputDir, "notes.txt"), "not a photo");
    await writeFile(path.join(inputDir, "nested", "ignored.jpg"), wide);

    const before = await sharp(withGps).metadata();
    assert.equal(before.orientation, 6);
    assert.ok(before.exif && before.exif.length > 0);

    const result = await processStoryPhotos({
      inputDir,
      outputDir,
      maxDimension: 1600,
    });

    assert.equal(result.inputMissing, false);
    assert.deepEqual(
      result.outputs.map((output) => output.filename),
      ["portrait.webp", "small.webp", "wide.webp"]
    );
    assert.deepEqual(result.skipped, ["notes.txt"]);
    assert.deepEqual((await readdir(outputDir)).sort(), [
      "portrait.webp",
      "small.webp",
      "wide.webp",
    ]);

    const wideOut = result.outputs.find((o) => o.filename === "wide.webp");
    assert.equal(wideOut?.width, 1600);
    assert.equal(wideOut?.height, 800);
    assert.equal(wideOut?.publicPath, "/story/wide.webp");
    const wideBytes = await readFile(path.join(outputDir, "wide.webp"));
    const wideMeta = await sharp(wideBytes).metadata();
    assert.equal(wideMeta.format, "webp");
    assert.equal(wideMeta.width, 1600);
    assert.equal(wideMeta.height, 800);
    assert.equal(wideMeta.exif, undefined);

    // Smaller images are not enlarged.
    const smallOut = result.outputs.find((o) => o.filename === "small.webp");
    assert.equal(smallOut?.width, 300);
    assert.equal(smallOut?.height, 200);

    // Orientation 6 bakes 400x200 into 200x400; GPS/EXIF is gone.
    const portraitBytes = await readFile(path.join(outputDir, "portrait.webp"));
    const portraitMeta = await sharp(portraitBytes).metadata();
    assert.equal(portraitMeta.format, "webp");
    assert.equal(portraitMeta.width, 200);
    assert.equal(portraitMeta.height, 400);
    assert.equal(portraitMeta.orientation, undefined);
    assert.equal(portraitMeta.exif, undefined);
    assert.equal(
      portraitBytes.indexOf(Buffer.from("Exif\0\0", "ascii")),
      -1
    );
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("story photo script rotates EXIF orientation 6 upright (90° clockwise) before stripping EXIF", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "story-photos-orient-"));
  const inputDir = path.join(root, "in");
  const outputDir = path.join(root, "out");

  try {
    await mkdir(inputDir);
    const width = 400;
    const height = 200;
    const raw = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const offset = (y * width + x) * 3;
        // Stored image: left half red, right half blue.
        if (x < width / 2) {
          raw[offset] = 220;
          raw[offset + 1] = 30;
          raw[offset + 2] = 30;
        } else {
          raw[offset] = 30;
          raw[offset + 1] = 30;
          raw[offset + 2] = 220;
        }
      }
    }
    const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer();
    const tagged = injectExifWithGps(jpeg);
    await writeFile(path.join(inputDir, "upright.jpg"), tagged);

    const before = await sharp(tagged).metadata();
    assert.equal(before.width, 400);
    assert.equal(before.height, 200);
    assert.equal(before.orientation, 6);

    const result = await processStoryPhotos({
      inputDir,
      outputDir,
      maxDimension: 1600,
    });
    assert.equal(result.outputs.length, 1);
    assert.equal(result.outputs[0].width, 200);
    assert.equal(result.outputs[0].height, 400);

    const outBytes = await readFile(
      path.join(outputDir, result.outputs[0].filename)
    );
    const { data, info } = await sharp(outBytes)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => {
      const offset = (y * info.width + x) * info.channels;
      return [data[offset], data[offset + 1], data[offset + 2]];
    };
    // Rotating the stored image 90° clockwise moves its left (red) half to
    // the top of the upright 200x400 result and its right (blue) half to the
    // bottom. A missing rotation would leave the halves left/right or fail
    // the dimension check above.
    const top = pixel(100, 40);
    const bottom = pixel(100, 360);
    assert.ok(
      top[0] > 150 && top[2] < 100,
      `top pixel should be red, got ${top.join(",")}`
    );
    assert.ok(
      bottom[2] > 150 && bottom[0] < 100,
      `bottom pixel should be blue, got ${bottom.join(",")}`
    );

    const meta = await sharp(outBytes).metadata();
    assert.equal(meta.orientation, undefined);
    assert.equal(meta.exif, undefined);
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
});

test("more events sync processes story-originals/more, writes the manifest, and prunes stale photos", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "more-events-"));
  const inputDir = path.join(root, "story-originals", "more");
  const outputDir = path.join(root, "public", "story", "more");
  const manifestPath = path.join(root, "src", "content", "moreEvents.ts");

  try {
    await mkdir(path.join(inputDir, "nested"), { recursive: true });
    await writeFile(path.join(inputDir, "a-photo.png"), await makePng(300, 400));
    // Orientation 6 + GPS: stored 800x1200 becomes upright 1200x800.
    await writeFile(
      path.join(inputDir, "b-photo.jpg"),
      injectExifWithGps(await makeJpeg(800, 1200))
    );
    await writeFile(path.join(inputDir, "notes.txt"), "ignore me");
    await writeFile(
      path.join(inputDir, "nested", "skip.jpg"),
      await makeJpeg(50, 50)
    );

    const first = await syncMoreEventPhotos({
      inputDir,
      outputDir,
      manifestPath,
      maxDimension: 1600,
    });
    assert.equal(first.inputMissing, false);
    assert.deepEqual(
      first.outputs.map((output) => output.filename),
      ["a-photo.webp", "b-photo.webp"]
    );
    assert.deepEqual(
      first.outputs.map((output) => output.publicPath),
      ["/story/more/a-photo.webp", "/story/more/b-photo.webp"]
    );
    assert.deepEqual(first.skipped, ["notes.txt"]);
    assert.deepEqual(first.pruned, []);
    assert.deepEqual(first.manifestPaths, [
      "/story/more/a-photo.webp",
      "/story/more/b-photo.webp",
    ]);
    assert.deepEqual((await readdir(outputDir)).sort(), [
      "a-photo.webp",
      "b-photo.webp",
    ]);

    const bOut = first.outputs.find((output) => output.filename === "b-photo.webp");
    assert.equal(bOut?.width, 1200);
    assert.equal(bOut?.height, 800);
    // Read into a buffer first: sharp on a file path can keep the file locked
    // on Windows, which would make the stale-file pruning step fail with EBUSY.
    const bBytes = await readFile(path.join(outputDir, "b-photo.webp"));
    const bMeta = await sharp(bBytes).metadata();
    assert.equal(bMeta.format, "webp");
    assert.equal(bMeta.orientation, undefined);
    assert.equal(bMeta.exif, undefined);

    let manifest = await readFile(manifestPath, "utf8");
    assert.match(manifest, /export const MORE_EVENT_PHOTOS: string\[\] = \[/);
    assert.ok(manifest.includes('"/story/more/a-photo.webp"'));
    assert.ok(manifest.includes('"/story/more/b-photo.webp"'));

    // Removing an original and re-running prunes its stale generated photo.
    await rm(path.join(inputDir, "b-photo.jpg"));
    await writeFile(path.join(outputDir, "stale.webp"), "stale");
    const second = await syncMoreEventPhotos({
      inputDir,
      outputDir,
      manifestPath,
      maxDimension: 1600,
    });
    assert.deepEqual(
      second.outputs.map((output) => output.filename),
      ["a-photo.webp"]
    );
    assert.deepEqual(second.pruned.sort(), ["b-photo.webp", "stale.webp"]);
    assert.deepEqual(second.manifestPaths, ["/story/more/a-photo.webp"]);
    assert.deepEqual(await readdir(outputDir), ["a-photo.webp"]);
    manifest = await readFile(manifestPath, "utf8");
    assert.ok(manifest.includes('"/story/more/a-photo.webp"'));
    assert.ok(!manifest.includes("b-photo.webp"));

    // An empty (but present) folder hides the gallery and clears stale files.
    await rm(path.join(inputDir, "a-photo.png"));
    const third = await syncMoreEventPhotos({
      inputDir,
      outputDir,
      manifestPath,
      maxDimension: 1600,
    });
    assert.equal(third.inputMissing, false);
    assert.deepEqual(third.outputs, []);
    assert.deepEqual(third.manifestPaths, []);
    assert.deepEqual(third.pruned, ["a-photo.webp"]);
    manifest = await readFile(manifestPath, "utf8");
    assert.ok(manifest.includes("MORE_EVENT_PHOTOS"));
    assert.ok(!manifest.includes("/story/more/"));

    // A missing folder leaves the existing manifest/outputs untouched.
    const sentinel =
      'export const MORE_EVENT_PHOTOS: string[] = ["/story/more/keep.webp"];\n';
    await writeFile(manifestPath, sentinel);
    await rm(inputDir, { recursive: true, force: true });
    const missing = await syncMoreEventPhotos({
      inputDir,
      outputDir,
      manifestPath,
      maxDimension: 1600,
    });
    assert.equal(missing.inputMissing, true);
    assert.equal(missing.manifestPaths, null);
    assert.deepEqual(missing.outputs, []);
    assert.equal(await readFile(manifestPath, "utf8"), sentinel);
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
});

test("story photo script handles missing or empty originals folders", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "story-photos-empty-"));
  try {
    const missing = await processStoryPhotos({
      inputDir: path.join(root, "missing"),
      outputDir: path.join(root, "out"),
    });
    assert.equal(missing.inputMissing, true);
    assert.deepEqual(missing.outputs, []);
    await assert.rejects(() => readdir(path.join(root, "out")));

    const emptyInput = path.join(root, "story-originals");
    await mkdir(emptyInput);
    const empty = await processStoryPhotos({
      inputDir: emptyInput,
      outputDir: path.join(root, "out"),
    });
    assert.equal(empty.inputMissing, false);
    assert.deepEqual(empty.outputs, []);
    assert.deepEqual(empty.skipped, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("story photo script rejects duplicate output names instead of overwriting", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "story-photos-dup-"));
  const inputDir = path.join(root, "in");
  try {
    await mkdir(inputDir);
    await writeFile(path.join(inputDir, "same.jpg"), await makeJpeg(40, 30));
    await writeFile(path.join(inputDir, "same.png"), await makePng(40, 30));
    await assert.rejects(
      () =>
        processStoryPhotos({
          inputDir,
          outputDir: path.join(root, "out"),
        }),
      /would both write "same\.webp"/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("strip thumbnails are written smaller, EXIF/GPS-free, and pruned with their originals", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "story-photos-thumb-"));
  const inputDir = path.join(root, "in");
  const outputDir = path.join(root, "out");
  const thumbDir = path.join(root, "thumb");
  const manifestPath = path.join(root, "src", "content", "moreEvents.ts");
  try {
    await mkdir(inputDir);
    // Stored 800x1200 with orientation 6 + GPS: upright result is 1200x800.
    await writeFile(
      path.join(inputDir, "wide.jpg"),
      injectExifWithGps(await makeJpeg(800, 1200))
    );
    await writeFile(
      path.join(inputDir, "small.png"),
      await makePng(100, 80)
    );

    const result = await processStoryPhotos({
      inputDir,
      outputDir,
      publicPathPrefix: "/story/",
      maxDimension: 1600,
      thumbnailOutputDir: thumbDir,
      thumbnailPublicPathPrefix: "/story/thumb/",
      thumbnailMaxDimension: 480,
    });

    const wide = result.outputs.find((o) => o.filename === "wide.webp");
    assert.ok(wide);
    assert.equal(wide.width, 1200);
    assert.equal(wide.height, 800);
    assert.ok(wide.thumbnail);
    assert.equal(wide.thumbnail.publicPath, "/story/thumb/wide.webp");
    assert.equal(wide.thumbnail.width, 480);
    assert.equal(wide.thumbnail.height, 320);

    const small = result.outputs.find((o) => o.filename === "small.webp");
    assert.ok(small?.thumbnail);
    // withoutEnlargement: a 100x80 source keeps its size in the thumbnail.
    assert.equal(small.thumbnail.width, 100);
    assert.equal(small.thumbnail.height, 80);

    // Thumbnails go through the same metadata-stripping pipeline: no EXIF
    // at all, which also removes the GPS IFD that lives inside it.
    const thumbBytes = await readFile(path.join(thumbDir, "wide.webp"));
    const thumbMeta = await sharp(thumbBytes).metadata();
    assert.equal(thumbMeta.format, "webp");
    assert.equal(thumbMeta.orientation, undefined);
    assert.equal(thumbMeta.exif, undefined);

    // syncMoreEventPhotos prunes stale thumbnails alongside stale outputs.
    const moreInput = path.join(root, "more-in");
    const moreOutput = path.join(root, "more-out");
    const moreThumb = path.join(root, "more-thumb");
    await mkdir(moreInput);
    await writeFile(
      path.join(moreInput, "keep.jpg"),
      await makeJpeg(600, 400)
    );
    await writeFile(
      path.join(moreInput, "drop.jpg"),
      await makeJpeg(500, 500)
    );

    const syncOptions = {
      inputDir: moreInput,
      outputDir: moreOutput,
      manifestPath,
      maxDimension: 1600,
      thumbnailOutputDir: moreThumb,
      thumbnailPublicPathPrefix: "/story/thumb/more/",
    };
    const firstSync = await syncMoreEventPhotos(syncOptions);
    // Outputs are processed in sorted filename order: drop before keep.
    assert.deepEqual(
      firstSync.outputs.map((o) => o.thumbnail?.publicPath),
      ["/story/thumb/more/drop.webp", "/story/thumb/more/keep.webp"]
    );

    await rm(path.join(moreInput, "drop.jpg"));
    await writeFile(path.join(moreThumb, "stale.webp"), "stale");
    const secondSync = await syncMoreEventPhotos(syncOptions);
    assert.deepEqual(secondSync.pruned.sort(), [
      "drop.webp",
      "stale.webp",
    ]);
    assert.deepEqual((await readdir(moreThumb)).sort(), ["keep.webp"]);
    assert.deepEqual(secondSync.manifestPaths, ["/story/more/keep.webp"]);
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
});
