/**
 * Tabular Q-learning snake for the self-playing background game behind the
 * home-page name. Pure logic only — no DOM, no libraries — so the same code
 * runs in the browser and in the Node tests.
 *
 * State (576 total, kept small so learning is fast on a phone):
 *  - current heading (4)
 *  - 4-bit danger mask: which directions hit a wall or the body (16)
 *  - apple position relative to the head, translation-invariant (9)
 * Actions: 0 up, 1 right, 2 down, 3 left.
 *
 * Rewards: +10 for eating, -10 for crashing or timing out, and small
 * distance shaping (±0.5 per step closer/farther, -0.05 per step) so early
 * games already trend toward the apple and learning shows up quickly.
 */

export const SNAKE_GRID_COLS = 16;
export const SNAKE_GRID_ROWS = 10;

/** Directions: 0 up, 1 right, 2 down, 3 left. */
export const SNAKE_DIRECTIONS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
] as const;

/** 4 headings × 16 danger masks × 9 apple buckets = 576 states × 4 actions. */
export const SNAKE_STATE_COUNT = 4 * 16 * 9;
export const SNAKE_Q_LENGTH = SNAKE_STATE_COUNT * 4;

/** Deterministic seedable RNG (mulberry32) so tests are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSnakeQTable(): Float64Array {
  return new Float64Array(SNAKE_Q_LENGTH);
}

/** Plain-array form used for localStorage (wrapped in try/catch by caller). */
export function serializeSnakeQTable(q: Float64Array): number[] {
  return Array.from(q);
}

export function deserializeSnakeQTable(values: unknown): Float64Array | null {
  if (!Array.isArray(values) || values.length !== SNAKE_Q_LENGTH) {
    return null;
  }
  for (const value of values) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return null;
    }
  }
  return Float64Array.from(values as number[]);
}

export interface SnakePoint {
  x: number;
  y: number;
}

export interface SnakeStepEvent {
  ate: boolean;
  died: boolean;
  /** Score at the moment of this event (final score when the game ended). */
  score: number;
  /** Where the apple was eaten, for the pop animation. */
  ateAt: SnakePoint | null;
}

export interface SnakeSimOptions {
  cols?: number;
  rows?: number;
  seed?: number;
  /** Reuse a previously learned table (from localStorage). */
  q?: Float64Array;
  /** Games already played, so epsilon keeps decaying across visits. */
  gamesPlayed?: number;
  alpha?: number;
  gamma?: number;
  maxStepsPerGame?: number;
}

export class SnakeLearnSim {
  readonly cols: number;
  readonly rows: number;
  readonly alpha: number;
  readonly gamma: number;
  readonly maxStepsPerGame: number;
  q: Float64Array;
  gamesPlayed: number;
  /** Snake body, head first. */
  snake: SnakePoint[];
  dir: number;
  apple: SnakePoint;
  score: number;
  stepsThisGame: number;
  private rng: () => number;

  constructor(options: SnakeSimOptions = {}) {
    this.cols = options.cols ?? SNAKE_GRID_COLS;
    this.rows = options.rows ?? SNAKE_GRID_ROWS;
    this.alpha = options.alpha ?? 0.2;
    this.gamma = options.gamma ?? 0.9;
    this.maxStepsPerGame = options.maxStepsPerGame ?? 1200;
    this.q = options.q ?? createSnakeQTable();
    this.gamesPlayed = options.gamesPlayed ?? 0;
    this.rng = mulberry32(options.seed ?? 1);
    this.snake = [];
    this.dir = 1;
    this.apple = { x: 0, y: 0 };
    this.score = 0;
    this.stepsThisGame = 0;
    this.reset();
  }

  /** Explores early, settles into the learned policy; floor keeps it alive. */
  get epsilon(): number {
    return Math.max(0.05, Math.pow(0.97, this.gamesPlayed));
  }

  reset(): void {
    const centerX = Math.floor(this.cols / 2);
    const centerY = Math.floor(this.rows / 2);
    this.snake = [
      { x: centerX, y: centerY },
      { x: centerX - 1, y: centerY },
      { x: centerX - 2, y: centerY },
    ];
    this.dir = 1;
    this.score = 0;
    this.stepsThisGame = 0;
    this.spawnApple();
  }

  private isWall(x: number, y: number): boolean {
    return x < 0 || y < 0 || x >= this.cols || y >= this.rows;
  }

  private cellKey(x: number, y: number): number {
    return y * this.cols + x;
  }

