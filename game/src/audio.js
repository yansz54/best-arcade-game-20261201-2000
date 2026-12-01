// All sound is synthesised with WebAudio oscillators — no audio files, no network.
// The context is created lazily on the first user gesture; every call is guarded so
// the game still runs (and screenshots still stage) where audio is unavailable.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c || !master) return;
    try {
      if (c.state === 'suspended') void c.resume();
      const t0 = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Audio is decoration; a failure never breaks the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() { tone(880, 0.07, 'square', 0.10, 440); },
    enemyShoot() { tone(220, 0.09, 'sawtooth', 0.05, 160); },
    hit() { tone(180, 0.12, 'triangle', 0.16, 60); },
    explode() { tone(120, 0.35, 'sawtooth', 0.22, 30); },
    graze() { tone(1320, 0.05, 'sine', 0.07, 1760); },
    powerup() { tone(523, 0.10, 'sine', 0.16, 784); tone(784, 0.14, 'sine', 0.14, 1046); },
    bomb() { tone(90, 0.6, 'sawtooth', 0.28, 24); tone(45, 0.7, 'triangle', 0.2, 20); },
    waveClear() { tone(523, 0.12, 'sine', 0.15, 523); tone(659, 0.12, 'sine', 0.15, 659); tone(784, 0.22, 'sine', 0.16, 784); },
    bossWarn() { tone(110, 0.5, 'sawtooth', 0.2, 55); tone(165, 0.5, 'sawtooth', 0.14, 82); },
    playerDown() { tone(330, 0.5, 'sawtooth', 0.22, 40); },
    gameOver() { tone(392, 0.3, 'triangle', 0.18, 392); tone(311, 0.3, 'triangle', 0.18, 311); tone(233, 0.7, 'triangle', 0.18, 116); },
    dash() { tone(660, 0.08, 'sine', 0.08, 990); },
  };
}
