"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  SNAKE_GRID_COLS,
  SNAKE_GRID_ROWS,
  SnakeLearnSim,
  deserializeSnakeQTable,
  serializeSnakeQTable,
} from "@/lib/snakeGame";
import { CURIOUS_MODE_EVENT } from "@/lib/curious";

const Q_STORAGE_KEY = "varish-snake-q-v1";
const STATS_STORAGE_KEY = "varish-snake-stats-v1";
const HISTORY_STORAGE_KEY = "varish-snake-history-v1";
/** One snake move per tick. */
const TICK_MS = 150;
const POP_DURATION_MS = 280;
/** Completed AI game scores kept for the chart and persistence. */
const HISTORY_LIMIT = 60;

const SNAKE_HEAD_COLOR = "#32cd32";
const SNAKE_BODY_COLOR = "#28a428";
const APPLE_COLOR = "#ff3b30";
const WALL_COLOR = "#ffb800";

interface SnakeStats {
  games: number;
  best: number;
}

interface PanelState {
  games: number;
  best: number;
  currentScore: number;
  history: number[];
}

interface BoardLayout {
  width: number;
  height: number;
  cell: number;
  offsetX: number;
  offsetY: number;
}

/** Moving average (window 5) of real per-game scores, for the chart. */
function movingAverage(values: readonly number[], windowSize = 5): number[] {
  return values.map((_, index) => {
    const start = Math.max(0, index - windowSize + 1);
    let total = 0;
    for (let i = start; i <= index; i += 1) {
      total += values[i];
    }
    return total / (index - start + 1);
  });
}

