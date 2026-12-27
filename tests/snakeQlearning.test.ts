import assert from "node:assert/strict";
import test from "node:test";
import {
  SNAKE_Q_LENGTH,
  SnakeLearnSim,
  createSnakeQTable,
  deserializeSnakeQTable,
  serializeSnakeQTable,
} from "../src/lib/snakeGame.ts";

function average(values: number[]): number {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

/** Plays `games` full games and returns the score of each. */
function playGames(sim: SnakeLearnSim, games: number): number[] {
  const scores: number[] = [];
  for (let game = 0; game < games; game += 1) {
    sim.reset();
    let guard = 0;
    while (guard < 2000) {
      const event = sim.step();
      guard += 1;
      if (event.died) {
        scores.push(event.score);
        break;
      }
    }
  }
  return scores;
}

test("tabular Q-learning improves the average score over many games", () => {
  const sim = new SnakeLearnSim({ seed: 20261227 });
  const scores = playGames(sim, 400);

  assert.equal(scores.length, 400);
  const early = average(scores.slice(0, 100));
  const late = average(scores.slice(-100));
  assert.ok(
    late > early,
    `expected late average (${late.toFixed(2)}) to beat early (${early.toFixed(2)})`
  );
  assert.ok(late >= 3, `expected a decent late average, got ${late.toFixed(2)}`);

  // The table must actually contain learned (non-zero) values.
  assert.ok(
    sim.q.some((value) => value !== 0),
    "expected the Q-table to have learned values"
  );
});

test("eating grows the snake by one and respawns the apple on a free cell", () => {
  const sim = new SnakeLearnSim({ seed: 7 });
  let sawEat = false;

  for (let game = 0; game < 300 && !sawEat; game += 1) {
    sim.reset();
    const lengthBefore = sim.snake.length;
    let guard = 0;
    while (guard < 2000) {
      const event = sim.step();
      guard += 1;
      if (event.ate) {
        assert.equal(sim.snake.length, lengthBefore + 1);
        const occupied = new Set(
          sim.snake.map((segment) => `${segment.x},${segment.y}`)
        );
        assert.equal(
          occupied.has(`${sim.apple.x},${sim.apple.y}`),
          false,
          "apple must respawn on a free cell"
        );
        sawEat = true;
        break;
      }
      if (event.died) {
        break;
      }
    }
  }

  assert.ok(sawEat, "expected the snake to eat at least once");
});

test("the snake never reverses into its own neck", () => {
  const sim = new SnakeLearnSim({ seed: 9 });
  const headBefore = { ...sim.snake[0] };
  const dirBefore = sim.dir;

  // Action 3 is "left" while the snake starts heading right (action 1).
  const event = sim.step(3);

  assert.equal(event.died, false);
  assert.equal(sim.dir, dirBefore, "reversal must resolve to the current heading");
  assert.equal(sim.snake[0].x, headBefore.x + 1);
  assert.equal(sim.snake[0].y, headBefore.y);
});

test("crashing ends the game, counts it, and keeps the learned table", () => {
  const learned = createSnakeQTable();
  learned[123] = 4;
  const sim = new SnakeLearnSim({ seed: 11, q: learned });

  // Steer straight into the left wall from the middle of the board.
  let ended = false;
  let guard = 0;
  while (guard < 2000) {
    const event = sim.step(3);
    guard += 1;
    if (event.died) {
      ended = true;
      break;
    }
  }

  assert.ok(ended, "steering into a wall must end the game");
  assert.equal(sim.gamesPlayed, 1);
  assert.equal(sim.q[123], 4, "unrelated Q values must survive a crash");
  assert.ok(sim.snake.length >= 3, "the board restarts with a fresh snake");
});

test("Q-table serialization round-trips and rejects bad data", () => {
  const q = createSnakeQTable();
  q[3] = 1.5;
  q[SNAKE_Q_LENGTH - 1] = -2.25;

  const copy = deserializeSnakeQTable(serializeSnakeQTable(q));
  assert.ok(copy);
  assert.equal(copy.length, SNAKE_Q_LENGTH);
  assert.equal(copy[3], 1.5);
  assert.equal(copy[SNAKE_Q_LENGTH - 1], -2.25);

  assert.equal(deserializeSnakeQTable([1, 2, 3]), null);
  assert.equal(deserializeSnakeQTable(["nope"]), null);
  assert.equal(deserializeSnakeQTable(null), null);
});

test("manual play (learn=false) never changes the learned table or game count", () => {
  const learned = createSnakeQTable();
  learned[10] = 2;
  const sim = new SnakeLearnSim({ seed: 21, q: learned });
  const tableBefore = Array.from(sim.q);
  const gamesBefore = sim.gamesPlayed;

  // Steer into a wall on purpose; the game must still end and reset.
  let sawCrash = false;
  for (let step = 0; step < 100; step += 1) {
    const event = sim.step(3, false);
    if (event.died) {
      sawCrash = true;
      break;
    }
  }

  assert.ok(sawCrash, "steering into a wall must still end a manual game");
  assert.deepEqual(Array.from(sim.q), tableBefore, "Q-table must be untouched");
  assert.equal(sim.gamesPlayed, gamesBefore, "manual crashes must not count");
  assert.ok(sim.snake.length >= 3, "the board restarts after a manual crash");
});

test("epsilon decays with games played but keeps a small exploration floor", () => {
  const sim = new SnakeLearnSim({ seed: 13 });
  assert.ok(sim.epsilon > 0.9, "a fresh brain should explore almost randomly");

  sim.gamesPlayed = 500;
  assert.ok(sim.epsilon <= 0.0501, "epsilon should settle at its floor");
  assert.ok(sim.epsilon >= 0.05);
});