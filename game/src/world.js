// The world: one game state, its waves, its collisions and its scoring. This is the
// rules file — render.js only draws what is here, and main.js only steps it.
// Event flags returned by step(): EVENT_HIT when the player lost a life,
// EVENT_OVER when the last life is gone, EVENT_WAVE when a wave clears.
import {
  FIELD, STEP, PLAYER, COMBO, ENEMY_TYPES, POWERUPS, POWERUP_DROP_CHANCE,
  WAVE_CLEAR_BONUS, GEM_SCORE, GRAZE_SCORE, unlockedTypes, waveBudget,
  isBossWave, spawnInterval,
} from './config.js';
import { spawnEnemy, spawnBoss, splitMinis, updateEnemy } from './enemies.js';
import { firePlayerBullets, updateBullets, dropGem, dropPowerup, updatePickups } from './bullets.js';
import { createFx, burst, trail, floatText, addShake, addHitStop, updateFx } from './particles.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;

/** A fresh state: score 0, 3 lives, 2 credits, wave 1 about to spawn. */
export function createWorld(rng, audio) {
  const state = {
    rng,
    audio,
    time: 0,
    score: 0,
    best: 0,
    combo: 0,
    comboTimer: 0,
    mult: 1,
    lives: PLAYER.startLives,
    credits: PLAYER.startCredits,
    wave: 1,
    waveState: 'spawning',
    spawnQueue: [],
    spawnTimer: 0,
    boss: null,
    bossWarned: false,
    kills: 0,
    grazeCount: 0,
    gemsCollected: 0,
    bombs: 1,
    deathCause: '',
    deaths: 0,
    over: false,
    fx: createFx(),
    player: freshPlayer(),
    enemies: [],
    pBullets: [],
    eBullets: [],
    gems: [],
    powerups: [],
    powerTimers: { spread: 0, magnet: 0, slow: 0, rapid: 0 },
    shield: false,
    slowmo: 1,
  };
  return state;
}

function freshPlayer() {
  return {
    x: FIELD.width / 2, y: FIELD.height - 90,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fireCd: 0,
    dashCd: 0,
    dashTime: 0,
    dashDir: { x: 0, y: -1 },
    invuln: 0,
    alive: true,
  };
}

/** Start over from wave 1 with a fresh score (credits stay spent). */
export function resetWorld(state) {
  const keepBest = state.best;
  const keepCredits = state.credits;
  const fresh = createWorld(state.rng, state.audio);
  Object.assign(state, fresh, { best: keepBest, credits: keepCredits });
  state.player = freshPlayer();
  startWave(state);
}

/** Queue a wave's enemies (and its boss, every 5th wave). */
export function startWave(state) {
  const wave = state.wave;
  const types = unlockedTypes(wave);
  const budget = waveBudget(wave);
  state.spawnQueue = [];
  for (let i = 0; i < budget; i++) {
    state.spawnQueue.push(state.rng.pick(types));
  }
  state.waveState = 'spawning';
  state.spawnTimer = 0.4;
  state.boss = null;
  state.bossWarned = false;
  if (isBossWave(wave)) {
    state.bossWarned = true;
    state.audio.bossWarn();
    floatText(state.fx, FIELD.width / 2, 200, '⚠ TIDE KING APPROACHES ⚠', '#f72585', true);
  }
}

function spawnFromQueue(state) {
  const type = state.spawnQueue.shift();
  const x = state.rng.range(50, FIELD.width - 50);
  state.enemies.push(spawnEnemy(type, x, -30, state.wave, state.rng));
}

/** Put the wave's boss on the field now (used by the boss screenshot scene). */
export function spawnBossNow(state) {
  state.boss = spawnBoss(state.wave, state.rng);
  state.enemies.push(state.boss);
  floatText(state.fx, FIELD.width / 2, 170, 'TIDE KING — WAVE ' + state.wave, '#f72585', true);
}

/** The combo multiplier from the current combo count: +1 every 4 kills, capped at x16. */
function comboMult(combo) {
  return Math.min(COMBO.maxMult, 1 + Math.floor(combo / COMBO.killsPerStep));
}

