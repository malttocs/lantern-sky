// Keyboard and pointer input. Held keys give a steering direction; holding Space / ArrowUp / W
// (or holding the pointer) lifts the lantern; one-shot presses (start or restart, pause, mute)
// are queued as bit flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const BOOST = new Set(['Space', 'ArrowUp', 'KeyW']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let left = false;
  let right = false;
  let boostKey = false;
  let pointerBoost = false;
  let actions = 0;
  let pointerX = null;
  let pointerAt = 0;

  function logicalX(clientX) {
    const rect = target.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const offsetX = (rect.width - FIELD.width * scale) / 2;
    return (clientX - rect.left - offsetX) / scale;
  }

  window.addEventListener('keydown', (event) => {
    let handled = true;
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (BOOST.has(event.code)) {
      boostKey = true;
      if (event.code === 'Space' && !event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else handled = false;
    if (handled) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (BOOST.has(event.code)) boostKey = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    boostKey = false;
    pointerBoost = false;
  });
  target.addEventListener('pointermove', (event) => {
    pointerX = logicalX(event.clientX);
    pointerAt = performance.now();
  });
  target.addEventListener('pointerdown', (event) => {
    pointerBoost = true;
    pointerX = logicalX(event.clientX);
    pointerAt = performance.now();
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => {
    pointerBoost = false;
  });
  target.addEventListener('pointercancel', () => {
    pointerBoost = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both; the pointer steers toward where it is. */
    steer(centreX) {
      const keys = (right ? 1 : 0) - (left ? 1 : 0);
      if (keys !== 0) return keys;
      if (pointerX === null || performance.now() - pointerAt > 2000) return 0;
      if (pointerX > centreX + 12) return 1;
      if (pointerX < centreX - 12) return -1;
      return 0;
    },
    /** True while a boost key or the pointer is held. */
    boost() {
      return boostKey || pointerBoost;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
