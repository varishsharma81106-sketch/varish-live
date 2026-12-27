"use client";

import { useEffect, useRef, useState } from "react";
import {
  SNAKE_GRID_COLS,
  SNAKE_GRID_ROWS,
  SnakeLearnSim,
  deserializeSnakeQTable,
  serializeSnakeQTable,
} from "@/lib/snakeGame";

const Q_STORAGE_KEY = "varish-snake-q-v1";
const STATS_STORAGE_KEY = "varish-snake-stats-v1";
/** One snake move per tick. */
const TICK_MS = 150;
const POP_DURATION_MS = 280;

interface SnakeStats {
  games: number;
  best: number;
}

/**
 * Self-playing snake on a faint pixel grid behind the home-page name. It
 * learns with tabular Q-learning (see src/lib/snakeGame.ts), keeps its
 * brain and best score in localStorage, and never blocks anything: the whole
 * layer is pointer-events-none and dim so the name stays readable. Pauses
 * when the tab is hidden or the section is off screen; stays still (drawn
 * once, no learning) under prefers-reduced-motion.
 */
export function HeroSnake() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stats, setStats] = useState<SnakeStats>({ games: 0, best: 0 });

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    // --- Load the learned brain and stats (never throw on storage issues).
    let learnedQ: Float64Array | undefined;
    let savedGames = 0;
    let best = 0;
    try {
      const rawQ = window.localStorage.getItem(Q_STORAGE_KEY);
      if (rawQ) {
        const parsedQ = deserializeSnakeQTable(JSON.parse(rawQ));
        if (parsedQ) {
          learnedQ = parsedQ;
        }
      }
      const rawStats = window.localStorage.getItem(STATS_STORAGE_KEY);
      if (rawStats) {
        const parsed = JSON.parse(rawStats) as Partial<SnakeStats>;
        if (typeof parsed.games === "number" && Number.isFinite(parsed.games)) {
          savedGames = Math.max(0, Math.floor(parsed.games));
        }
        if (typeof parsed.best === "number" && Number.isFinite(parsed.best)) {
          best = Math.max(0, Math.floor(parsed.best));
        }
      }
    } catch {
      // Corrupted or blocked storage: start fresh without saving.
    }

    const sim = new SnakeLearnSim({
      q: learnedQ,
      gamesPlayed: savedGames,
      seed: (Date.now() % 2147483647) || 1,
    });

    // Sync the label without a synchronous setState in the effect body.
    const labelTimer = window.setTimeout(() => {
      setStats({ games: savedGames, best });
    }, 0);

    let cancelled = false;
    let rafId: number | null = null;
    let running = false;
    let lastTick = 0;
    let inView = true;
    let tabHidden = document.hidden;
    let pop: { x: number; y: number; at: number } | null = null;

    // Layout in device pixels, recalculated on resize.
    let width = 0;
    let height = 0;
    let cell = 0;
    let offsetX = 0;
    let offsetY = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      if (!wrapper || !canvas || !ctx) {
        return;
      }
      width = Math.max(0, Math.floor(wrapper.clientWidth * dpr));
      height = Math.max(0, Math.floor(wrapper.clientHeight * dpr));
      canvas.width = width;
      canvas.height = height;
      if (width === 0 || height === 0) {
        cell = 0;
        return;
      }
      cell = Math.max(
        2,
        Math.floor(
          Math.min(width / SNAKE_GRID_COLS, height / SNAKE_GRID_ROWS)
        )
      );
      offsetX = Math.floor((width - cell * SNAKE_GRID_COLS) / 2);
      offsetY = Math.floor((height - cell * SNAKE_GRID_ROWS) / 2);
    }

    function persist() {
      try {
        window.localStorage.setItem(
          Q_STORAGE_KEY,
          JSON.stringify(serializeSnakeQTable(sim.q))
        );
        window.localStorage.setItem(
          STATS_STORAGE_KEY,
          JSON.stringify({ games: sim.gamesPlayed, best })
        );
      } catch {
        // Storage full or blocked: keep playing without saving.
      }
    }

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = motionQuery?.matches ?? false;

    function shouldRun(): boolean {
      return inView && !tabHidden && !reducedMotion && !cancelled;
    }

    function draw(now: number) {
      if (!ctx || cell === 0) {
        return;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = false;

      // Faint pixel grid.
      ctx.strokeStyle = "rgba(242, 242, 242, 0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let col = 0; col <= SNAKE_GRID_COLS; col += 1) {
        const x = offsetX + col * cell + 0.5;
        ctx.moveTo(x, offsetY);
        ctx.lineTo(x, offsetY + SNAKE_GRID_ROWS * cell);
      }
      for (let row = 0; row <= SNAKE_GRID_ROWS; row += 1) {
        const y = offsetY + row * cell + 0.5;
        ctx.moveTo(offsetX, y);
        ctx.lineTo(offsetX + SNAKE_GRID_COLS * cell, y);
      }
      ctx.stroke();

      // Yellow apple; grows slightly with the score, up to a limit.
      if (sim.apple.x >= 0 && sim.apple.y >= 0) {
        const appleSize = cell * (0.55 + Math.min(sim.score, 30) * 0.008);
        ctx.fillStyle = "#ffb800";
        ctx.fillRect(
          offsetX + sim.apple.x * cell + (cell - appleSize) / 2,
          offsetY + sim.apple.y * cell + (cell - appleSize) / 2,
          appleSize,
          appleSize
        );
      }

      // Snake: off-white head, slightly dimmer body squares.
      const inset = Math.max(1, Math.floor(cell * 0.12));
      sim.snake.forEach((segment, index) => {
        ctx.fillStyle = index === 0 ? "#f2f2f2" : "#b9b9b9";
        ctx.fillRect(
          offsetX + segment.x * cell + inset,
          offsetY + segment.y * cell + inset,
          cell - inset * 2,
          cell - inset * 2
        );
      });

      // Small pop animation where the apple was eaten.
      if (pop) {
        const progress = (now - pop.at) / POP_DURATION_MS;
        if (progress >= 1) {
          pop = null;
        } else {
          const size = cell * (0.6 + progress * 1.2);
          ctx.globalAlpha = 1 - progress;
          ctx.strokeStyle = "#ffb800";
          ctx.lineWidth = Math.max(1, Math.floor(cell * 0.1));
          ctx.strokeRect(
            offsetX + pop.x * cell + (cell - size) / 2,
            offsetY + pop.y * cell + (cell - size) / 2,
            size,
            size
          );
          ctx.globalAlpha = 1;
        }
      }
    }

    function tick(now: number) {
      const event = sim.step();
      if (event.ate && event.ateAt) {
        pop = { x: event.ateAt.x, y: event.ateAt.y, at: now };
      }
      if (event.died) {
        if (event.score > best) {
          best = event.score;
        }
        persist();
        const games = sim.gamesPlayed;
        const finalBest = best;
        // Event-driven setState (not the effect body), deferred to be safe.
        window.setTimeout(() => {
          if (!cancelled) {
            setStats({ games, best: finalBest });
          }
        }, 0);
      }
    }

    function loop(now: number) {
      rafId = null;
      if (!shouldRun()) {
        running = false;
        return;
      }
      if (lastTick === 0) {
        lastTick = now;
      }
      if (now - lastTick >= TICK_MS) {
        lastTick = now;
        tick(now);
      }
      draw(now);
      rafId = window.requestAnimationFrame(loop);
    }

    function stop() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      running = false;
      lastTick = 0;
    }

    function ensureRunning() {
      if (running || !shouldRun()) {
        return;
      }
      running = true;
      lastTick = 0;
      rafId = window.requestAnimationFrame(loop);
    }

    const resizeObserver = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    resizeObserver.observe(wrapper);
    resize();

    const intersectionObserver = new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView) {
        ensureRunning();
      } else {
        stop();
      }
    });
    intersectionObserver.observe(wrapper);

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
        stop();
        draw(performance.now());
      } else {
        ensureRunning();
      }
    }
    motionQuery?.addEventListener("change", handleMotionChange);

    function handlePageHide() {
      persist();
    }
    window.addEventListener("pagehide", handlePageHide);

    draw(performance.now());
    if (!reducedMotion) {
      ensureRunning();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(labelTimer);
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery?.removeEventListener("change", handleMotionChange);
      window.removeEventListener("pagehide", handlePageHide);
      persist();
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 select-none overflow-hidden opacity-30"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <span className="absolute bottom-2 right-3 font-mono text-[10px] uppercase tracking-wider text-[#999999]">
        games played {stats.games} · best {stats.best}
      </span>
    </div>
  );
}