function addScore(state, base, x, y, label) {
  const pts = base * state.mult;
  state.score += pts;
  if (label !== false) floatText(state.fx, x, y, '+' + pts, '#7df9ff');
  return pts;
}

function bumpCombo(state) {
  state.combo += 1;
  state.comboTimer = COMBO.windowSeconds;
  state.mult = comboMult(state.combo);
}

/** Apply a power-up pickup. Bomb and shield act at once; the rest run on timers. */
export function applyPowerup(state, kind) {
  const def = POWERUPS[kind];
  if (kind === 'bomb') {
    detonateBomb(state);
    floatText(state.fx, state.player.x, state.player.y - 40, 'TIDE BOMB!', '#ff8500', true);
    return;
  }
  if (kind === 'shield') {
    state.shield = true;
    floatText(state.fx, state.player.x, state.player.y - 40, 'SHIELD UP', '#90e0ef', true);
    return;
  }
  if (def.duration > 0) state.powerTimers[kind] = def.duration;
  floatText(state.fx, state.player.x, state.player.y - 40, def.name + '!', def.colour, true);
}

/** The tide bomb: clears every enemy bullet and wounds every enemy on screen. */
export function detonateBomb(state) {
  for (const b of state.eBullets) {
    burst(state.fx, b.x, b.y, '#ff8500', 3, 120);
  }
  state.eBullets = [];
  for (const e of state.enemies) damageEnemy(state, e, 6, true);
  addShake(state.fx, 0.7);
  addHitStop(state.fx, 0.09);
  state.audio.bomb();
  burst(state.fx, state.player.x, state.player.y, '#ff8500', 40, 420);
}

/** Hurt an enemy; a shielded one loses its shield first. Returns true when it died. */
function damageEnemy(state, enemy, dmg, silent = false) {
  if (enemy.shield > 0) {
    enemy.shield -= dmg;
    burst(state.fx, enemy.x, enemy.y, '#adb5bd', 6, 160);
    return false;
  }
  enemy.hp -= dmg;
  if (enemy.hp > 0) {
    burst(state.fx, enemy.x, enemy.y, enemy.colour, 3, 140);
    return false;
  }
  killEnemy(state, enemy, silent);
  return true;
}

function killEnemy(state, enemy, silent = false) {
  enemy.dead = true;
  state.kills += 1;
  bumpCombo(state);
  addScore(state, enemy.score, enemy.x, enemy.y);
  burst(state.fx, enemy.x, enemy.y, enemy.colour, enemy.type === 'boss' ? 60 : 16, enemy.type === 'boss' ? 420 : 260);
  addShake(state.fx, enemy.type === 'boss' ? 0.9 : 0.18);
  if (enemy.type === 'boss') addHitStop(state.fx, 0.12);
  state.audio.explode();
  dropGem(state, enemy.x, enemy.y, state.rng);
  if (enemy.type === 'splitter') {
    for (const mini of splitMinis(enemy, state.rng)) state.enemies.push(mini);
  }
  if (enemy.type === 'boss') {
    state.boss = null;
    for (let i = 0; i < 3; i++) dropPowerup(state, enemy.x + (i - 1) * 40, enemy.y, state.rng);
  } else if (!silent && state.rng.next() < POWERUP_DROP_CHANCE) {
    dropPowerup(state, enemy.x, enemy.y, state.rng);
  }
}