  private spawnApple(): void {
    const occupied = new Set(
      this.snake.map((segment) => this.cellKey(segment.x, segment.y))
    );
    const free: number[] = [];
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x < this.cols; x += 1) {
        const key = this.cellKey(x, y);
        if (!occupied.has(key)) {
          free.push(key);
        }
      }
    }
    if (free.length === 0) {
      // Board completely filled: park the apple off-grid (practically never
      // happens on a 16x10 board) so dist math stays finite.
      this.apple = { x: -1, y: -1 };
      return;
    }
    const pick = free[Math.floor(this.rng() * free.length)];
    this.apple = { x: pick % this.cols, y: Math.floor(pick / this.cols) };
  }

  /** Bit i is set when moving direction i would hit a wall or the body. */
  private dangerMask(): number {
    const head = this.snake[0];
    // The tail tip moves away this tick unless we eat, so it is safe to enter.
    const body = this.snake.slice(0, -1);
    let mask = 0;
    for (let dir = 0; dir < 4; dir += 1) {
      const nx = head.x + SNAKE_DIRECTIONS[dir].x;
      const ny = head.y + SNAKE_DIRECTIONS[dir].y;
      if (this.isWall(nx, ny)) {
        mask |= 1 << dir;
        continue;
      }
      if (body.some((segment) => segment.x === nx && segment.y === ny)) {
        mask |= 1 << dir;
      }
    }
    return mask;
  }

  private appleBucket(): number {
    const head = this.snake[0];
    const dx = Math.sign(this.apple.x - head.x);
    const dy = Math.sign(this.apple.y - head.y);
    return (dx + 1) * 3 + (dy + 1);
  }

  private encodeState(): number {
    return (this.dir * 16 + this.dangerMask()) * 9 + this.appleBucket();
  }

  /** Epsilon-greedy action choice; greedy ties break toward the lowest index. */
  chooseAction(): number {
    const state = this.encodeState();
    if (this.rng() < this.epsilon) {
      return Math.floor(this.rng() * 4);
    }
    let best = 0;
    let bestValue = this.q[state * 4];
    for (let action = 1; action < 4; action += 1) {
      const value = this.q[state * 4 + action];
      if (value > bestValue) {
        bestValue = value;
        best = action;
      }
    }
    return best;
  }

  /** A snake can never reverse straight into its own neck. */
  private resolveDirection(action: number): number {
    if (action === (this.dir + 2) % 4) {
      return this.dir;
    }
    return action;
  }

  /**
   * Takes one step with the given action (or the learned policy when omitted)
   * and updates the Q-table. Ends the game (resetting the board but keeping
   * the learned table) on a crash or step timeout.
   *
   * Pass `learn = false` for human "play yourself" moves: the board still
   * plays (growth, apples, crashes) but the Q-table, game count and learned
   * stats are never touched.
   */
  step(action?: number, learn: boolean = true): SnakeStepEvent {
    const chosen = action ?? this.chooseAction();
    const state = this.encodeState();
    const dir = this.resolveDirection(chosen);
    const head = this.snake[0];
    const nx = head.x + SNAKE_DIRECTIONS[dir].x;
    const ny = head.y + SNAKE_DIRECTIONS[dir].y;
    const distBefore =
      Math.abs(this.apple.x - head.x) + Math.abs(this.apple.y - head.y);

    const willEat = nx === this.apple.x && ny === this.apple.y;
    const bodyToCheck = willEat ? this.snake : this.snake.slice(0, -1);
    const died =
      this.isWall(nx, ny) ||
      bodyToCheck.some((segment) => segment.x === nx && segment.y === ny);

    if (died) {
      if (learn) {
        const qIndex = state * 4 + chosen;
        this.q[qIndex] += this.alpha * (-10 - this.q[qIndex]);
        this.gamesPlayed += 1;
      }
      const event: SnakeStepEvent = {
        ate: false,
        died: true,
        score: this.score,
        ateAt: null,
      };
      this.reset();
      return event;
    }

    // Move.
    this.snake.unshift({ x: nx, y: ny });
    if (!willEat) {
      this.snake.pop();
    }
    this.dir = dir;
    this.stepsThisGame += 1;

    let reward: number;
    let ateAt: SnakePoint | null = null;
    if (willEat) {
      this.score += 1;
      reward = 10;
      ateAt = { x: nx, y: ny };
      this.spawnApple();
    } else {
      const distAfter =
        Math.abs(this.apple.x - nx) + Math.abs(this.apple.y - ny);
      reward = (distBefore - distAfter) * 0.5 - 0.05;
    }

    if (this.stepsThisGame >= this.maxStepsPerGame) {
      // Timeout counts as a loss so aimless wandering cannot loop forever.
      if (learn) {
        const qIndex = state * 4 + chosen;
        this.q[qIndex] += this.alpha * (-10 - this.q[qIndex]);
        this.gamesPlayed += 1;
      }
      const event: SnakeStepEvent = {
        ate: willEat,
        died: true,
        score: this.score,
        ateAt: null,
      };
      this.reset();
      return event;
    }

    if (learn) {
      const nextState = this.encodeState();
      let maxNext = 0;
      for (let action = 0; action < 4; action += 1) {
        maxNext = Math.max(maxNext, this.q[nextState * 4 + action]);
      }
      const qIndex = state * 4 + chosen;
      this.q[qIndex] +=
        this.alpha * (reward + this.gamma * maxNext - this.q[qIndex]);
    }

    return { ate: willEat, died: false, score: this.score, ateAt };
  }
}