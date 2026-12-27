"use client";

import { useEffect, useRef } from "react";

/**
 * Ambient falling puzzle pieces behind ALL page content (home, feed, me —
 * mounted once in the root layout). Colourful four-square tetromino pieces
 * (I, O, T, L, J, S, Z) in a flat pixel style drift down across the full
 * width as if caught in a slow wind, rotating slowly as they fall, with
 * occasional small purple-gradient star sparkles (the one deliberate
 * exception to the no-gradient rule).
 *
 * One fixed, lightweight canvas: behind all content (-z-10 in the caller's
 * classes), pointer-events-none so clicks and scrolling are never blocked,
 * fades out completely while curious mode is open (CSS via
 * `html.curious-open`), paused when the tab is hidden or the canvas is off
 * screen, and completely off under prefers-reduced-motion.
 */

/**
 * Named settings — adjust the amount, brightness, sizes, speeds and
 * rotation here.
 */
const FALLING_BLOCKS_SETTINGS = {
  /** Pieces on screen: 25-35 on desktop, 10-15 on phones. */
  desktopCount: 30,
  mobileCount: 12,
  /** Viewport widths below this use the mobile count and smaller squares. */
  mobileWidthPx: 640,
  /** Master brightness multiplier for every piece's alpha. */
  brightness: 1.0,
  /** Per-piece alpha range (before the brightness multiplier). */
  minAlpha: 0.45,
  maxAlpha: 0.8,
  /** Square size in CSS pixels: 10-16 on desktop, smaller on phones. */
  minCellPx: 10,
  maxCellPx: 16,
  mobileMinCellPx: 7,
  mobileMaxCellPx: 11,
  /** Gentle fall speeds, in CSS pixels per second. */
  minFallSpeedPx: 8,
  maxFallSpeedPx: 30,
  /** Slow rotation speed in radians per second (sign picks the direction). */
  minRotSpeed: 0.12,
  maxRotSpeed: 0.45,
  /** Share of pieces biased toward the side margins; the rest span full width. */
  marginSpawnShare: 0.3,
} as const;

/** Bright, rich colours: red, orange, yellow, lime, cyan, blue, pink, purple. */
const BLOCK_COLORS = [
  "#ff3b30",
  "#ff8a00",
  "#ffb800",
  "#32cd32",
  "#22d3ee",
  "#3b82f6",
  "#ec4899",
  "#a78bfa",
];

/**
 * The seven four-square puzzle pieces (tetrominoes) in a flat pixel style:
 * I (straight), O (square), T, L, J, S and Z.
 */
const BLOCK_SHAPES: ReadonlyArray<readonly (readonly [number, number])[]> = [
  [[0, 0], [1, 0], [2, 0], [3, 0]], // I — straight
  [[0, 0], [1, 0], [0, 1], [1, 1]], // O — square
  [[0, 0], [1, 0], [2, 0], [1, 1]], // T
  [[0, 0], [0, 1], [0, 2], [1, 2]], // L
  [[1, 0], [1, 1], [1, 2], [0, 2]], // J
  [[1, 0], [2, 0], [0, 1], [1, 1]], // S
  [[0, 0], [1, 0], [1, 1], [2, 1]], // Z
];

interface FallingBlock {
  x: number;
  y: number;
  vy: number;
  driftAmp: number;
  driftFreq: number;
  driftPhase: number;
  /** Size of one square of the piece, in CSS pixels. */
  cell: number;
  /** Bounding-box size of the piece in cells (used for centred rotation). */
  cols: number;
  rows: number;
  /** Current rotation angle (radians) and slow rotation speed (rad/s). */
  rot: number;
  vrot: number;
  color: string;
  alpha: number;
  shape: readonly (readonly [number, number])[];
}

