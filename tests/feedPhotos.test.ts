import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  FEED_MAX_CHARS,
  FEED_MAX_PHOTOS,
  FEED_PHOTO_MAX_EDGE,
  FEED_PHOTO_MAX_UPLOAD_BYTES,
  isFeedPhotoPathname,
  validateFeedContent,
  validateFeedDraft,
  validateFeedPhotos,
} from "../src/lib/feedValidation.ts";
import {
  PhotoValidationError,
  processPhoto,
} from "../src/lib/imageProcessing.ts";
import {
  MAX_POST_UPLOAD_BYTES,
  PHOTO_UPLOAD_BUDGET_BYTES,
  estimatePostUploadBytes,
  postUploadFitsLimit,
} from "../src/lib/clientPhoto.ts";

async function makeImage(
  format: "jpeg" | "png" | "webp",
  width: number,
  height: number,
  channels: 3 | 4 = 3
): Promise<Buffer> {
  const pipeline = sharp({
    create: {
      width,
      height,
      channels,
      background:
        channels === 4
          ? { r: 30, g: 90, b: 180, alpha: 0.5 }
          : { r: 30, g: 90, b: 180 },
    },
  });
  if (format === "jpeg") {
    return pipeline.jpeg({ quality: 90 }).toBuffer();
  }
  if (format === "png") {
    return pipeline.png().toBuffer();
  }
  return pipeline.webp({ quality: 90 }).toBuffer();
}

/**
 * Inserts an APP1 EXIF segment with Orientation=6 (rotate 90 CW) and a GPS
 * IFD containing latitude 28°36'50"N, to verify EXIF/GPS is stripped and the
 * rotation is baked into the pixels.
 */
function injectExifWithGps(jpeg: Buffer): Buffer {
  const tiff = Buffer.alloc(92);

  // TIFF header (little-endian), IFD0 starts at offset 8.
  tiff.write("II", 0, "ascii");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);

  // IFD0: 2 entries (Orientation, GPS IFD pointer) at offset 8.
  let offset = 8;
  tiff.writeUInt16LE(2, offset);
  offset += 2;

  // Orientation (0x0112), type SHORT (3), count 1, value 6.
  tiff.writeUInt16LE(0x0112, offset);
  tiff.writeUInt16LE(3, offset + 2);
  tiff.writeUInt32LE(1, offset + 4);
  tiff.writeUInt16LE(6, offset + 8);
  offset += 12;

  // GPS IFD pointer (0x8825), type LONG (4), count 1, points to offset 38.
  tiff.writeUInt16LE(0x8825, offset);
  tiff.writeUInt16LE(4, offset + 2);
  tiff.writeUInt32LE(1, offset + 4);
  tiff.writeUInt32LE(38, offset + 8);
  offset += 12;

  // No next IFD.
  tiff.writeUInt32LE(0, offset);

  // GPS IFD at offset 38: 2 entries + next pointer.
  let gps = 38;
  tiff.writeUInt16LE(2, gps);
  gps += 2;

  // GPSLatitudeRef (0x0001), ASCII, count 2, inline value "N\0".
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

  // Degrees/minutes/seconds rationals: 28/1, 36/1, 50/1.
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

  // APP1 must follow the JPEG SOI marker (FF D8).
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}

function makePhotoRef(index: number) {
  const id = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  const pathname = `feed/${id}.webp`;
  return {
    url: `https://store123.public.blob.vercel-storage.com/${pathname}`,
    pathname,
    width: 640,
    height: 480,
  };
}

test("feed draft allows text, photos, or both and enforces limits", () => {
  assert.equal(validateFeedDraft("", 0).ok, false);
  assert.equal(validateFeedDraft("   ", 0).ok, false);
  assert.equal(validateFeedDraft(null, 0).ok, false);
  assert.equal(validateFeedDraft(42, 1).ok, false);

  const photoOnly = validateFeedDraft("", 1);
  assert.equal(photoOnly.ok, true);
  if (photoOnly.ok) {
    assert.equal(photoOnly.content, "");
  }

  const both = validateFeedDraft("  Day at the coast  ", 2);
  assert.equal(both.ok, true);
  if (both.ok) {
    assert.equal(both.content, "Day at the coast");
  }

  assert.equal(validateFeedDraft("a".repeat(FEED_MAX_CHARS), 1).ok, true);
  assert.equal(
    validateFeedDraft("a".repeat(FEED_MAX_CHARS + 1), 1).ok,
    false
  );
  assert.equal(validateFeedDraft("hi", FEED_MAX_PHOTOS).ok, true);
  assert.equal(validateFeedDraft("hi", FEED_MAX_PHOTOS + 1).ok, false);

  // Existing text-only validator still rejects empty text.
  assert.equal(validateFeedContent("").ok, false);
});

test("browser upload budget keeps 4 compressed photos plus max text under 4 MB", () => {
  assert.equal(MAX_POST_UPLOAD_BYTES, 4 * 1024 * 1024);
  assert.ok(PHOTO_UPLOAD_BUDGET_BYTES * FEED_MAX_PHOTOS < MAX_POST_UPLOAD_BYTES);

  const maxText = "\u00e9".repeat(FEED_MAX_CHARS); // 500 two-byte characters
  const fourPhotos = Array.from(
    { length: FEED_MAX_PHOTOS },
    () => PHOTO_UPLOAD_BUDGET_BYTES
  );
  assert.ok(
    estimatePostUploadBytes(maxText, fourPhotos) <= MAX_POST_UPLOAD_BYTES
  );
  assert.equal(postUploadFitsLimit(maxText, fourPhotos), true);

  // A single oversized photo or more than 4 photos is rejected.
  assert.equal(postUploadFitsLimit(maxText, [MAX_POST_UPLOAD_BYTES]), false);
  assert.equal(postUploadFitsLimit("", new Array(FEED_MAX_PHOTOS + 1).fill(1)), false);
});

