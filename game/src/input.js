// input.js — two players, one keyboard. No input lag: keys are read every
// frame into a per-player intent object; a small buffer holds a move press
// for a few frames so it still comes out on the frame you meant it.
// P1: A/D move, W jump, S block, F jab, G sweep, H heavy, T special.
// P2: Left/Right move, Up jump, Down block, K jab, L sweep, O heavy, P special.
// Enter starts / restarts, R rematches after a match ends.
export const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  jab: 'KeyF', sweep: 'KeyG', heavy: 'KeyH', special: 'KeyT',
};
export const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  jab: 'KeyK', sweep: 'KeyL', heavy: 'KeyO', special: 'KeyP',
};

const BUFFER_FRAMES = 6; // a pressed move stays queued ~0.1s in the slot

// A move pressed while the fighter cannot act (mid-attack / hurt /
// blocking) is held on the fighter for up to this long instead of being
// eaten, so it still comes out when the fighter recovers (E7). 60 frames
// = 1s, enough to outlast the longest move (heavy, 0.74s) but bounded so
// a stale press cannot fire minutes later (e.g. after a long block).
export const PENDING_FRAMES = 60;

export function createInput() {
  return {
    keys: new Set(),
    pressed: new Set(), // edge-triggered, consumed by the loop each frame
    p1: { move: 0, jump: false, block: false, buffered: null, bufferT: 0 },
    p2: { move: 0, jump: false, block: false, buffered: null, bufferT: 0 },
    startPressed: false,
    rematchPressed: false,
  };
}

export function attachKeyboard(input, target) {
  const down = (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      input.keys.add(e.code);
      input.pressed.add(e.code);
      if (e.code === 'Enter') input.startPressed = true;
      if (e.code === 'KeyR') input.rematchPressed = true;
    }
  };
  const up = (e) => { input.keys.delete(e.code); };
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
  };
}

// Read the live key set into per-player intents. Call once per frame.
export function handleInput(input, map, slot) {
  const k = input.keys;
  slot.move = (k.has(map.right) ? 1 : 0) - (k.has(map.left) ? 1 : 0);
  slot.jump = k.has(map.jump);
  slot.block = k.has(map.block);
  for (const [action, code] of [['jab', map.jab], ['sweep', map.sweep], ['heavy', map.heavy], ['special', map.special]]) {
    if (input.pressed.has(code)) {
      slot.buffered = action;
      slot.bufferT = BUFFER_FRAMES;
    }
  }
  if (slot.bufferT > 0) slot.bufferT -= 1;
  else slot.buffered = null;
}

export function consumeBuffer(slot) {
  const action = slot.buffered;
  slot.buffered = null; slot.bufferT = 0;
  return action;
}

export function endFrameInput(input) {
  input.pressed.clear();
  input.startPressed = false;
  input.rematchPressed = false;
}
