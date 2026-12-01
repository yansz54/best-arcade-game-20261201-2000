// The screenshot scenes behind ?shot=cover|powerup|boss|gameover. Each one plays the
// real rules forward from a fresh world with a fixed seed, steered by a simple
// autopilot (dodge the nearest bullet, chase the nearest enemy, fire always), so the
// frame is what a real game looks like and the same seed always gives the same frame.
// The cover is staged at wave 7 with a burst of extra enemies and bullets so the
// frame is the busiest mid-action moment, never a menu or an empty state.
import { FIELD, STEP, SHOT_SEED } from './config.js';
import { createRandom } from './random.js';
import { createWorld, startWave, spawnBossNow, stepWorld, EVENT_OVER, applyPowerup } from './world.js';
import { spawnEnemy } from './enemies.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/**
 * The autopilot: pick a movement direction for this step. `reckless` chases the
 * nearest enemy and never dodges, so it dies quickly (the game-over scene).
 */
function autopilot(state, reckless) {
  const p = state.player;
  if (!p.alive) return { dir: null, aim: { x: p.x, y: p.y - 100 }, firing: false, dash: false, bomb: false };

  // Dodge: the nearest enemy bullet that will cross the player's row soon.
  let dodgeX = 0;
  if (!reckless) {
    let threat = null;
    let threatT = Infinity;
    for (const b of state.eBullets) {
      if (b.vy <= 0) continue;
      const t = (p.y - b.y) / b.vy;
      if (t < 0 || t > 0.45) continue;
      const bx = b.x + b.vx * t;
      if (Math.abs(bx - p.x) < 46 && t < threatT) {
        threat = b;
        threatT = t;
      }
    }
    if (threat) dodgeX = threat.x >= p.x ? -1 : 1;
    // And keep clear of enemies closing in.
    for (const e of state.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (Math.abs(dx) < 50 && dy > -80 && dy < 60) dodgeX = dx >= 0 ? -1 : 1;
    }
  }

  // Chase: the nearest living enemy, to keep the guns on it.
  let target = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) {
      bestD = d;
      target = e;
    }
  }
  const aim = target ? { x: target.x, y: target.y } : { x: p.x, y: p.y - 200 };

  let mx = dodgeX;
  let my = 0;
  if (target && !reckless) {
    if (Math.abs(target.x - p.x) > 26) mx = target.x > p.x ? 1 : -1;
    if (p.y > FIELD.height - 130) my = -1;
    else if (p.y < FIELD.height - 260) my = 1;
  }
  if (reckless && target) {
    mx = target.x > p.x ? 1 : target.x < p.x ? -1 : 0;
    my = target.y > p.y ? 1 : target.y < p.y ? -1 : 0;
  }
  const len = Math.hypot(mx, my);
  const dir = len > 0 ? { x: mx / len, y: my / len } : null;
  return { dir, aim, firing: true, dash: false, bomb: false };
}

function runSteps(state, seconds, reckless) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const ev = stepWorld(state, STEP, autopilot(state, reckless));
    if (ev & EVENT_OVER) return true;
  }
  return state.over;
}

/** A world with the fixed shot seed and silent audio (screenshots need no sound). */
function freshShotWorld() {
  const rng = createRandom(SHOT_SEED);
  const silentAudio = {
    shoot() {}, enemyShoot() {}, hit() {}, explode() {}, graze() {}, powerup() {},
    bomb() {}, waveClear() {}, bossWarn() {}, playerDown() {}, gameOver() {}, dash() {},
  };
  const world = createWorld(rng, silentAudio);
  world.best = 0;
  return world;
}

/** Extra enemies + enemy bullets dropped into a staged scene for density. */
function densityBurst(world) {
  const types = ['chaser', 'weaver', 'splitter', 'sniper', 'dasher', 'shielded'];
  for (let i = 0; i < 9; i++) {
    const type = types[i % types.length];
    const x = 60 + ((i * 97) % 840);
    const y = 90 + ((i * 53) % 220);
    world.enemies.push(spawnEnemy(type, x, y, world.wave, world.rng));
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    world.eBullets.push({
      x: 480 + Math.cos(a) * 180,
      y: 260 + Math.sin(a) * 120,
      vx: Math.cos(a) * 60,
      vy: 120 + Math.sin(a) * 60,
      radius: 6,
      grazed: false,
    });
  }
  for (let i = 0; i < 5; i++) {
    world.enemies.push(spawnEnemy('chaser', 120 + i * 170, 320, world.wave, world.rng));
  }
}

/** A staged scene's autopilot may die mid-scene; put the skiff back on 3 lives so
 * the frame shows a live game, keeping the score and wave the play earned. */
function reviveForShot(world) {
  if (world.over || !world.player.alive) {
    world.over = false;
    world.player.alive = true;
    world.player.x = FIELD.width / 2;
    world.player.y = FIELD.height - 90;
    world.player.vx = 0;
    world.player.vy = 0;
  }
  world.lives = 3;
  world.player.invuln = 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * cover: wave 7, 6s of play, then a density burst and one more beat.
 * powerup: wave 5 with spread + magnet running and a high combo.
 * boss: wave 10, the Tide King mid-fight with its bullet rings out.
 * gameover: the reckless autopilot plays until the last life is gone.
 */
export function stageShot(name, world) {
  const fresh = freshShotWorld();
  for (const k of Object.keys(fresh)) world[k] = fresh[k];
  world.player = fresh.player;

  if (name === 'powerup') {
    world.wave = 5;
    startWave(world);
    applyPowerup(world, 'spread');
    applyPowerup(world, 'magnet');
    world.combo = 28;
    world.mult = 8;
    world.comboTimer = 3;
    world.lives = 99;
    runSteps(world, 4.5, false);
    densityBurst(world);
    runSteps(world, 0.25, false);
    reviveForShot(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'boss') {
    world.wave = 10;
    startWave(world);
    // Skip the trickle: the boss joins at once, on top of a few escorts.
    world.spawnQueue = [];
    spawnBossNow(world);
    for (let i = 0; i < 4; i++) {
      world.enemies.push(spawnEnemy('weaver', 120 + i * 220, 90, world.wave, world.rng));
    }
    world.lives = 99;
    applyPowerup(world, 'spread');
    applyPowerup(world, 'rapid');
    runSteps(world, 6.5, false);
    reviveForShot(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'gameover') {
    startWave(world);
    const dead = runSteps(world, 180, true);
    if (!dead) {
      // The reckless pilot survived the cap: finish it with aimed fire from above.
      for (let i = 0; i < 6 && !world.over; i++) {
        world.eBullets.push({ x: world.player.x, y: world.player.y - 12, vx: 0, vy: 400, radius: 6, grazed: false });
        stepWorld(world, STEP, autopilot(world, true));
      }
    }
    return { screen: SCREEN_OVER };
  }
  // cover (default): wave 7, the busiest mid-action moment.
  world.wave = 7;
  startWave(world);
  applyPowerup(world, 'spread');
  applyPowerup(world, 'rapid');
  world.lives = 99;
  runSteps(world, 6, false);
  densityBurst(world);
  runSteps(world, 0.4, false);
  reviveForShot(world);
  return { screen: SCREEN_PLAY };
}
