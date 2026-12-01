// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
// Mouse position is the aim; keyboard steers. ?seed=N fixes the spawn pattern.
// ?shot=cover|powerup|boss|gameover (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, SHOT_SEED, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, resetWorld, stepWorld, spendCredit, EVENT_HIT, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE, ACTION_DASH, ACTION_BOMB, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { spawnEnemy, updateEnemy } from './enemies.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(shot ? SHOT_SEED : seed), audio);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // A read-only handle for automated checks (and nothing else).
  window.__neonTide = { world, screen: scene.screen, best: world.best };
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, world.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  world.best = best;
  let accumulator = 0;
  let last = performance.now();

  // The title screen's backdrop: a gentle drift of weavers across the tide.
  for (let i = 0; i < 6; i++) {
    world.enemies.push(spawnEnemy('weaver', 80 + i * 140, 60 + (i % 3) * 140, 1, world.rng));
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    resetWorld(world);
    world.best = best;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. 3 lives, wave 1.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.score > best) {
      best = world.score;
      world.best = best;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.score}. Best ${best}.`);
  }

  function restart() {
    // Instant restart: a credit buys a fresh run from wave 1; with none left the
    // same key restarts anyway, so a restart is never more than one press away.
    audio.unlock();
    if (!spendCredit(world)) resetWorld(world);
    world.best = best;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. 3 lives, wave 1.');
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      restart();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      if (screen === SCREEN_OVER) restart();
      else startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function aimPoint() {
    const m = input.mouse;
    if (m.inside) return renderer.toField(m.x, m.y);
    return { x: world.player.x, y: world.player.y - 200 };
  }

  /** One fixed step. `actions` is this frame's edge input; only the first step of a frame sees it. */
  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.time += STEP;
      for (const e of world.enemies) updateEnemy(e, STEP, world);
      world.enemies = world.enemies.filter((e) => e.y < 700);
      while (world.enemies.length < 6) {
        world.enemies.push(spawnEnemy('weaver', world.rng.range(60, 900), -30, 1, world.rng));
      }
      return;
    }
    const controls = {
      dir: input.direction(),
      aim: aimPoint(),
      firing: input.isFiring(),
      dash: Boolean(actions & ACTION_DASH),
      bomb: Boolean(actions & ACTION_BOMB),
    };
    const events = stepWorld(world, STEP, controls);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(world.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.lives} lives left.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the swarm play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A read-only handle for automated play-tests (and nothing else).
  window.__neonTide = {
    world,
    get screen() { return screen; },
    get best() { return best; },
  };

  announce('Neon Tide. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
