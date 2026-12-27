export interface StoryPhotoOutput {
  input: string;
  filename: string;
  publicPath: string;
  width: number;
  height: number;
}

export interface ProcessStoryPhotosOptions {
  inputDir?: string;
  outputDir?: string;
  maxDimension?: number;
  publicPathPrefix?: string;
}

export interface ProcessStoryPhotosResult {
  inputMissing: boolean;
  outputs: StoryPhotoOutput[];
  skipped: string[];
}

export interface SyncGeneratedPhotosOptions {
  inputDir?: string;
  outputDir?: string;
  manifestPath?: string;
  maxDimension?: number;
}

export interface SyncGeneratedPhotosResult {
  inputMissing: boolean;
  outputs: StoryPhotoOutput[];
  skipped: string[];
  pruned: string[];
  manifestPaths: string[] | null;
}

export function getStoryOutputName(file: string): string;

export function processStoryPhotos(
  options?: ProcessStoryPhotosOptions
): Promise<ProcessStoryPhotosResult>;

export function writeMoreEventsManifest(
  manifestPath: string,
  publicPaths: string[]
): Promise<string[]>;

export function writeAboutPhotosManifest(
  manifestPath: string,
  publicPaths: string[]
): Promise<string[]>;

export function syncMoreEventPhotos(
  options?: SyncGeneratedPhotosOptions
): Promise<SyncGeneratedPhotosResult>;

export function syncAboutStripPhotos(
  options?: SyncGeneratedPhotosOptions
): Promise<SyncGeneratedPhotosResult>;