interface StarSparkle {
  x: number;
  y: number;
  vy: number;
  bornAt: number;
  lifeMs: number;
  radius: number;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Spawns span the full width; a configurable share is biased toward the
 * side margins for a bit of structure.
 */
function spawnX(width: number): number {
  const margin = width * 0.16;
  if (Math.random() < FALLING_BLOCKS_SETTINGS.marginSpawnShare) {
    return Math.random() < 0.5
      ? Math.random() * margin
      : width - Math.random() * margin;
  }
  return Math.random() * width;
}

function makeBlock(width: number, height: number, atTop: boolean): FallingBlock {
  const shape = BLOCK_SHAPES[Math.floor(Math.random() * BLOCK_SHAPES.length)];
  const isMobile = width < FALLING_BLOCKS_SETTINGS.mobileWidthPx;
  const cell = randomBetween(
    isMobile
      ? FALLING_BLOCKS_SETTINGS.mobileMinCellPx
      : FALLING_BLOCKS_SETTINGS.minCellPx,
    isMobile
      ? FALLING_BLOCKS_SETTINGS.mobileMaxCellPx
      : FALLING_BLOCKS_SETTINGS.maxCellPx
  );
  return {
    x: spawnX(width),
    y: atTop ? randomBetween(-80, -16) : Math.random() * height,
    vy: randomBetween(
      FALLING_BLOCKS_SETTINGS.minFallSpeedPx,
      FALLING_BLOCKS_SETTINGS.maxFallSpeedPx
    ),
    driftAmp: randomBetween(4, 14),
    driftFreq: randomBetween(0.4, 1.1),
    driftPhase: Math.random() * Math.PI * 2,
    cell,
    cols: shape.reduce((max, [cx]) => Math.max(max, cx + 1), 0),
    rows: shape.reduce((max, [, cy]) => Math.max(max, cy + 1), 0),
    rot: Math.random() * Math.PI * 2,
    vrot:
      randomBetween(
        FALLING_BLOCKS_SETTINGS.minRotSpeed,
        FALLING_BLOCKS_SETTINGS.maxRotSpeed
      ) * (Math.random() < 0.5 ? -1 : 1),
    color: BLOCK_COLORS[Math.floor(Math.random() * BLOCK_COLORS.length)],
    alpha:
      randomBetween(
        FALLING_BLOCKS_SETTINGS.minAlpha,
        FALLING_BLOCKS_SETTINGS.maxAlpha
      ) * FALLING_BLOCKS_SETTINGS.brightness,
    shape,
  };
}

/** Four-point sparkle path centred on (x, y). */
function starPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
) {
  const waist = radius * 0.22;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.quadraticCurveTo(x + waist, y - waist, x + radius, y);
  ctx.quadraticCurveTo(x + waist, y + waist, x, y + radius);
  ctx.quadraticCurveTo(x - waist, y + waist, x - radius, y);
  ctx.quadraticCurveTo(x - waist, y - waist, x, y - radius);
  ctx.closePath();
}

interface FallingBlocksProps {
  /** Positioning classes from the caller (e.g. "fixed inset-0 -z-10"). */
  className?: string;
}