test("feed photo refs only accept our public Vercel Blob uploads", () => {
  const valid = makePhotoRef(1);
  const validResult = validateFeedPhotos([valid]);
  assert.equal(validResult.ok, true);
  if (validResult.ok) {
    assert.deepEqual(validResult.photos, [valid]);
  }

  assert.equal(validateFeedPhotos(undefined).ok, true);
  assert.equal(validateFeedPhotos(null).ok, true);
  assert.equal(validateFeedPhotos([]).ok, true);

  // External hosts, insecure URLs, mismatched pathnames, and weird paths fail.
  assert.equal(
    validateFeedPhotos([
      {
        ...valid,
        url: valid.url.replace(
          "public.blob.vercel-storage.com",
          "evil.example.com"
        ),
      },
    ]).ok,
    false
  );
  assert.equal(
    validateFeedPhotos([
      { ...valid, url: valid.url.replace("https://", "http://") },
    ]).ok,
    false
  );
  assert.equal(
    validateFeedPhotos([{ ...valid, pathname: valid.pathname.replace(".webp", ".png") }]).ok,
    false
  );
  assert.equal(
    validateFeedPhotos([{ ...valid, pathname: "feed/../secret.webp" }]).ok,
    false
  );
  assert.equal(
    validateFeedPhotos([
      {
        ...valid,
        pathname: valid.pathname.replace(".webp", ".gif"),
        url: valid.url.replace(".webp", ".gif"),
      },
    ]).ok,
    false
  );
  assert.equal(validateFeedPhotos([valid, valid]).ok, false);
  assert.equal(
    validateFeedPhotos([
      { ...valid, width: FEED_PHOTO_MAX_EDGE + 1 },
    ]).ok,
    false
  );
  assert.equal(validateFeedPhotos([{ ...valid, height: 0 }]).ok, false);
  assert.equal(validateFeedPhotos(["not-a-photo"]).ok, false);

  const tooMany = Array.from({ length: FEED_MAX_PHOTOS + 1 }, (_, i) =>
    makePhotoRef(i + 10)
  );
  assert.equal(validateFeedPhotos(tooMany).ok, false);

  assert.equal(isFeedPhotoPathname(valid.pathname), true);
  assert.equal(isFeedPhotoPathname(`other/${valid.pathname}`), false);
});

test("processPhoto resizes large JPG/PNG/WebP and keeps format", async () => {
  const largeJpeg = await makeImage("jpeg", 2600, 1300);
  const jpegResult = await processPhoto(largeJpeg);
  assert.equal(jpegResult.width, 1920);
  assert.equal(jpegResult.height, 960);
  assert.equal(jpegResult.contentType, "image/jpeg");
  assert.equal(jpegResult.extension, "jpg");

  const smallPng = await makeImage("png", 800, 600, 4);
  const pngResult = await processPhoto(smallPng);
  assert.equal(pngResult.width, 800);
  assert.equal(pngResult.height, 600);
  assert.equal(pngResult.contentType, "image/png");
  assert.equal(pngResult.extension, "png");
  const pngMeta = await sharp(pngResult.buffer).metadata();
  assert.equal(pngMeta.hasAlpha, true);

  const tallWebp = await makeImage("webp", 1000, 2400);
  const webpResult = await processPhoto(tallWebp);
  assert.equal(webpResult.width, 800);
  assert.equal(webpResult.height, 1920);
  assert.equal(webpResult.contentType, "image/webp");
  assert.equal(webpResult.extension, "webp");
});

test("processPhoto strips EXIF/GPS metadata and bakes in orientation", async () => {
  const baseJpeg = await makeImage("jpeg", 400, 200);
  const withExifAndGps = injectExifWithGps(baseJpeg);

  const inputMeta = await sharp(withExifAndGps).metadata();
  assert.equal(inputMeta.orientation, 6);
  assert.ok(inputMeta.exif && inputMeta.exif.length > 0);

  const result = await processPhoto(withExifAndGps);

  // Orientation 6 (90° CW) turns 400x200 into 200x400.
  assert.equal(result.width, 200);
  assert.equal(result.height, 400);

  const outputMeta = await sharp(result.buffer).metadata();
  assert.equal(outputMeta.format, "jpeg");
  assert.equal(outputMeta.exif, undefined);
  assert.equal(outputMeta.orientation, undefined);
  assert.equal(outputMeta.icc, undefined);
  assert.equal(
    result.buffer.indexOf(Buffer.from("Exif\0\0", "ascii")),
    -1
  );
});

test("processPhoto rejects empty, oversized, and non-JPG/PNG/WebP files", async () => {
  const isValidationError = (pattern: RegExp) => (err: unknown) =>
    err instanceof PhotoValidationError && pattern.test(err.message);

  await assert.rejects(
    () => processPhoto(Buffer.alloc(0)),
    isValidationError(/empty/i)
  );
  await assert.rejects(
    () => processPhoto(Buffer.alloc(FEED_PHOTO_MAX_UPLOAD_BYTES + 1)),
    isValidationError(/too large/i)
  );

  const gif = await sharp({
    create: {
      width: 32,
      height: 32,
      channels: 3,
      background: { r: 255, g: 0, b: 0 },
    },
  })
    .gif()
    .toBuffer();
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>'
  );
  const text = Buffer.from("not an image", "utf8");

  for (const badInput of [gif, svg, text]) {
    await assert.rejects(
      () => processPhoto(badInput),
      isValidationError(/Only JPG, PNG and WebP/)
    );
  }
});
