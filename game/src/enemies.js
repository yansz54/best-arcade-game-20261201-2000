// The 8 enemy types: what each one looks like in motion, how it shoots, and what it
// drops. Every enemy is a plain object; updateEnemy moves it one step and may push
// bullets into the world's enemy-bullet list. The boss is an enemy too, with its own
// phased attack pattern and a health bar the HUD reads.
import { ENEMY_TYPES, enemyBulletSpeed } from './config.js';

let nextId = 1;

/** Make one enemy of `type` at (x, y) for `wave`, with its type's stats. */
export function spawnEnemy(type, x, y, wave, rng) {
  const def = ENEMY_TYPES[type];
  return {
    id: nextId++,
    type,
    name: def.name,
    x, y,
    vx: 0, vy: def.speed,
    hp: def.hp + Math.floor(wave / 6),
    maxHp: def.hp + Math.floor(wave / 6),
    shield: type === 'shielded' ? 3 : 0,
    radius: def.radius,
    score: def.score,
    colour: def.colour,
    fire: def.fire,
    fireTimer: rng.range(0.5, def.fire || 1),
    t: rng.range(0, Math.PI * 2),
    phase: rng.range(0, Math.PI * 2),
    dashState: 'cruise',
    dashTimer: rng.range(1.5, 3),
    angle: 0,
    dead: false,
    mini: false,
  };
}

/** Spawn a boss for `wave` at the top centre. */
export function spawnBoss(wave, rng) {
  const boss = spawnEnemy('boss', 480, 110, wave, rng);
  boss.hp = ENEMY_TYPES.boss.hp + (wave - 5) * 40;
  boss.maxHp = boss.hp;
  boss.attackTimer = 2;
  boss.pattern = 0;
  return boss;
}

/** Two small chasers a splitter leaves behind when it dies. */
export function splitMinis(enemy, rng) {
  const minis = [];
  for (const dx of [-26, 26]) {
    const mini = spawnEnemy('chaser', enemy.x + dx, enemy.y, 1, rng);
    mini.mini = true;
    mini.radius = 10;
    mini.hp = 1;
    mini.maxHp = 1;
    mini.score = 50;
    minis.push(mini);
  }
  return minis;
}

function aimAt(enemy, player, speed) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const len = Math.hypot(dx, dy) || 1;
  return { vx: (dx / len) * speed, vy: (dy / len) * speed };
}

/**
 * Move one enemy a step. `world` is the live state (player, bullets, rng, wave);
 * bullets fired here are pushed onto world.eBullets. Returns nothing.
 */
