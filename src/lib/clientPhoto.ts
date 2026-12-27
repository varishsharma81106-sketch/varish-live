import { FEED_MAX_PHOTOS, FEED_PHOTO_MAX_EDGE } from "./feedValidation.ts";

export const ALLOWED_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export interface PreparedPhoto {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
}

/** Total budget for a post (all photos + text + multipart overhead). */
export const MAX_POST_UPLOAD_BYTES = 4 * 1024 * 1024;

/**
 * Per-photo budget after browser compression. Four photos at this size
 * (4 x 1,024,000 bytes) plus 500 chars of text and multipart overhead stay
 * under 4 MB, so a full post never exceeds Vercel's request-size limit.
 * Photos are uploaded one at a time, so each request is even smaller.
 */
export const PHOTO_UPLOAD_BUDGET_BYTES = 1_024_000;

export const PHOTO_UPLOAD_TOO_LARGE_ERROR =
  "Photos are compressed in your browser so the whole post (up to 4 photos + text) stays under 4 MB, but this photo is still too large after compression. Try a smaller photo.";

export function normalizePhotoMimeType(
  file: File
): AllowedPhotoMimeType | null {
  const rawType = (file.type || "").toLowerCase();
  if (rawType === "image/jpg") {
    return "image/jpeg";
  }
  if ((ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(rawType)) {
    return rawType as AllowedPhotoMimeType;
  }
  if (!rawType) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
    if (name.endsWith(".png")) return "image/png";
    if (name.endsWith(".webp")) return "image/webp";
  }
  return null;
}

export function isAllowedPhotoFile(file: File): boolean {
  return normalizePhotoMimeType(file) !== null;
}

/** Conservative estimate of the serialized post payload size in bytes. */
export function estimatePostUploadBytes(
  text: string,
  photoBytes: number[]
): number {
  const textBytes = new TextEncoder().encode(text).length;
  const photosTotal = photoBytes.reduce((sum, size) => sum + size, 0);
  const overhead = 1024 + photoBytes.length * 512;
  return textBytes + photosTotal + overhead;
}

export function postUploadFitsLimit(
  text: string,
  photoBytes: number[]
): boolean {
  return (
    photoBytes.length <= FEED_MAX_PHOTOS &&
    estimatePostUploadBytes(text, photoBytes) <= MAX_POST_UPLOAD_BYTES
  );
}

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to the HTMLImageElement path below.
    }
  }

  return new Promise<LoadedImage>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => {},
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read this image. Try another photo."));
    };
    image.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

interface CompressionAttempt {
  maxEdge: number;
  type: "image/jpeg" | "image/png" | "image/webp";
  quality: number;
}

function compressionAttempts(
  preferred: AllowedPhotoMimeType
): CompressionAttempt[] {
  if (preferred === "image/png") {
    // Keep PNG (and transparency) when it fits; otherwise switch to WebP.
    return [
      { maxEdge: FEED_PHOTO_MAX_EDGE, type: "image/png", quality: 1 },
      { maxEdge: FEED_PHOTO_MAX_EDGE, type: "image/webp", quality: 0.82 },
      { maxEdge: 1600, type: "image/webp", quality: 0.75 },
      { maxEdge: 1280, type: "image/webp", quality: 0.68 },
      { maxEdge: 1024, type: "image/webp", quality: 0.6 },
      { maxEdge: 800, type: "image/webp", quality: 0.5 },
    ];
  }

  const type = preferred === "image/webp" ? "image/webp" : "image/jpeg";
  return [
    { maxEdge: FEED_PHOTO_MAX_EDGE, type, quality: 0.86 },
    { maxEdge: 1600, type, quality: 0.78 },
    { maxEdge: 1280, type, quality: 0.7 },
    { maxEdge: 1024, type, quality: 0.6 },
    { maxEdge: 800, type, quality: 0.5 },
  ];
}

function extensionForType(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}

/**
 * Resizes and compresses a photo in the browser before upload so it fits the
 * per-photo budget that keeps any post (up to 4 photos + 500 chars of text)
 * under 4 MB. Quality and dimensions step down automatically; if the photo
 * still cannot fit, a clear error is thrown. The server re-validates the file
 * type, resizes again, and strips EXIF/GPS with sharp; nothing from the
 * browser is trusted.
 */
export async function preparePhotoForUpload(file: File): Promise<PreparedPhoto> {
  const mimeType = normalizePhotoMimeType(file);
  if (!mimeType) {
    throw new Error("Only JPG, PNG and WebP photos are allowed.");
  }
  if (file.size <= 0) {
    throw new Error("This photo is empty. Choose another photo.");
  }

  const loaded = await loadImage(file);
  try {
    if (!loaded.width || !loaded.height) {
      throw new Error("Could not read this image. Try another photo.");
    }

    const canvas = document.createElement("canvas");

    for (const attempt of compressionAttempts(mimeType)) {
      const maxEdge = Math.min(FEED_PHOTO_MAX_EDGE, attempt.maxEdge);
      const scale = Math.min(1, maxEdge / Math.max(loaded.width, loaded.height));
      const width = Math.max(1, Math.round(loaded.width * scale));
      const height = Math.max(1, Math.round(loaded.height * scale));

      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Could not prepare this image.");
      }
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(loaded.source, 0, 0, width, height);

      let blob = await canvasToBlob(canvas, attempt.type, attempt.quality);
      if (!blob) {
        // Fall back to JPEG if the browser cannot encode this type.
        blob = await canvasToBlob(canvas, "image/jpeg", attempt.quality);
      }
      if (!blob || blob.size === 0) {
        throw new Error("Could not prepare this image.");
      }

      if (blob.size <= PHOTO_UPLOAD_BUDGET_BYTES) {
        return {
          blob,
          filename: `photo.${extensionForType(blob.type)}`,
          width,
          height,
        };
      }
    }

    throw new Error(PHOTO_UPLOAD_TOO_LARGE_ERROR);
  } finally {
    loaded.close();
  }
}
