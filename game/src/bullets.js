// Projectiles and pickups: the player's bolts, the enemies' orbs and mines, the
// score gems enemies leave, and the 6 power-up drops. Movement and culling live
// here; hits are resolved in world.js.
import { FIELD, POWERUP_KINDS } from './config.js';

/** Fire the player's guns toward (tx, ty): one bolt, or a 3-way spread. */
export function firePlayerBullets(state, tx, ty) {
  const p = state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const speed = 640;
  const mk = (ox, oy, vx, vy) => state.pBullets.push({ x: p.x + ox, y: p.y + oy, vx, vy, radius: 5, dead: false });
  if (state.powerTimers.spread > 0) {
    const spread = 0.22;
    const cos = Math.cos(spread);
    const sin = Math.sin(spread);
    mk(0, -6, nx * speed, ny * speed);
    mk(-8, 0, (nx * cos - ny * sin) * speed, (nx * sin + ny * cos) * speed);
    mk(8, 0, (nx * cos + ny * sin) * speed, (-nx * sin + ny * cos) * speed);
  } else {
    mk(0, -8, nx * speed, ny * speed);
  }
}

/** Move every projectile one step; drop the ones that left the field. */
export function updateBullets(state, dt) {
  for (const b of state.pBullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) b.dead = true;
  }
  state.pBullets = state.pBullets.filter((b) => !b.dead);
  for (const b of state.eBullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < -30 || b.x > FIELD.width + 30 || b.y < -30 || b.y > FIELD.height + 30) b.dead = true;
  }
  state.eBullets = state.eBullets.filter((b) => !b.dead);
}

/** Drop a score gem where an enemy died; the magnet pulls gems toward the player. */
export function dropGem(state, x, y, rng) {
  state.gems.push({ x, y, vx: rng.range(-30, 30), vy: rng.range(20, 70), radius: 6, dead: false, t: 0 });
}

/** Roll a power-up drop (16% of kills) at (x, y). */
export function dropPowerup(state, x, y, rng) {
  const kind = POWERUP_KINDS[Math.floor(rng.next() * POWERUP_KINDS.length)];
  state.powerups.push({ x, y, vx: 0, vy: 55, radius: 13, kind, dead: false, t: 0 });
}

/** Move gems and power-ups; the magnet drags them toward the player. */
export function updatePickups(state, dt) {
  const p = state.player;
  const magnet = state.powerTimers.magnet > 0;
  for (const g of state.gems) {
    g.t += dt;
    if (magnet) {
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 260) {
        g.vx += (dx / d) * 900 * dt;
        g.vy += (dy / d) * 900 * dt;
      }
    }
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vx *= 0.98;
    g.vy = Math.min(g.vy, 90);
    if (g.y > FIELD.height + 20) g.dead = true;
  }
  state.gems = state.gems.filter((g) => !g.dead);
  for (const u of state.powerups) {
    u.t += dt;
    if (magnet) {
      const dx = p.x - u.x;
      const dy = p.y - u.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 300) {
        u.vx += (dx / d) * 700 * dt;
        u.vy += (dy / d) * 700 * dt;
      }
    }
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    if (u.y > FIELD.height + 20) u.dead = true;
  }
  state.powerups = state.powerups.filter((u) => !u.dead);
}
