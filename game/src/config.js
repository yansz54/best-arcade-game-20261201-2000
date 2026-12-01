// NEON TIDE — every tunable number and table for the game lives here, so a balance
// change is one edit and the rest of the code only reads these values.
// Field: a 960x640 arena drawn by render.js, scaled to the window.
export const FIELD = { width: 960, height: 640 };
export const STEP = 1 / 60;
export const BEST_KEY = 'neon-tide-best';
export const SHOT_SEED = 20261201;

export const PLAYER = {
  radius: 14,
  speed: 360,
  accel: 2600,
  fireInterval: 0.16,
  rapidInterval: 0.08,
  bulletSpeed: 640,
  bulletRadius: 5,
  dashSpeed: 900,
  dashTime: 0.16,
  dashCooldown: 1.1,
  invulnTime: 2.0,
  startLives: 3,
  startCredits: 2,
};

export const COMBO = {
  windowSeconds: 3.0,
  killsPerStep: 4,
  maxMult: 16,
  grazeScore: 25,
};

/** The 8 enemy types. colour is the neon used for the sprite and its bullets. */
export const ENEMY_TYPES = {
  chaser:   { name: 'CHASER',   hp: 2,  speed: 150, radius: 15, score: 100, colour: '#ff4d6d', fire: 0,    behaviour: 'chase' },
  weaver:   { name: 'WEAVER',   hp: 2,  speed: 120, radius: 14, score: 120, colour: '#c77dff', fire: 0,    behaviour: 'weave' },
  splitter: { name: 'SPLITTER', hp: 3,  speed: 90,  radius: 19, score: 150, colour: '#80ed99', fire: 0,    behaviour: 'split' },
  sniper:   { name: 'SNIPER',   hp: 2,  speed: 70,  radius: 14, score: 200, colour: '#ffb703', fire: 2.2,  behaviour: 'snipe' },
  miner:    { name: 'MINER',    hp: 3,  speed: 80,  radius: 15, score: 180, colour: '#ffd60a', fire: 3.0,  behaviour: 'mine' },
  dasher:   { name: 'DASHER',   hp: 2,  speed: 110, radius: 14, score: 220, colour: '#4cc9f0', fire: 0,    behaviour: 'dash' },
  shielded: { name: 'SHIELDED', hp: 4,  speed: 75,  radius: 18, score: 260, colour: '#adb5bd', fire: 1.8,  behaviour: 'shield' },
  boss:     { name: 'TIDE KING', hp: 260, speed: 42, radius: 64, score: 5000, colour: '#f72585', fire: 0.9, behaviour: 'boss' },
};

/** Which enemy types a wave may draw from (boss waves are separate). */
export function unlockedTypes(wave) {
  const list = ['chaser'];
  if (wave >= 2) list.push('weaver');
  if (wave >= 3) list.push('splitter');
  if (wave >= 4) list.push('sniper');
  if (wave >= 5) list.push('miner');
  if (wave >= 6) list.push('dasher');
  if (wave >= 7) list.push('shielded');
  return list;
}

/** How many ordinary enemies a wave spawns (boss waves add the boss on top). */
export function waveBudget(wave) {
  return 5 + wave * 3;
}

export function isBossWave(wave) {
  return wave % 5 === 0;
}

/** The 6 power-ups. duration 0 means the pickup acts at once. */
export const POWERUPS = {
  spread: { name: 'SPREAD SHOT', colour: '#00f5d4', duration: 15 },
  shield: { name: 'SHIELD',      colour: '#90e0ef', duration: 0 },
  bomb:   { name: 'TIDE BOMB',   colour: '#ff8500', duration: 0 },
  magnet: { name: 'MAGNET',      colour: '#ff70a6', duration: 12 },
  slow:   { name: 'SLOW TIDE',   colour: '#b8c0ff', duration: 6 },
  rapid:  { name: 'RAPID FIRE',  colour: '#ffd60a', duration: 12 },
};
export const POWERUP_KINDS = Object.keys(POWERUPS);
export const POWERUP_DROP_CHANCE = 0.16;

/** Points for a wave-clear bonus, multiplied by the wave number. */
export const WAVE_CLEAR_BONUS = 250;
/** Points for a collected score gem, before the combo multiplier. */
export const GEM_SCORE = 25;
/** Points for a graze (an enemy bullet passing close by), before the multiplier. */
export const GRAZE_SCORE = 25;

/** Enemy-bullet speed scales with the wave so later waves read as faster. */
export function enemyBulletSpeed(wave) {
  return 170 + wave * 12;
}

/** Seconds between spawns inside a wave (faster as waves climb). */
export function spawnInterval(wave) {
  return Math.max(0.35, 0.9 - wave * 0.05);
}