/** The player is hit by `cause`: shield absorbs it, else a life is lost. */
function hurtPlayer(state, cause) {
  const p = state.player;
  if (p.invuln > 0 || !p.alive) return 0;
  if (state.shield) {
    state.shield = false;
    p.invuln = 1.2;
    burst(state.fx, p.x, p.y, '#90e0ef', 22, 300);
    floatText(state.fx, p.x, p.y - 40, 'SHIELD DOWN', '#90e0ef', true);
    state.audio.hit();
    return 0;
  }
  state.lives -= 1;
  state.deaths += 1;
  state.deathCause = cause;
  state.combo = 0;
  state.mult = 1;
  burst(state.fx, p.x, p.y, '#00f5d4', 40, 380);
  addShake(state.fx, 1);
  addHitStop(state.fx, 0.14);
  state.audio.playerDown();
  if (state.lives > 0) {
    p.invuln = PLAYER.invulnTime;
    p.x = FIELD.width / 2;
    p.y = FIELD.height - 90;
    p.vx = 0;
    p.vy = 0;
    return EVENT_HIT;
  }
  p.alive = false;
  state.over = true;
  state.audio.gameOver();
  return EVENT_OVER;
}

/** Move the player: keyboard steers, the mouse aims, Shift dashes. */
function movePlayer(state, dt, dir, aim, firing) {
  const p = state.player;
  if (!p.alive) return;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);

  if (p.dashTime > 0) {
    p.dashTime -= dt;
    p.x += p.dashDir.x * PLAYER.dashSpeed * dt;
    p.y += p.dashDir.y * PLAYER.dashSpeed * dt;
  } else if (dir) {
    p.vx += dir.x * PLAYER.accel * dt;
    p.vy += dir.y * PLAYER.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    const cap = PLAYER.speed;
    if (sp > cap) {
      p.vx = (p.vx / sp) * cap;
      p.vy = (p.vy / sp) * cap;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.dashDir = dir;
  } else {
    p.vx *= 0.86;
    p.vy *= 0.86;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  p.x = Math.max(PLAYER.radius, Math.min(FIELD.width - PLAYER.radius, p.x));
  p.y = Math.max(PLAYER.radius + 70, Math.min(FIELD.height - PLAYER.radius, p.y));
  p.angle = Math.atan2(aim.y - p.y, aim.x - p.x);
  if (Math.random() < 0.6) trail(state.fx, p.x - Math.cos(p.angle) * 16, p.y - Math.sin(p.angle) * 16, '#00f5d4');

  p.fireCd -= dt;
  if (firing && p.fireCd <= 0) {
    p.fireCd = state.powerTimers.rapid > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
    firePlayerBullets(state, aim.x, aim.y);
    state.audio.shoot();
  }
}

/** Collisions: player bolts vs enemies, enemy fire vs the player, pickups vs the player. */
function collide(state) {
  const p = state.player;
  // Player bolts vs enemies.
  for (const b of state.pBullets) {
    if (b.dead) continue;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const dx = b.x - e.x;
      const dy = b.y - e.y;
      const r = b.radius + e.radius;
      if (dx * dx + dy * dy < r * r) {
        b.dead = true;
        damageEnemy(state, e, 1);
        break;
      }
    }
  }
  state.pBullets = state.pBullets.filter((b) => !b.dead);
  state.enemies = state.enemies.filter((e) => !e.dead);

  if (!p.alive) return;
  // Enemy bullets vs the player: a graze pays, a hit costs a life.
  for (const b of state.eBullets) {
    if (b.dead) continue;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    const hitR = b.radius + PLAYER.radius - 4;
    if (d < hitR) {
      b.dead = true;
      const cause = b.mine ? 'MINE BLAST' : 'ENEMY FIRE';
      const ev = hurtPlayer(state, cause);
      if (ev) return ev;
      continue;
    }
    if (!b.grazed && d < hitR + 26) {
      b.grazed = true;
      state.grazeCount += 1;
      bumpCombo(state);
      state.score += GRAZE_SCORE * state.mult;
      floatText(state.fx, p.x + 18, p.y - 22, 'GRAZE +' + GRAZE_SCORE * state.mult, '#ffd60a');
      state.audio.graze();
    }
  }
  state.eBullets = state.eBullets.filter((b) => !b.dead);

  // Enemies ramming the player.
  for (const e of state.enemies) {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const r = e.radius + PLAYER.radius - 4;
    if (dx * dx + dy * dy < r * r) {
      const cause = e.type === 'boss' ? 'TIDE KING RAM' : e.type === 'dasher' ? 'DASHER SLAM' : e.type.toUpperCase() + ' RAM';
      damageEnemy(state, e, 99, true);
      const ev = hurtPlayer(state, cause);
      if (ev) return ev;
      break;
    }
  }
  state.enemies = state.enemies.filter((e) => !e.dead);

  // Gems and power-ups.
  for (const g of state.gems) {
    if (g.dead) continue;
    const dx = g.x - p.x;
    const dy = g.y - p.y;
    if (dx * dx + dy * dy < (g.radius + PLAYER.radius + 6) ** 2) {
      g.dead = true;
      state.gemsCollected += 1;
      state.score += GEM_SCORE * state.mult;
    }
  }
  state.gems = state.gems.filter((g) => !g.dead);
  for (const u of state.powerups) {
    if (u.dead) continue;
    const dx = u.x - p.x;
    const dy = u.y - p.y;
    if (dx * dx + dy * dy < (u.radius + PLAYER.radius + 6) ** 2) {
      u.dead = true;
      state.audio.powerup();
      applyPowerup(state, u.kind);
    }
  }
  state.powerups = state.powerups.filter((u) => !u.dead);
  return 0;
}

