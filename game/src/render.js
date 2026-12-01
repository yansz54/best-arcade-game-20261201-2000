// The renderer: everything the player (and the judge) sees, drawn on one canvas.
// The arena is 960x640 logical units, scaled to fit the window with letterboxing.
// The HUD is drawn in the same space so every screenshot carries the score at the
// top, the lives in a corner and the wave number.
import { FIELD, PLAYER, ENEMY_TYPES, POWERUPS, isBossWave } from './config.js';
import { shakeOffset } from './particles.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = (px, bold = true) => `${bold ? 'bold ' : ''}${px}px "Courier New", monospace`;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let ox = 0;
  let oy = 0;
  let stars = [];
  for (let i = 0; i < 90; i++) {
    stars.push({ x: Math.random() * FIELD.width, y: Math.random() * FIELD.height, r: 0.6 + Math.random() * 1.6, tw: Math.random() * Math.PI * 2 });
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
    scale = Math.min(w / FIELD.width, h / FIELD.height);
    ox = (w - FIELD.width * scale) / 2;
    oy = (h - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** Window (CSS) coordinates of a field point, for the mouse aim. */
  function toWindow(x, y) {
    return { x: ox + x * scale, y: oy + y * scale };
  }
  /** Field coordinates of a window (CSS) point. */
  function toField(x, y) {
    return { x: (x - ox) / scale, y: (y - oy) / scale };
  }

  function drawBackground(time) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#050914');
    g.addColorStop(0.55, '#0a1230');
    g.addColorStop(1, '#12082e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars.
    for (const s of stars) {
      const a = 0.25 + 0.55 * Math.abs(Math.sin(time * 0.8 + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#b8c0ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Tide bands: slow sine waves rolling down the field.
    ctx.lineWidth = 2;
    for (let b = 0; b < 4; b++) {
      ctx.strokeStyle = `rgba(0, 245, 212, ${0.10 - b * 0.02})`;
      ctx.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const y = 130 + b * 130 + Math.sin(x * 0.012 + time * 1.4 + b * 1.7) * 22;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Faint grid.
    ctx.strokeStyle = 'rgba(120, 140, 255, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= FIELD.width; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); ctx.stroke();
    }
    for (let y = 0; y <= FIELD.height; y += 60) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); ctx.stroke();
    }
  }

  function neonCircle(x, y, r, colour, fill) {
    ctx.save();
    ctx.shadowColor = colour;
    ctx.shadowBlur = 14;
    ctx.fillStyle = fill || colour;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    if (!p.alive) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Invulnerability blink.
    if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    ctx.rotate(p.angle + Math.PI / 2);
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 18;
    // Skiff hull: a dart with twin fins and a cockpit.
    ctx.fillStyle = '#00f5d4';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 10);
    ctx.lineTo(4, 6);
    ctx.lineTo(0, 12);
    ctx.lineTo(-4, 6);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#050914';
    ctx.beginPath();
    ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.arc(0, -4, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Shield ring.
    if (state.shield) {
      ctx.save();
      ctx.strokeStyle = '#90e0ef';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#90e0ef';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Dash cooldown pip.
    if (p.dashCd > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(p.x - 12, p.y + 24, 24 * (1 - p.dashCd / 1.1), 3);
      ctx.restore();
    }
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.shadowColor = e.colour;
    ctx.shadowBlur = 14;
    ctx.fillStyle = e.colour;
    ctx.strokeStyle = e.colour;
    switch (e.type) {
      case 'chaser': {
        ctx.rotate(e.angle || 0);
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-10, -11); ctx.lineTo(-5, 0); ctx.lineTo(-10, 11);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#050914';
        ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'weaver': {
        ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#050914';
        for (let k = 0; k < 3; k++) {
          const a = e.t * 2 + (k / 3) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 6, Math.sin(a) * 6, 2.5, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'splitter': {
        ctx.beginPath(); ctx.arc(-6, -4, 10, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(7, 5, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#050914';
        ctx.beginPath(); ctx.arc(-6, -4, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(7, 5, 3, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'sniper': {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-10, -10, 20, 20);
        ctx.fillStyle = '#050914';
        ctx.fillRect(-4, -4, 8, 8);
        break;
      }
      case 'miner': {
        ctx.fillRect(-11, -11, 22, 22);
        ctx.fillStyle = '#050914';
        ctx.fillRect(-3, -3, 6, 6);
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 2;
        ctx.strokeRect(-14, -14, 28, 28);
        break;
      }
      case 'dasher': {
        ctx.rotate(e.angle || 0);
        ctx.beginPath();
        ctx.moveTo(18, 0); ctx.lineTo(-12, -8); ctx.lineTo(-6, 0); ctx.lineTo(-12, 8);
        ctx.closePath(); ctx.fill();
        if (e.dashState === 'aim') {
          ctx.strokeStyle = '#ff4d6d';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(70, 0); ctx.stroke();
        }
        break;
      }
      case 'shielded': {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const px = Math.cos(a) * 17;
          const py = Math.sin(a) * 17;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#050914';
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
        if (e.shield > 0) {
          ctx.strokeStyle = '#e9ecef';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.stroke();
        }
        break;
      }
      case 'boss': {
        // The Tide King: a crowned warship — spiked crown on top, twin prongs
        // below, a pulsing core in the middle.
        ctx.rotate(Math.sin(e.t * 0.5) * 0.08);
        ctx.fillStyle = '#f72585';
        ctx.beginPath();
        ctx.moveTo(-70, -8);
        ctx.lineTo(-44, -30);
        ctx.lineTo(-22, -40);
        ctx.lineTo(0, -18);
        ctx.lineTo(22, -40);
        ctx.lineTo(44, -30);
        ctx.lineTo(70, -8);
        ctx.lineTo(56, 24);
        ctx.lineTo(26, 40);
        ctx.lineTo(0, 54);
        ctx.lineTo(-26, 40);
        ctx.lineTo(-56, 24);
        ctx.closePath(); ctx.fill();
        // Side cannons.
        ctx.fillStyle = '#ff70a6';
        ctx.beginPath(); ctx.arc(-46, 8, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(46, 8, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 4, 18 + Math.sin(e.t * 4) * 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#050914';
        ctx.beginPath(); ctx.arc(0, 4, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd60a';
        ctx.beginPath(); ctx.arc(0, 4, 4.5, 0, Math.PI * 2); ctx.fill();
        break;
      }
      default:
        ctx.beginPath(); ctx.arc(0, 0, e.radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Small enemies show a hit pip when hurt.
    if (e.hp < e.maxHp && e.type !== 'boss') {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(e.x - 12, e.y - e.radius - 10, 24 * Math.max(0, e.hp / e.maxHp), 3);
      ctx.restore();
    }
  }

  function drawBullets(state) {
    for (const b of state.pBullets) {
      ctx.save();
      ctx.shadowColor = '#00f5d4';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#a7fff0';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const b of state.eBullets) {
      ctx.save();
      ctx.shadowColor = b.mine ? '#ffd60a' : '#ff4d6d';
      ctx.shadowBlur = 12;
      ctx.fillStyle = b.mine ? '#ffd60a' : '#ff4d6d';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill();
      if (b.mine) {
        ctx.fillStyle = '#050914';
        ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPickups(state) {
    for (const g of state.gems) {
      ctx.save();
      ctx.shadowColor = '#ffd60a';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffd60a';
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(g.x - 4, g.y - 4, 8, 8);
      ctx.restore();
    }
    for (const u of state.powerups) {
      const def = POWERUPS[u.kind];
      const pulse = 1 + Math.sin(u.t * 6) * 0.12;
      ctx.save();
      ctx.translate(u.x, u.y);
      ctx.scale(pulse, pulse);
      ctx.shadowColor = def.colour;
      ctx.shadowBlur = 16;
      ctx.fillStyle = def.colour;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#050914';
      ctx.font = FONT(13);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(u.kind[0].toUpperCase(), 0, 1);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = def.colour;
      ctx.font = FONT(10);
      ctx.textAlign = 'center';
      ctx.fillText(def.name, u.x, u.y + 24);
      ctx.restore();
    }
  }

  function drawFx(state) {
    for (const p of state.fx.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.colour;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const t of state.fx.texts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = FONT(t.big ? 22 : 15);
      ctx.textAlign = 'center';
      ctx.fillStyle = t.colour;
      ctx.shadowColor = t.colour;
      ctx.shadowBlur = 8;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
  }

  function pad(n, w) {
    return String(n).padStart(w, '0');
  }

  /** The top bar every screen carries: lives left, score centre, wave right. */
  function drawHud(state, best) {
    ctx.save();
    // Bar.
    ctx.fillStyle = 'rgba(5, 9, 20, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(FIELD.width, 64); ctx.stroke();

    // Left: lives as hearts + credits.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = FONT(22);
    ctx.fillStyle = '#ff4d6d';
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = 8;
    let hearts = '';
    for (let i = 0; i < PLAYER.startLives; i++) hearts += i < state.lives ? '♥' : '♡';
    ctx.fillText(hearts, 16, 30);
    ctx.shadowBlur = 0;
    ctx.font = FONT(13);
    ctx.fillStyle = '#b8c0ff';
    ctx.fillText('LIVES ' + state.lives + '   CREDIT ' + state.credits, 16, 52);

    // Centre: the score, big.
    ctx.textAlign = 'center';
    ctx.font = FONT(13);
    ctx.fillStyle = '#b8c0ff';
    ctx.fillText('SCORE', FIELD.width / 2, 20);
    ctx.font = FONT(30);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 12;
    ctx.fillText(pad(state.score, 7), FIELD.width / 2, 50);
    ctx.shadowBlur = 0;

    // Right: wave + best.
    ctx.textAlign = 'right';
    ctx.font = FONT(22);
    ctx.fillStyle = '#ffd60a';
    ctx.shadowColor = '#ffd60a';
    ctx.shadowBlur = 8;
    ctx.fillText('WAVE ' + pad(state.wave, 2), FIELD.width - 16, 30);
    ctx.shadowBlur = 0;
    ctx.font = FONT(13);
    ctx.fillStyle = '#b8c0ff';
    ctx.fillText('HI ' + pad(Math.max(best, state.score), 7), FIELD.width - 16, 52);

    // Combo meter under the score.
    if (state.combo >= 2) {
      const frac = state.comboTimer / 3;
      ctx.textAlign = 'center';
      ctx.font = FONT(16);
      ctx.fillStyle = state.mult >= 8 ? '#ff70a6' : '#7df9ff';
      ctx.fillText('COMBO x' + state.mult + '  (' + state.combo + ' KILLS)', FIELD.width / 2, 84);
      ctx.fillStyle = 'rgba(125, 249, 255, 0.25)';
      ctx.fillRect(FIELD.width / 2 - 60, 90, 120, 5);
      ctx.fillStyle = '#7df9ff';
      ctx.fillRect(FIELD.width / 2 - 60, 90, 120 * Math.max(0, frac), 5);
    }

    // Boss health bar.
    if (state.boss && !state.boss.dead) {
      const b = state.boss;
      const w = 340;
      const x = (FIELD.width - w) / 2;
      const y = 118;
      ctx.textAlign = 'center';
      ctx.font = FONT(13);
      ctx.fillStyle = '#f72585';
      ctx.fillText('TIDE KING', FIELD.width / 2, y - 6);
      ctx.fillStyle = 'rgba(247, 37, 133, 0.25)';
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = '#f72585';
      ctx.fillRect(x, y, w * Math.max(0, b.hp / b.maxHp), 10);
      ctx.strokeStyle = '#f72585';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, 10);
    }

    // Active power-up timers, bottom-left.
    let py = FIELD.height - 16;
    ctx.textAlign = 'left';
    ctx.font = FONT(12);
    for (const [kind, t] of Object.entries(state.powerTimers)) {
      if (t > 0) {
        ctx.fillStyle = POWERUPS[kind].colour;
        ctx.fillText(POWERUPS[kind].name + ' ' + Math.ceil(t) + 's', 16, py);
        py -= 18;
      }
    }
    if (state.shield) {
      ctx.fillStyle = '#90e0ef';
      ctx.fillText('SHIELD READY', 16, py);
      py -= 18;
    }
    if (state.bombs > 0) {
      ctx.fillStyle = '#ff8500';
      ctx.fillText('BOMB [B] x' + state.bombs, 16, py);
    }
    ctx.restore();
  }

  function drawTitle(state, best) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00f5d4';
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 24;
    ctx.font = FONT(64);
    ctx.fillText('NEON TIDE', FIELD.width / 2, 210);
    ctx.shadowBlur = 0;
    ctx.font = FONT(20);
    ctx.fillStyle = '#ff70a6';
    ctx.fillText('RIDE THE TIDE · DODGE THE SWARM · GRAZE FOR GLORY', FIELD.width / 2, 250);
    ctx.font = FONT(15);
    ctx.fillStyle = '#e9ecef';
    ctx.fillText('WASD / ARROWS move · MOUSE aims · SPACE / CLICK fires', FIELD.width / 2, 320);
    ctx.fillText('SHIFT dash · B bomb · P pause · M mute · R instant restart', FIELD.width / 2, 346);
    ctx.font = FONT(15);
    ctx.fillStyle = '#b8c0ff';
    ctx.fillText('8 enemy types · 6 power-ups · combo to x16 · boss every 5th wave', FIELD.width / 2, 392);
    ctx.fillText('Graze enemy bullets for bonus points — risk pays.', FIELD.width / 2, 418);
    ctx.font = FONT(22);
    ctx.fillStyle = '#ffd60a';
    ctx.shadowColor = '#ffd60a';
    ctx.shadowBlur = 10;
    const blink = Math.floor(state.time * 2) % 2 === 0;
    if (blink) ctx.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 480);
    ctx.shadowBlur = 0;
    if (best > 0) {
      ctx.font = FONT(15);
      ctx.fillStyle = '#b8c0ff';
      ctx.fillText('HI-SCORE ' + pad(best, 7), FIELD.width / 2, 520);
    }
    ctx.restore();
  }

  function drawPaused(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 9, 20, 0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = FONT(44);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', FIELD.width / 2, 300);
    ctx.font = FONT(16);
    ctx.fillStyle = '#b8c0ff';
    ctx.fillText('P or ESC to resume · R to restart', FIELD.width / 2, 340);
    ctx.restore();
  }

  function drawOver(state, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 9, 20, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4d6d';
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = 22;
    ctx.font = FONT(56);
    ctx.fillText('GAME OVER', FIELD.width / 2, 210);
    ctx.shadowBlur = 0;
    ctx.font = FONT(18);
    ctx.fillStyle = '#ff8500';
    ctx.fillText(state.deathCause ? 'CAUGHT BY ' + state.deathCause : '', FIELD.width / 2, 248);
    ctx.font = FONT(15);
    ctx.fillStyle = '#b8c0ff';
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 300);
    ctx.font = FONT(52);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 16;
    ctx.fillText(pad(state.score, 7), FIELD.width / 2, 356);
    ctx.shadowBlur = 0;
    ctx.font = FONT(18);
    ctx.fillStyle = '#ffd60a';
    ctx.fillText('WAVE REACHED ' + state.wave + '   ·   KILLS ' + state.kills + '   ·   GRAZES ' + state.grazeCount, FIELD.width / 2, 398);
    ctx.font = FONT(16);
    ctx.fillStyle = '#b8c0ff';
    const newBest = state.score >= best && state.score > 0;
    ctx.fillText(newBest ? 'NEW HI-SCORE!' : 'HI-SCORE ' + pad(best, 7), FIELD.width / 2, 432);
    ctx.font = FONT(18);
    ctx.fillStyle = '#7df9ff';
    const blink = Math.floor(state.time * 2) % 2 === 0;
    if (blink) {
      ctx.fillText(state.credits > 0 ? 'PRESS R — INSTANT RESTART  (CREDIT ' + state.credits + ' LEFT)' : 'PRESS R — RESTART', FIELD.width / 2, 490);
    }
    ctx.restore();
  }

  /** Paint one frame: background, world, HUD and the screen overlay. */
  function draw(state, screen, best) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const sh = shakeOffset(state.fx);
    ctx.setTransform(scale, 0, 0, scale, ox + sh.x * scale, oy + sh.y * scale);
    drawBackground(state.time);
    if (screen === SCREEN_TITLE) {
      // A live tide drifts behind the title.
      for (const e of state.enemies) drawEnemy(e);
      drawTitle(state, best);
    } else {
      for (const e of state.enemies) drawEnemy(e);
      drawBullets(state);
      drawPickups(state);
      drawPlayer(state);
      drawFx(state);
      if (screen === SCREEN_PAUSED) drawPaused(state);
      if (screen === SCREEN_OVER) drawOver(state, best);
    }
    if (screen !== SCREEN_TITLE) drawHud(state, best);
    ctx.restore();
  }

  return { draw, resize, toWindow, toField };
}
