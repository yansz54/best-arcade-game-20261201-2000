// Keyboard + mouse, read once a frame. Movement keys are held state; the actions
// (confirm, pause, restart, mute, dash, bomb) are edge-triggered and consumed by
// takeActions(), so one press never fires twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_DASH = 16;
export const ACTION_BOMB = 32;

export function createInput(canvas) {
  const held = new Set();
  const mouse = { x: 0, y: 0, down: false, inside: false };
  let actions = 0;
  let firing = false;

  function onKeyDown(e) {
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      firing = true;
      e.preventDefault();
    }
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'KeyR') actions |= ACTION_RESTART;
    if (e.code === 'KeyM') actions |= ACTION_MUTE;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') actions |= ACTION_DASH;
    if (e.code === 'KeyB') actions |= ACTION_BOMB;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e) {
    held.delete(e.code);
    if (e.code === 'Space' || e.code === 'Enter') firing = false;
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    mouse.inside = true;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    firing = true;
    actions |= ACTION_CONFIRM;
    if (e.button === 2) actions |= ACTION_DASH;
    e.preventDefault();
  }
  function onMouseUp() {
    mouse.down = false;
    if (!held.has('Space') && !held.has('Enter')) firing = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** Normalised movement direction from the held keys, or null when none are held. */
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      if (x === 0 && y === 0) return null;
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** True while Space, Enter or the mouse button is held. */
    isFiring() {
      return firing;
    },
    mouse,
    /** The actions pressed since the last call, then cleared. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** For the staging autopilot: pretend these keys are held. */
    setHeld(code, on) {
      if (on) held.add(code);
      else held.delete(code);
    },
  };
}
