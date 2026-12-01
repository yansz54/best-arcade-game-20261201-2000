// Particles, floating score text, screen shake and hit-stop: the juice. Everything
// here is visual only — it never changes the score or the rules.
export function createFx() {
  return {
    particles: [],
    texts: [],
    trauma: 0,
    hitStop: 0,
  };
}

/** A burst of glowing sparks at (x, y) in `colour`. */
export function burst(fx, x, y, colour, count, speed = 220) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    fx.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.45 + Math.random() * 0.4,
      maxLife: 0.85,
      size: 2 + Math.random() * 3.5,
      colour,
    });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

/** A short engine trail behind the player skiff. */
export function trail(fx, x, y, colour) {
  fx.particles.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: 120 + Math.random() * 60, life: 0.3, maxLife: 0.3, size: 2.5, colour });
}

/** Floating text that rises and fades, e.g. "+400" or "GRAZE +25". */
export function floatText(fx, x, y, text, colour, big = false) {
  fx.texts.push({ x, y, text, colour, life: 1.0, maxLife: 1.0, big });
  if (fx.texts.length > 24) fx.texts.shift();
}

/** Add shake (0..1) and a brief freeze (seconds) for a heavy hit. */
export function addShake(fx, amount) {
  fx.trauma = Math.min(1, fx.trauma + amount);
}
export function addHitStop(fx, seconds) {
  fx.hitStop = Math.max(fx.hitStop, seconds);
}

/** Advance particles and text one step; decay the shake. */
export function updateFx(fx, dt) {
  for (const p of fx.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  for (const t of fx.texts) {
    t.y -= 42 * dt;
    t.life -= dt;
  }
  fx.texts = fx.texts.filter((t) => t.life > 0);
  fx.trauma = Math.max(0, fx.trauma - dt * 1.6);
}

/** The current shake offset, in pixels, from the trauma level. */
export function shakeOffset(fx) {
  const s = fx.trauma * fx.trauma * 14;
  return { x: (Math.random() * 2 - 1) * s, y: (Math.random() * 2 - 1) * s };
}
