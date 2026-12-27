import sharp, { type Metadata } from "sharp";
import {
  FEED_PHOTO_MAX_EDGE,
  FEED_PHOTO_MAX_UPLOAD_BYTES,
} from "./feedValidation.ts";

export class PhotoValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhotoValidationError";
  }
}

export interface ProcessedPhoto {
  buffer: Buffer;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
  width: number;
  height: number;
}

interface PhotoFormatInfo {
  contentType: ProcessedPhoto["contentType"];
  extension: ProcessedPhoto["extension"];
}

const PHOTO_FORMATS: Record<string, PhotoFormatInfo> = {
  jpeg: { contentType: "image/jpeg", extension: "jpg" },
  png: { contentType: "image/png", extension: "png" },
  webp: { contentType: "image/webp", extension: "webp" },
};

const INVALID_FORMAT_MESSAGE = "Only JPG, PNG and WebP photos are allowed.";
const PROCESSING_ERROR_MESSAGE =
  "Could not process this image. Try another JPG, PNG or WebP photo.";
const MAX_INPUT_PIXELS = 60_000_000;

/**
 * Validates a JPG/PNG/WebP upload, resizes large images so the longest edge is
 * at most 1920px, and re-encodes without metadata (so EXIF/GPS is removed).
 */
export async function processPhoto(input: Buffer): Promise<ProcessedPhoto> {
  if (!input || input.length === 0) {
    throw new PhotoValidationError("Photo file is empty.");
  }
  if (input.length > FEED_PHOTO_MAX_UPLOAD_BYTES) {
    throw new PhotoValidationError(
      "Photo is too large. Choose a photo under 15 MB."
    );
  }

  let formatInfo: PhotoFormatInfo | undefined;
  try {
    const metadata = await sharp(input, {
      failOn: "error",
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();
    formatInfo = metadata.format ? PHOTO_FORMATS[metadata.format] : undefined;
  } catch {
    throw new PhotoValidationError(INVALID_FORMAT_MESSAGE);
  }

  if (!formatInfo) {
    throw new PhotoValidationError(INVALID_FORMAT_MESSAGE);
  }

  let pipeline = sharp(input, {
    failOn: "error",
    limitInputPixels: MAX_INPUT_PIXELS,
  })
    .rotate()
    .resize({
      width: FEED_PHOTO_MAX_EDGE,
      height: FEED_PHOTO_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    });

  if (formatInfo.contentType === "image/jpeg") {
    pipeline = pipeline.jpeg({ quality: 82 });
  } else if (formatInfo.contentType === "image/png") {
    pipeline = pipeline.png({ compressionLevel: 8 });
  } else {
    pipeline = pipeline.webp({ quality: 82 });
  }

  let buffer: Buffer;
  try {
    buffer = await pipeline.toBuffer();
  } catch {
    throw new PhotoValidationError(PROCESSING_ERROR_MESSAGE);
  }

  let outputMetadata: Metadata;
  try {
    outputMetadata = await sharp(buffer).metadata();
  } catch {
    throw new PhotoValidationError(PROCESSING_ERROR_MESSAGE);
  }

  if (!outputMetadata.width || !outputMetadata.height) {
    throw new PhotoValidationError(PROCESSING_ERROR_MESSAGE);
  }

  return {
    buffer,
    contentType: formatInfo.contentType,
    extension: formatInfo.extension,
    width: outputMetadata.width,
    height: outputMetadata.height,
  };
}