export function updateEnemy(enemy, dt, world) {
  const { player, rng, wave } = world;
  const def = ENEMY_TYPES[enemy.type];
  enemy.t += dt;
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;

  switch (def.behaviour) {
    case 'chase': {
      const accel = 260;
      enemy.vx += (dx / dist) * accel * dt;
      enemy.vy += (dy / dist) * accel * dt;
      const sp = Math.hypot(enemy.vx, enemy.vy) || 1;
      const cap = def.speed + wave * 6;
      if (sp > cap) {
        enemy.vx = (enemy.vx / sp) * cap;
        enemy.vy = (enemy.vy / sp) * cap;
      }
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      enemy.angle = Math.atan2(enemy.vy, enemy.vx);
      break;
    }
    case 'weave': {
      enemy.y += def.speed * dt;
      enemy.x += Math.sin(enemy.t * 3.2 + enemy.phase) * 170 * dt;
      enemy.angle = Math.cos(enemy.t * 3.2 + enemy.phase) * 0.5;
      break;
    }
    case 'split':
    case 'mine': {
      enemy.y += def.speed * dt;
      enemy.x += Math.sin(enemy.t * 1.6 + enemy.phase) * 60 * dt;
      break;
    }
    case 'snipe': {
      // Holds a band 220-320 px above the player and fires aimed shots.
      const wantY = Math.max(70, Math.min(300, player.y - 260));
      enemy.y += (wantY - enemy.y) * 0.8 * dt;
      enemy.x += (player.x - enemy.x) * 0.35 * dt;
      break;
    }
    case 'dash': {
      if (enemy.dashState === 'cruise') {
        enemy.y += def.speed * dt;
        enemy.x += Math.sin(enemy.t * 2 + enemy.phase) * 50 * dt;
        enemy.dashTimer -= dt;
        if (enemy.dashTimer <= 0 && dist < 420) {
          enemy.dashState = 'aim';
          enemy.dashTimer = 0.45;
        }
      } else if (enemy.dashState === 'aim') {
        enemy.dashTimer -= dt;
        enemy.angle = Math.atan2(dy, dx);
        if (enemy.dashTimer <= 0) {
          enemy.dashState = 'lunge';
          enemy.dashTimer = 0.5;
          const v = aimAt(enemy, player, 560);
          enemy.vx = v.vx;
          enemy.vy = v.vy;
        }
      } else {
        enemy.x += enemy.vx * dt;
        enemy.y += enemy.vy * dt;
        enemy.dashTimer -= dt;
        if (enemy.dashTimer <= 0) {
          enemy.dashState = 'cruise';
          enemy.dashTimer = rng.range(1.6, 3.2);
          enemy.vx = 0;
          enemy.vy = 0;
        }
      }
      break;
    }
    case 'shield': {
      enemy.y += def.speed * dt;
      enemy.x += Math.sin(enemy.t * 1.2 + enemy.phase) * 40 * dt;
      break;
    }
    case 'boss': {
      enemy.y += (200 - enemy.y) * 0.6 * dt;
      enemy.x += Math.sin(enemy.t * 0.7) * 130 * dt;
      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0) {
        enemy.attackTimer = Math.max(0.55, 1.15 - wave * 0.03);
        enemy.pattern = (enemy.pattern + 1) % 3;
        const speed = enemyBulletSpeed(wave);
        if (enemy.pattern === 0) {
          // Aimed fan of 5.
          const base = Math.atan2(dy, dx);
          for (let k = -2; k <= 2; k++) {
            const a = base + k * 0.16;
            world.eBullets.push({ x: enemy.x, y: enemy.y + 30, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, radius: 7, grazed: false });
          }
        } else if (enemy.pattern === 1) {
          // Full ring of 14.
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2 + enemy.t;
            world.eBullets.push({ x: enemy.x, y: enemy.y, vx: Math.cos(a) * speed * 0.8, vy: Math.sin(a) * speed * 0.8, radius: 6, grazed: false });
          }
        } else {
          // Spiral burst of 9, alternating direction.
          const dir = enemy.pattern === 2 ? 1 : -1;
          for (let k = 0; k < 9; k++) {
            const a = enemy.t * dir + (k / 9) * Math.PI * 2;
            world.eBullets.push({ x: enemy.x, y: enemy.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, radius: 6, grazed: false });
          }
        }
        world.audio.enemyShoot();
      }
      break;
    }
    default:
      enemy.y += def.speed * dt;
  }

  // Shooting enemies fire on their own timer (the boss fires in its own pattern).
  if (def.fire > 0 && enemy.type !== 'boss') {
    enemy.fireTimer -= dt;
    if (enemy.fireTimer <= 0) {
      enemy.fireTimer = def.fire * (0.9 + rng.next() * 0.3);
      const speed = enemyBulletSpeed(wave);
      if (enemy.type === 'sniper') {
        const v = aimAt(enemy, player, speed * 1.25);
        world.eBullets.push({ x: enemy.x, y: enemy.y + 8, vx: v.vx, vy: v.vy, radius: 6, grazed: false });
        world.audio.enemyShoot();
      } else if (enemy.type === 'miner') {
        // Drops a drifting mine: a slow, fat hazard that explodes on contact.
        world.eBullets.push({ x: enemy.x, y: enemy.y + 10, vx: rng.range(-20, 20), vy: 46, radius: 12, mine: true, grazed: false });
      } else if (enemy.type === 'shielded') {
        const v = aimAt(enemy, player, speed * 0.9);
        world.eBullets.push({ x: enemy.x, y: enemy.y + 8, vx: v.vx, vy: v.vy, radius: 6, grazed: false });
        world.audio.enemyShoot();
      }
    }
  }
}