export function FallingBlocks({ className = "" }: FallingBlocksProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvasFromRef = canvasRef.current;
    if (!canvasFromRef) {
      return;
    }
    const ctxFromCanvas = canvasFromRef.getContext("2d");
    if (!ctxFromCanvas) {
      return;
    }
    // Explicitly typed non-null locals: the hoisted draw/loop functions
    // below capture these, and narrowing does not cross closure boundaries.
    const canvas: HTMLCanvasElement = canvasFromRef;
    const ctx: CanvasRenderingContext2D = ctxFromCanvas;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let width = 0;
    let height = 0;
    const blocks: FallingBlock[] = [];
    let stars: StarSparkle[] = [];
    let nextStarAt = performance.now() + randomBetween(1500, 4000);

    let cancelled = false;
    let rafId: number | null = null;
    let running = false;
    let lastFrame = 0;
    let inView = true;
    let tabHidden = document.hidden;

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = motionQuery?.matches ?? false;

    function targetCount(): number {
      return width < FALLING_BLOCKS_SETTINGS.mobileWidthPx
        ? FALLING_BLOCKS_SETTINGS.mobileCount
        : FALLING_BLOCKS_SETTINGS.desktopCount;
    }

    function resize() {
      width = Math.max(0, Math.floor(canvas.clientWidth));
      height = Math.max(0, Math.floor(canvas.clientHeight));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      const wanted = targetCount();
      while (blocks.length < wanted) {
        blocks.push(makeBlock(width, height, false));
      }
      if (blocks.length > wanted) {
        blocks.length = wanted;
      }
      for (const block of blocks) {
        if (block.x > width) {
          block.x = Math.random() * width;
        }
      }
    }

    function shouldRun(): boolean {
      return (
        inView &&
        !tabHidden &&
        !reducedMotion &&
        !cancelled &&
        width > 0 &&
        height > 0
      );
    }

    function draw(now: number, dt: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // A slow, shifting global wind plus each block's own sway.
      const wind =
        Math.sin(now * 0.00013) * 9 + Math.sin(now * 0.00041) * 4.5;

      for (const block of blocks) {
        block.y += block.vy * dt;
        block.x +=
          (wind * 0.55 +
            Math.sin(now * 0.001 * block.driftFreq + block.driftPhase) *
              block.driftAmp) *
          dt;
        block.rot += block.vrot * dt;

        if (block.y > height + 64) {
          Object.assign(block, makeBlock(width, height, true));
          continue;
        }
        // Wrap sideways drift around the edges so nothing disappears.
        if (block.x < -64) {
          block.x = width + 48;
        } else if (block.x > width + 64) {
          block.x = -48;
        }

        // Flat four-square puzzle piece, slowly rotating around its centre.
        const pieceW = block.cols * block.cell;
        const pieceH = block.rows * block.cell;
        const gap = Math.max(1, block.cell * 0.12);
        ctx.save();
        ctx.translate(block.x + pieceW / 2, block.y + pieceH / 2);
        ctx.rotate(block.rot);
        ctx.globalAlpha = block.alpha;
        ctx.fillStyle = block.color;
        for (const [cx, cy] of block.shape) {
          ctx.fillRect(
            cx * block.cell - pieceW / 2 + gap / 2,
            cy * block.cell - pieceH / 2 + gap / 2,
            block.cell - gap,
            block.cell - gap
          );
        }
        ctx.restore();
      }

      // Small purple-gradient star sparkles, twinkling in and out.
      if (now >= nextStarAt && stars.length < 2) {
        stars.push({
          x: spawnX(width),
          y: randomBetween(-20, height * 0.4),
          vy: randomBetween(5, 12),
          bornAt: now,
          lifeMs: randomBetween(1600, 2400),
          radius: randomBetween(3, 6),
        });
        nextStarAt = now + randomBetween(2500, 6000);
      }
      for (let index = stars.length - 1; index >= 0; index -= 1) {
        const star = stars[index];
        const progress = (now - star.bornAt) / star.lifeMs;
        if (progress >= 1) {
          stars.splice(index, 1);
          continue;
        }
        star.y += star.vy * dt;
        const gradient = ctx.createLinearGradient(
          star.x,
          star.y - star.radius,
          star.x,
          star.y + star.radius
        );
        gradient.addColorStop(0, "#c4b5fd");
        gradient.addColorStop(0.5, "#a78bfa");
        gradient.addColorStop(1, "#7c3aed");
        ctx.globalAlpha = Math.sin(Math.PI * progress) * 0.75;
        ctx.fillStyle = gradient;
        starPath(ctx, star.x, star.y, star.radius * (0.7 + 0.3 * Math.sin(Math.PI * progress)));
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    }

    function clearCanvas() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function frame(now: number) {
      rafId = null;
      if (!shouldRun()) {
        running = false;
        return;
      }
      if (lastFrame === 0) {
        lastFrame = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      draw(now, dt);
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      running = false;
      lastFrame = 0;
    }

    function ensureRunning() {
      if (running || !shouldRun()) {
        return;
      }
      running = true;
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    }

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion) {
        clearCanvas();
      } else {
        draw(performance.now(), 0);
      }
    });
    resizeObserver.observe(canvas);
    resize();

    const intersectionObserver = new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView) {
        ensureRunning();
      } else {
        stop();
      }
    });
    intersectionObserver.observe(canvas);

    function handleVisibility() {
      tabHidden = document.hidden;
      if (tabHidden) {
        stop();
      } else {
        ensureRunning();
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);

    function handleMotionChange(event: MediaQueryListEvent) {
      reducedMotion = event.matches;
      if (reducedMotion) {
        // Off: no animation at all, canvas stays blank.
        stop();
        stars = [];
        clearCanvas();
      } else {
        ensureRunning();
      }
    }
    motionQuery?.addEventListener("change", handleMotionChange);

    if (reducedMotion) {
      // Off under reduced motion: draw nothing, ever.
      clearCanvas();
    } else {
      draw(performance.now(), 0);
      ensureRunning();
    }

    return () => {
      cancelled = true;
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery?.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none falling-blocks ${className}`}
    />
  );
}