function ScoreChart({ history }: { history: number[] }) {
  if (history.length < 2) {
    return (
      <p className="text-center text-[11px] text-[#999999]">
        no completed games yet — the chart fills in with real games
      </p>
    );
  }
  const averages = movingAverage(history);
  const max = Math.max(...averages, 1);
  const points = averages
    .map(
      (value, index) =>
        `${(index / (averages.length - 1)) * 100},${
          28 - (value / max) * 24
        }`
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className="h-8 w-full"
      role="img"
      aria-label={`Average score over the last ${history.length} games, currently ${averages[averages.length - 1].toFixed(1)}`}
    >
      <polyline
        points={points}
        fill="none"
        stroke="#ffb800"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/**
 * Self-playing snake on a faint pixel grid behind the home-page name, plus
 * "curious mode": a bright full-screen panel with live learning stats and an
 * optional hands-on "play yourself" mode.
 *
 * The snake learns with tabular Q-learning (src/lib/snakeGame.ts) and keeps
 * its brain, best score and game history in localStorage. Human moves in
 * "play yourself" mode never touch the learned table (step(..., false)) and
 * are scored separately.
 *
 * The background layer is dim and pointer-events-none so the name, buttons
 * and scrolling are never blocked; it pauses when the tab is hidden or the
 * section is off screen and stays still under prefers-reduced-motion.
 */
export function HeroSnake() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const boardCanvasRef = useRef<HTMLCanvasElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const simRef = useRef<SnakeLearnSim | null>(null);
  const loadedRef = useRef(false);
  const bestRef = useRef(0);
  const historyRef = useRef<number[]>([]);
  const manualOnRef = useRef(false);
  const manualStepRef = useRef<((dir: number) => void) | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);

  const [ready, setReady] = useState(false);
  const [curiousOpen, setCuriousOpen] = useState(false);
  const [manualOn, setManualOn] = useState(false);
  const [manualScore, setManualScore] = useState(0);
  const [manualLastScore, setManualLastScore] = useState<number | null>(null);
  const [panel, setPanel] = useState<PanelState>({
    games: 0,
    best: 0,
    currentScore: 0,
    history: [],
  });

  // Listen for open requests from the quiet hint or a desktop name click.
  useEffect(() => {
    const handler = () => {
      openerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setCuriousOpen(true);
    };
    window.addEventListener(CURIOUS_MODE_EVENT, handler);
    return () => window.removeEventListener(CURIOUS_MODE_EVENT, handler);
  }, []);

  // Fade the hero name/button layer out in place (no layout jump) while
  // curious mode is open; the class is removed on close and on unmount.
  useEffect(() => {
    if (!curiousOpen) {
      return;
    }
    document.documentElement.classList.add("curious-open");
    return () => document.documentElement.classList.remove("curious-open");
  }, [curiousOpen]);

  // Load the learned brain, stats and history once (deferred so the initial
  // render matches the server). Never throws on storage problems.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (loadedRef.current) {
        return;
      }
      loadedRef.current = true;
      let learnedQ: Float64Array | undefined;
      let games = 0;
      let best = 0;
      let history: number[] = [];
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
          if (
            typeof parsed.games === "number" &&
            Number.isFinite(parsed.games)
          ) {
            games = Math.max(0, Math.floor(parsed.games));
          }
          if (typeof parsed.best === "number" && Number.isFinite(parsed.best)) {
            best = Math.max(0, Math.floor(parsed.best));
          }
        }
        const rawHistory = window.localStorage.getItem(HISTORY_STORAGE_KEY);
        if (rawHistory) {
          const parsed = JSON.parse(rawHistory) as unknown;
          if (Array.isArray(parsed)) {
            history = parsed
              .filter(
                (value): value is number =>
                  typeof value === "number" &&
                  Number.isFinite(value) &&
                  value >= 0
              )
              .map((value) => Math.floor(value))
              .slice(-HISTORY_LIMIT);
          }
        }
      } catch {
        // Corrupted or blocked storage: start fresh.
      }
      bestRef.current = best;
      historyRef.current = history;
      simRef.current = new SnakeLearnSim({
        q: learnedQ,
        gamesPlayed: games,
        seed: (Date.now() % 2147483647) || 1,
      });
      setPanel({ games, best, currentScore: 0, history: [...history] });
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // The game engine: canvas layout, learning loop, drawing, curious-mode
  // wiring. Re-runs when curious mode opens/closes; the sim itself persists
  // in a ref so learning is never restarted.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    const simFromRef = simRef.current;
    if (!ready || !wrapper || !canvas || !simFromRef) {
      return;
    }
    const ctxFromCanvas = canvas.getContext("2d");
    if (!ctxFromCanvas) {
      return;
    }
    // Explicitly typed non-null locals: the hoisted draw/loop functions
    // below capture these, and narrowing does not cross closure boundaries.
    const sim: SnakeLearnSim = simFromRef;
    const ctx: CanvasRenderingContext2D = ctxFromCanvas;

    let cancelled = false;
    let rafId: number | null = null;
    let running = false;
    let lastTick = 0;
    let inView = true;
    let tabHidden = document.hidden;
    let pop: { x: number; y: number; at: number } | null = null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function computeLayout(
      container: HTMLElement,
      target: HTMLCanvasElement
    ): BoardLayout | null {
      const width = Math.max(0, Math.floor(container.clientWidth * dpr));
      const height = Math.max(0, Math.floor(container.clientHeight * dpr));
      target.width = width;
      target.height = height;
      if (width === 0 || height === 0) {
        return null;
      }
      const cell = Math.max(
        2,
        Math.floor(
          Math.min(width / SNAKE_GRID_COLS, height / SNAKE_GRID_ROWS)
        )
      );
      return {
        width,
        height,
        cell,
        offsetX: Math.floor((width - cell * SNAKE_GRID_COLS) / 2),
        offsetY: Math.floor((height - cell * SNAKE_GRID_ROWS) / 2),
      };
    }

    function drawScene(
      context: CanvasRenderingContext2D,
      layout: BoardLayout | null,
      now: number
    ) {
      if (!layout) {
        return;
      }
      const { width, height, cell, offsetX, offsetY } = layout;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = false;

      // Faint pixel grid.
      context.strokeStyle = "rgba(242, 242, 242, 0.06)";
      context.lineWidth = 1;
      context.beginPath();
      for (let col = 0; col <= SNAKE_GRID_COLS; col += 1) {
        const x = offsetX + col * cell + 0.5;
        context.moveTo(x, offsetY);
        context.lineTo(x, offsetY + SNAKE_GRID_ROWS * cell);
      }
      for (let row = 0; row <= SNAKE_GRID_ROWS; row += 1) {
        const y = offsetY + row * cell + 0.5;
        context.moveTo(offsetX, y);
        context.lineTo(offsetX + SNAKE_GRID_COLS * cell, y);
      }
      context.stroke();

      // Visible walls around the board (the grid boundary is the collision
      // wall, so the frame shows exactly where the snake must not go).
      const wallThickness = Math.max(2, Math.floor(cell * 0.14));
      context.strokeStyle = WALL_COLOR;
      context.lineWidth = wallThickness;
      context.strokeRect(
        offsetX + wallThickness / 2,
        offsetY + wallThickness / 2,
        SNAKE_GRID_COLS * cell - wallThickness,
        SNAKE_GRID_ROWS * cell - wallThickness
      );

      // Red apple; grows slightly with the score, up to a limit.
      if (sim.apple.x >= 0 && sim.apple.y >= 0) {
        const appleSize = cell * (0.55 + Math.min(sim.score, 30) * 0.008);
        context.fillStyle = APPLE_COLOR;
        context.fillRect(
          offsetX + sim.apple.x * cell + (cell - appleSize) / 2,
          offsetY + sim.apple.y * cell + (cell - appleSize) / 2,
          appleSize,
          appleSize
        );
      }

      // Lime green snake: bright head, slightly dimmer body squares.
      const inset = Math.max(1, Math.floor(cell * 0.12));
      sim.snake.forEach((segment, index) => {
        context.fillStyle = index === 0 ? SNAKE_HEAD_COLOR : SNAKE_BODY_COLOR;
        context.fillRect(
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
          context.globalAlpha = 1 - progress;
          context.strokeStyle = APPLE_COLOR;
          context.lineWidth = Math.max(1, Math.floor(cell * 0.1));
          context.strokeRect(
            offsetX + pop.x * cell + (cell - size) / 2,
            offsetY + pop.y * cell + (cell - size) / 2,
            size,
            size
          );
          context.globalAlpha = 1;
        }
      }
    }

    let boardLayout: BoardLayout | null = null;
    const boardCtx = curiousOpen
      ? boardCanvasRef.current?.getContext("2d") ?? null
      : null;

    function renderFrame(now: number) {
      if (curiousOpen) {
        if (boardCtx) {
          drawScene(boardCtx, boardLayout, now);
        }
      } else {
        drawScene(ctx, backgroundLayout, now);
      }
    }

    let backgroundLayout = computeLayout(wrapper, canvas);
    const backgroundObserver = new ResizeObserver(() => {
      backgroundLayout = computeLayout(wrapper, canvas);
      if (!curiousOpen) {
        renderFrame(performance.now());
      }
    });
    backgroundObserver.observe(wrapper);

    let boardObserver: ResizeObserver | null = null;
    if (curiousOpen) {
      const boardContainer = boardRef.current;
      if (boardContainer && boardCtx && boardCanvasRef.current) {
        boardLayout = computeLayout(boardContainer, boardCanvasRef.current);
        boardObserver = new ResizeObserver(() => {
          boardLayout = computeLayout(
            boardContainer,
            boardCanvasRef.current as HTMLCanvasElement
          );
          renderFrame(performance.now());
        });
        boardObserver.observe(boardContainer);
      }
      closeBtnRef.current?.focus();
    }

    function persist() {
      try {
        window.localStorage.setItem(
          Q_STORAGE_KEY,
          JSON.stringify(serializeSnakeQTable(sim.q))
        );
        window.localStorage.setItem(
          STATS_STORAGE_KEY,
          JSON.stringify({ games: sim.gamesPlayed, best: bestRef.current })
        );
        window.localStorage.setItem(
          HISTORY_STORAGE_KEY,
          JSON.stringify(historyRef.current)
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
      // Curious mode keeps its board running even if the hero scrolled away.
      return (
        (curiousOpen || inView) && !tabHidden && !reducedMotion && !cancelled
      );
    }

    function tick(now: number) {
      if (manualOnRef.current) {
        // The human is playing; the AI waits and learns nothing meanwhile.
        return;
      }
      const event = sim.step(undefined, true);
      if (event.ate && event.ateAt) {
        pop = { x: event.ateAt.x, y: event.ateAt.y, at: now };
      }
      if (event.ate) {
        const score = sim.score;
        setPanel((previous) =>
          previous.currentScore === score
            ? previous
            : { ...previous, currentScore: score }
        );
      }
      if (event.died) {
        if (event.score > bestRef.current) {
          bestRef.current = event.score;
        }
        historyRef.current = [...historyRef.current, event.score].slice(
          -HISTORY_LIMIT
        );
        persist();
        const games = sim.gamesPlayed;
        const best = bestRef.current;
        const history = [...historyRef.current];
        const currentScore = sim.score;
        setPanel((previous) => ({
          ...previous,
          games,
          best,
          currentScore,
          history,
        }));
      }
    }

    function manualStep(dir: number) {
      // Human move: plays the board but never updates the Q-table, the game
      // count or the best score (learn = false).
      const event = sim.step(dir, false);
      if (event.ate) {
        if (event.ateAt) {
          pop = { x: event.ateAt.x, y: event.ateAt.y, at: performance.now() };
        }
        setManualScore(sim.score);
      }
      if (event.died) {
        setManualLastScore(event.score);
        setManualScore(0);
      }
      renderFrame(performance.now());
    }
    manualStepRef.current = manualStep;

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
      renderFrame(now);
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

    const intersectionObserver = new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView || curiousOpen) {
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
        renderFrame(performance.now());
      } else {
        ensureRunning();
      }
    }
    motionQuery?.addEventListener("change", handleMotionChange);

    function handlePageHide() {
      persist();
    }
    window.addEventListener("pagehide", handlePageHide);

    renderFrame(performance.now());
    if (!reducedMotion) {
      ensureRunning();
    }

    return () => {
      cancelled = true;
      stop();
      backgroundObserver.disconnect();
      boardObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery?.removeEventListener("change", handleMotionChange);
      window.removeEventListener("pagehide", handlePageHide);
      manualStepRef.current = null;
      persist();
    };
  }, [curiousOpen, ready]);

  const closeCurious = useCallback(() => {
    setCuriousOpen(false);
    // Learning continues: hand the board back to the AI.
    if (manualOnRef.current) {
      manualOnRef.current = false;
      setManualOn(false);
      simRef.current?.reset();
      setManualScore(0);
      setManualLastScore(null);
      setPanel((previous) =>
        previous.currentScore === 0
          ? previous
          : { ...previous, currentScore: 0 }
      );
    }
    openerRef.current?.focus({ preventScroll: true });
  }, []);

  const toggleManual = useCallback(() => {
    const next = !manualOn;
    setManualOn(next);
    manualOnRef.current = next;
    const sim = simRef.current;
    if (sim) {
      // Fresh board so human and AI sessions stay cleanly separate.
      sim.reset();
      setManualScore(0);
      setManualLastScore(null);
      setPanel((previous) =>
        previous.currentScore === 0 ? previous : { ...previous, currentScore: 0 }
      );
    }
  }, [manualOn]);

  // Escape closes curious mode; arrow keys steer in "play yourself" mode
  // (and must not scroll the page while it is on).
  useEffect(() => {
    if (!curiousOpen) {
      return;
    }
    const directionByKey: Record<string, number> = {
      ArrowUp: 0,
      ArrowRight: 1,
      ArrowDown: 2,
      ArrowLeft: 3,
    };
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCurious();
        return;
      }
      if (!manualOnRef.current) {
        return;
      }
      const dir = directionByKey[event.key];
      if (dir !== undefined) {
        event.preventDefault();
        manualStepRef.current?.(dir);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [curiousOpen, closeCurious]);

  const handleBoardPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (!manualOn) {
      return;
    }
    swipeRef.current = { x: event.clientX, y: event.clientY };
  };

  const handleBoardPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || !manualOn) {
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) {
      return;
    }
    const dir =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    manualStepRef.current?.(dir);
  };

  return (
    <>
      <div
        ref={wrapperRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 select-none overflow-hidden opacity-30"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        <span className="absolute bottom-2 right-3 font-mono text-[10px] uppercase tracking-wider text-[#999999]">
          games played {panel.games} · best {panel.best}
        </span>
      </div>

      {curiousOpen && (
        <div
          role="dialog"
          aria-label="Curious mode: the learning snake"
          className="curious-overlay absolute inset-0 z-20 flex flex-col gap-2 bg-[#0e0e0e] p-3 sm:gap-3 sm:p-4"
        >
          <div className="flex shrink-0 items-center justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#999999]">
              curious mode
            </p>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeCurious}
              aria-label="Close curious mode"
              className="inline-flex h-11 w-11 items-center justify-center rounded border border-[#2e2e2e] bg-[#1a1a1a] text-xl leading-none text-[#f2f2f2] transition-colors duration-150 hover:border-[#ffb800] hover:text-[#ffb800]"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <div
            ref={boardRef}
            className="relative min-h-[120px] flex-1 overflow-hidden rounded border border-[#2e2e2e] bg-[#0e0e0e]"
            style={{ touchAction: "none" }}
            onPointerDown={handleBoardPointerDown}
            onPointerUp={handleBoardPointerUp}
            onPointerCancel={() => {
              swipeRef.current = null;
            }}
          >
            <canvas ref={boardCanvasRef} className="block h-full w-full" />
          </div>

          <div className="shrink-0 space-y-0.5 text-center">
            <p className="text-xs text-[#f2f2f2] sm:text-sm">
              The longer you stay, the better it gets.
            </p>
            <p className="text-[11px] text-[#999999]">
              This snake is learning by itself, in your browser.
            </p>
          </div>

          <div className="shrink-0 space-y-0.5">
            <p className="text-center font-mono text-[11px] tabular-nums text-[#f2f2f2]">
              games played {panel.games} · current score {panel.currentScore} ·
              best {panel.best}
            </p>
            {manualOn && (
              <p className="text-center font-mono text-[11px] tabular-nums text-[#32cd32]">
                your score {manualScore}
                {manualLastScore !== null
                  ? ` · your last run ${manualLastScore}`
                  : ""}
              </p>
            )}
          </div>

          <div className="mx-auto w-full max-w-xs shrink-0 sm:max-w-sm">
            <ScoreChart history={panel.history} />
            {panel.history.length >= 2 && (
              <p className="text-center text-[10px] text-[#999999]">
                average score over the last {panel.history.length} games
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={toggleManual}
              aria-pressed={manualOn}
              className="inline-flex min-h-11 items-center justify-center rounded border border-[#32cd32] px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#32cd32] transition-colors duration-150 hover:bg-[#32cd32] hover:text-[#0e0e0e] sm:text-xs"
            >
              {manualOn ? "let it learn again" : "play yourself"}
            </button>
            {manualOn && (
              <p className="text-center text-[10px] text-[#999999]">
                arrow keys or swipe to steer · your moves never change what it
                has learned
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}