/**
 * Advance the world one fixed step. `controls` carries the frame's input:
 * { dir, aim, firing, dash, bomb }. Returns event flags (EVENT_HIT/OVER/WAVE).
 */
export function stepWorld(state, dt, controls) {
  if (state.over) {
    updateFx(state.fx, dt);
    return 0;
  }
  state.time += dt;

  // Timers: combo, power-ups, slow-mo.
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 0;
      state.mult = 1;
    }
  }
  for (const k of Object.keys(state.powerTimers)) {
    if (state.powerTimers[k] > 0) state.powerTimers[k] -= dt;
  }
  state.slowmo = state.powerTimers.slow > 0 ? 0.45 : 1;
  const sdt = dt * state.slowmo;

  // Dash and bomb are edge actions from the frame's input.
  const p = state.player;
  if (controls.dash && p.dashCd <= 0 && p.alive) {
    p.dashTime = PLAYER.dashTime;
    p.dashCd = PLAYER.dashCooldown;
    p.invuln = Math.max(p.invuln, PLAYER.dashTime + 0.05);
    state.audio.dash();
  }
  if (controls.bomb && state.bombs > 0 && p.alive) {
    state.bombs -= 1;
    detonateBomb(state);
  }

  movePlayer(state, sdt, controls.dir, controls.aim, controls.firing);

  // Spawning: trickle the wave's queue in, then the boss on boss waves.
  if (state.waveState === 'spawning') {
    state.spawnTimer -= sdt;
    if (state.spawnTimer <= 0) {
      if (state.spawnQueue.length > 0) {
        spawnFromQueue(state);
        state.spawnTimer = spawnInterval(state.wave);
      } else {
        state.waveState = 'fighting';
        if (isBossWave(state.wave) && !state.boss) spawnBossNow(state);
      }
    }
  }

  for (const e of state.enemies) updateEnemy(e, sdt, state);
  updateBullets(state, sdt);
  updatePickups(state, sdt);
  updateFx(state.fx, sdt);

  let events = collide(state);
  if (events) return events;

  // Wave clear: nothing left to spawn and nothing left alive.
  if (state.waveState === 'fighting' && state.enemies.length === 0 && state.eBullets.length === 0) {
    const bonus = WAVE_CLEAR_BONUS * state.wave;
    state.score += bonus;
    floatText(state.fx, FIELD.width / 2, 300, 'WAVE ' + state.wave + ' CLEAR  +' + bonus, '#7df9ff', true);
    state.audio.waveClear();
    state.wave += 1;
    startWave(state);
    return EVENT_WAVE;
  }
  return 0;
}

/** Spend a credit to restart instantly after game over; false when none are left. */
export function spendCredit(state) {
  if (state.credits <= 0) return false;
  state.credits -= 1;
  resetWorld(state);
  return true;
}
