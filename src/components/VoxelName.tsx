"use client";

import { useEffect, useRef, useState } from "react";
import {
  FALLBACK_SILKSCREEN_ROWS,
  VOXEL_BASE_COLOR,
  VOXEL_BREAK_COLOR,
  VOXEL_FLOOR_ROWS,
  VOXEL_NAME_COLS,
  VOXEL_NAME_ROWS,
  VOXEL_NAME_WORDS,
  VOXEL_TEXT_ROWS,
  VOXEL_TOTAL_ROWS,
  buildVoxelNameBlocks,
  normalizeSampledRows,
  type VoxelBlockPosition,
} from "@/lib/voxelName";

const MAX_PITCH = 18;
const MIN_PITCH = 4;
const REBUILD_DELAY_MS = 1000;
const POP_DURATION_MS = 170;

interface SampleCell extends VoxelBlockPosition {
  alive: boolean;
  rebuildAt: number;
  popAt: number;
}

interface VoxelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  groundY: number;
  bounced: boolean;
  bouncedAt: number;
  bornAt: number;
  alpha: number;
}

/**
 * Samples the loaded Silkscreen webfont at its native pixel-block grid so the
 * canvas letterforms come straight from the next/font face.
 */
function sampleWordRows(fontFamily: string, word: string): string[] | null {
  const fontSize = 280;
  const unit = fontSize / 8;
  const probe = document.createElement("canvas");
  const probeCtx = probe.getContext("2d");
  if (!probeCtx) {
    return null;
  }

  probeCtx.font = `700 ${fontSize}px ${fontFamily}`;
  const metrics = probeCtx.measureText(word);
  const width = Math.max(1, Math.ceil(metrics.width + 200));
  const height = Math.ceil(fontSize * 1.5);

  probe.width = width;
  probe.height = height;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return null;
  }

  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(word, 100, fontSize);

  const image = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (image[(y * width + x) * 4 + 3] > 127) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const boxWidth = maxX - minX + 1;
  const boxHeight = maxY - minY + 1;
  const cols = Math.round(boxWidth / unit);
  const rows = Math.round(boxHeight / unit);

  if (rows !== VOXEL_TEXT_ROWS || cols < 10 || cols > VOXEL_NAME_COLS) {
    return null;
  }

  const sampled: string[] = [];
  for (let row = 0; row < rows; row += 1) {
    let line = "";
    for (let col = 0; col < cols; col += 1) {
      const px = Math.min(
        width - 1,
        Math.max(0, Math.floor(minX + ((col + 0.5) * boxWidth) / cols))
      );
      const py = Math.min(
        height - 1,
        Math.max(0, Math.floor(minY + ((row + 0.5) * boxHeight) / rows))
      );
      line += image[(py * width + px) * 4 + 3] > 127 ? "#" : ".";
    }
    sampled.push(line);
  }

  return normalizeSampledRows(sampled);
}

