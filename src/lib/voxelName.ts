export const VOXEL_NAME_WORDS = ["VARISH", "SHARMA"] as const;

/**
 * 5-row pixel letterforms matching Silkscreen Bold (SIL Open Font License).
 * These rows are byte-identical to what the live canvas samples from the
 * next/font Silkscreen face, so the pre-font fallback and the upgraded
 * letterforms are pixel-for-pixel the same: no visible change when the webfont
 * lands, and they stay as the safe fallback if canvas sampling is unavailable.
 */
export const FALLBACK_SILKSCREEN_ROWS: readonly (readonly string[])[] = [
  [
    "##..##...###...####...##...####..##.##",
    "##..##..##.##..##.##..##..##.....##.##",
    ".####...#####..####...##...###...#####",
    ".####...##.##..####...##.....##..##.##",
    "..##....##.##..##.##..##..####...##.##",
  ],
  [
    ".####..##.##...###...####...##..##...###.",
    "##.....##.##..##.##..##.##..######..##.##",
    ".###...#####..#####..####...######..#####",
    "...##..##.##..##.##..####...##..##..##.##",
    "####...##.##..##.##..##.##..##..##..##.##",
  ],
] as const;

export const VOXEL_NAME_COLS = 41;
export const VOXEL_TEXT_ROWS = 5;
export const VOXEL_LINE_GAP_ROWS = 2;
export const VOXEL_NAME_ROWS = 12;
export const VOXEL_FLOOR_ROWS = 4;
export const VOXEL_TOTAL_ROWS = 16;

export const VOXEL_BASE_COLOR = "#ffffff";
export const VOXEL_BREAK_COLOR = "#ff8a00";

export interface VoxelBlockPosition {
  col: number;
  row: number;
}

/**
 * Accepts only clean, expected 5-row "#" / "." patterns sampled from the font.
 */
export function normalizeSampledRows(
  rows: readonly string[]
): string[] | null {
  if (rows.length !== VOXEL_TEXT_ROWS) {
    return null;
  }
  const width = rows[0]?.length ?? 0;
  if (width < 10 || width > VOXEL_NAME_COLS) {
    return null;
  }
  if (
    rows.some(
      (row) => row.length !== width || !/^[#.]+$/.test(row)
    ) ||
    !rows.some((row) => row.includes("#"))
  ) {
    return null;
  }
  return [...rows];
}

/**
 * Converts the two sampled words into block coordinates on the shared
 * 41-column, 12-row name grid (5 rows per word, 2 blank rows between them).
 */
export function buildVoxelNameBlocks(
  words: readonly (readonly string[])[] = FALLBACK_SILKSCREEN_ROWS
): VoxelBlockPosition[] {
  const blocks: VoxelBlockPosition[] = [];

  words.forEach((rows, wordIndex) => {
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    if (width === 0 || width > VOXEL_NAME_COLS) {
      return;
    }
    const offsetCol = Math.floor((VOXEL_NAME_COLS - width) / 2);
    const offsetRow =
      wordIndex * (VOXEL_TEXT_ROWS + VOXEL_LINE_GAP_ROWS);

    rows.slice(0, VOXEL_TEXT_ROWS).forEach((row, rowIndex) => {
      for (let col = 0; col < row.length; col += 1) {
        if (row[col] === "#") {
          blocks.push({
            col: offsetCol + col,
            row: offsetRow + rowIndex,
          });
        }
      }
    });
  });

  return blocks;
}