export function VoxelName() {
  const outerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [pitch, setPitch] = useState<number | null>(null);

  // Measure available width and choose a crisp integer block pitch that always
  // fits the container (so a 360px phone never scrolls sideways).
  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) {
      return;
    }

    const updatePitch = () => {
      const available = Math.min(
        outer.clientWidth,
        VOXEL_NAME_COLS * MAX_PITCH
      );
      if (available <= 0) {
        return;
      }
      const nextPitch = Math.max(
        MIN_PITCH,
        Math.min(MAX_PITCH, Math.floor(available / VOXEL_NAME_COLS))
      );
      setPitch((previous) => (previous === nextPitch ? previous : nextPitch));
    };

    const observer = new ResizeObserver(updatePitch);
    observer.observe(outer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pitch) {
      return;
    }
    const canvas = canvasRef.current;
    const frameElement = frameRef.current;
    if (!canvas || !frameElement) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const activePitch = pitch;
    const context = ctx;
    const frameNode = frameElement;
    const cssWidth = activePitch * VOXEL_NAME_COLS;
    const cssHeight = activePitch * VOXEL_TOTAL_ROWS;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const scaleX = canvasWidth / cssWidth;
    const scaleY = canvasHeight / cssHeight;

    const gap = activePitch >= 14 ? 2 : 1;
    const blockSize = activePitch - gap;
    const interactionRadius = Math.max(activePitch * 2.9, 30);
    const groundY =
      activePitch * (VOXEL_NAME_ROWS + VOXEL_FLOOR_ROWS * 0.55);
    const gravity = activePitch * 110;

    let cancelled = false;
    let rafId: number | null = null;
    let rebuildTimer: number | null = null;
    let running = false;
    let lastFrame = 0;
    let pointerActive = false;
    let particles: VoxelParticle[] = [];
    let cells: SampleCell[] = [];

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = motionQuery?.matches ?? false;

    function createCells(blocks: VoxelBlockPosition[]): SampleCell[] {
      return blocks.map((block) => ({
        ...block,
        alive: true,
        rebuildAt: 0,
        popAt: 0,
      }));
    }

    function clearRebuildTimer() {
      if (rebuildTimer !== null) {
        window.clearTimeout(rebuildTimer);
        rebuildTimer = null;
      }
    }

    function draw(now: number) {
      // Work directly in device pixels and round every edge so blocks stay
      // crisp squares on fractional-DPR displays (125%, 150%, etc.).
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvasWidth, canvasHeight);
      context.imageSmoothingEnabled = false;

      for (const cell of cells) {
        if (!cell.alive) {
          continue;
        }

        let x = cell.col * activePitch;
        let y = cell.row * activePitch;
        let size = blockSize;
        let fill = VOXEL_BASE_COLOR;

        if (cell.popAt > 0) {
          const progress = Math.min(1, (now - cell.popAt) / POP_DURATION_MS);
          const eased = 1 - (1 - progress) * (1 - progress);
          const scaled = blockSize * (0.42 + 0.58 * eased);
          x = cell.col * activePitch + (blockSize - scaled) / 2;
          y = cell.row * activePitch + (blockSize - scaled) / 2;
          size = scaled;
          fill = VOXEL_BASE_COLOR;
        }

        context.fillStyle = fill;
        context.fillRect(
          Math.round(x * scaleX),
          Math.round(y * scaleY),
          Math.max(1, Math.round(size * scaleX)),
          Math.max(1, Math.round(size * scaleY))
        );
      }

      context.fillStyle = VOXEL_BREAK_COLOR;
      for (const particle of particles) {
        const widthPx = Math.max(1, Math.round(particle.size * scaleX));
        const heightPx = Math.max(1, Math.round(particle.size * scaleY));
        context.globalAlpha = Math.max(0, Math.min(1, particle.alpha));
        context.fillRect(
          Math.round(particle.x * scaleX - widthPx / 2),
          Math.round(particle.y * scaleY - heightPx / 2),
          widthPx,
          heightPx
        );
      }
      context.globalAlpha = 1;
    }

    function step(now: number, dt: number): boolean {
      let active = false;

      for (const cell of cells) {
        if (!cell.alive) {
          if (cell.rebuildAt > 0) {
            if (now >= cell.rebuildAt) {
              cell.alive = true;
              cell.rebuildAt = 0;
              cell.popAt = now;
            } else {
              active = true;
            }
          }
          continue;
        }

        if (cell.popAt > 0) {
          if (now - cell.popAt >= POP_DURATION_MS) {
            cell.popAt = 0;
          } else {
            active = true;
          }
        }
      }

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];
        particle.vy += gravity * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;

        if (!particle.bounced && particle.y >= particle.groundY) {
          particle.y = particle.groundY;
          particle.vy = -Math.abs(particle.vy) * 0.42;
          particle.vx *= 0.72;
          particle.bounced = true;
          particle.bouncedAt = now;
        }

        if (particle.bounced) {
          const sinceBounce = now - particle.bouncedAt;
          if (sinceBounce > 120) {
            particle.alpha = Math.max(0, 1 - (sinceBounce - 120) / 320);
          }
          if (particle.alpha <= 0 || particle.y > cssHeight + particle.size) {
            particles.splice(index, 1);
            continue;
          }
        } else if (now - particle.bornAt > 2200) {
          particles.splice(index, 1);
          continue;
        }

        active = true;
      }

      return active;
    }

    function frame(now: number) {
      rafId = null;
      if (cancelled || prefersReducedMotion) {
        running = false;
        return;
      }
      if (lastFrame === 0) {
        lastFrame = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      const active = step(now, dt);
      draw(now);

      if (active) {
        rafId = requestAnimationFrame(frame);
      } else {
        running = false;
        lastFrame = 0;
      }
    }

    function ensureLoop() {
      if (running || cancelled || prefersReducedMotion) {
        return;
      }
      running = true;
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    }

    function breakNear(clientX: number, clientY: number) {
      if (cancelled || prefersReducedMotion) {
        return;
      }
      if (!pointerActive) {
        pointerActive = true;
        clearRebuildTimer();
        for (const cell of cells) {
          if (!cell.alive) {
            cell.rebuildAt = 0;
          }
        }
      }

      const rect = frameNode.getBoundingClientRect();
      const pointerX = clientX - rect.left;
      const pointerY = clientY - rect.top;
      const radiusSq = interactionRadius * interactionRadius;
      const now = performance.now();
      let brokeAny = false;

      for (const cell of cells) {
        if (!cell.alive) {
          continue;
        }
        const centerX = (cell.col + 0.5) * activePitch;
        const centerY = (cell.row + 0.5) * activePitch;
        const dx = centerX - pointerX;
        const dy = centerY - pointerY;
        if (dx * dx + dy * dy > radiusSq) {
          continue;
        }

        cell.alive = false;
        cell.popAt = 0;
        cell.rebuildAt = 0;
        brokeAny = true;

        const distance = Math.sqrt(dx * dx + dy * dy);
        const fallbackAngle = Math.random() * Math.PI * 2;
        const dirX =
          distance > 0.001 ? dx / distance : Math.cos(fallbackAngle);
        const dirY =
          distance > 0.001 ? dy / distance : Math.sin(fallbackAngle);
        const speed = activePitch * (4.2 + Math.random() * 6);

        particles.push({
          x: centerX,
          y: centerY,
          vx:
            dirX * speed + (Math.random() - 0.5) * activePitch * 3,
          vy:
            dirY * speed -
            activePitch * (3.5 + Math.random() * 4),
          size: blockSize,
          groundY,
          bounced: false,
          bouncedAt: 0,
          bornAt: now,
          alpha: 1,
        });
      }

      if (brokeAny) {
        ensureLoop();
      }
    }

    function scheduleRebuild() {
      if (!pointerActive) {
        return;
      }
      pointerActive = false;
      const hasBrokenCells = cells.some((cell) => !cell.alive);
      if (!hasBrokenCells) {
        return;
      }
      clearRebuildTimer();
      rebuildTimer = window.setTimeout(() => {
        rebuildTimer = null;
        if (cancelled || pointerActive) {
          return;
        }
        const now = performance.now();
        let pending = false;
        for (const cell of cells) {
          if (!cell.alive) {
            cell.rebuildAt = now + Math.random() * 140;
            pending = true;
          }
        }
        if (pending) {
          ensureLoop();
        }
      }, REBUILD_DELAY_MS);
    }

    function handlePointerEnter(event: PointerEvent) {
      if (event.pointerType === "touch") {
        return;
      }
      breakNear(event.clientX, event.clientY);
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerType === "touch") {
        return;
      }
      breakNear(event.clientX, event.clientY);
    }

    function handlePointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse") {
        return;
      }
      breakNear(event.clientX, event.clientY);
    }

    function handlePointerLeave(event: PointerEvent) {
      if (event.pointerType === "touch") {
        return;
      }
      scheduleRebuild();
    }

    function handlePointerEnd(event: PointerEvent) {
      if (event.pointerType === "mouse") {
        return;
      }
      scheduleRebuild();
    }

    function resetToStatic() {
      clearRebuildTimer();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      running = false;
      lastFrame = 0;
      pointerActive = false;
      particles = [];
      for (const cell of cells) {
        cell.alive = true;
        cell.rebuildAt = 0;
        cell.popAt = 0;
      }
      draw(performance.now());
    }

    function handleMotionChange(event: MediaQueryListEvent) {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion) {
        resetToStatic();
      }
    }

    function applyBlocks(blocks: VoxelBlockPosition[]) {
      cells = createCells(blocks);
      particles = [];
      pointerActive = false;
      draw(performance.now());
      if (headingRef.current) {
        headingRef.current.style.opacity = "0";
      }
    }

    applyBlocks(buildVoxelNameBlocks(FALLBACK_SILKSCREEN_ROWS));
    motionQuery?.addEventListener("change", handleMotionChange);
    frameNode.addEventListener("pointerenter", handlePointerEnter);
    frameNode.addEventListener("pointermove", handlePointerMove);
    frameNode.addEventListener("pointerdown", handlePointerDown);
    frameNode.addEventListener("pointerleave", handlePointerLeave);
    frameNode.addEventListener("pointerup", handlePointerEnd);
    frameNode.addEventListener("pointercancel", handlePointerEnd);

    // Upgrade the fallback letterforms with blocks sampled from the real
    // Silkscreen webfont once it is ready (while idle).
    async function refineFromFont() {
      try {
        const family = getComputedStyle(document.documentElement)
          .getPropertyValue("--font-silkscreen")
          .trim();
        if (!family || !("fonts" in document)) {
          return;
        }
        await document.fonts.load(
          `700 280px ${family}`,
          VOXEL_NAME_WORDS.join(" ")
        );
        if (cancelled) {
          return;
        }
        const sampledWords = VOXEL_NAME_WORDS.map((word) =>
          sampleWordRows(family, word)
        );
        if (sampledWords.some((rows) => rows === null)) {
          return;
        }
        if (
          !running &&
          !pointerActive &&
          particles.length === 0 &&
          !cancelled
        ) {
          applyBlocks(buildVoxelNameBlocks(sampledWords as string[][]));
        }
      } catch {
        // Keep the built-in Silkscreen fallback letterforms.
      }
    }
    void refineFromFont();

    return () => {
      cancelled = true;
      clearRebuildTimer();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      motionQuery?.removeEventListener("change", handleMotionChange);
      frameNode.removeEventListener("pointerenter", handlePointerEnter);
      frameNode.removeEventListener("pointermove", handlePointerMove);
      frameNode.removeEventListener("pointerdown", handlePointerDown);
      frameNode.removeEventListener("pointerleave", handlePointerLeave);
      frameNode.removeEventListener("pointerup", handlePointerEnd);
      frameNode.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [pitch]);

  const frameStyle = pitch
    ? {
        width: `${pitch * VOXEL_NAME_COLS}px`,
        height: `${pitch * VOXEL_TOTAL_ROWS}px`,
      }
    : {
        width: "100%",
        maxWidth: `${VOXEL_NAME_COLS * MAX_PITCH}px`,
        aspectRatio: `${VOXEL_NAME_COLS} / ${VOXEL_TOTAL_ROWS}`,
      };

  return (
    <div ref={outerRef} className="relative flex w-full justify-center">
      <div
        ref={frameRef}
        style={{ ...frameStyle, touchAction: "pan-y" }}
        className="relative max-w-full cursor-default select-none"
      >
        <h1
          ref={headingRef}
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center justify-center font-pixel text-[clamp(2.5rem,13vw,6.5rem)] leading-[0.95] text-[#f2f2f2]"
          style={{
            height: `${(VOXEL_NAME_ROWS / VOXEL_TOTAL_ROWS) * 100}%`,
          }}
        >
          <span className="block">VARISH</span>
          <span className="block">SHARMA</span>
        </h1>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
      </div>
    </div>
  );
}
