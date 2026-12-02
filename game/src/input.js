// input.js — keyboard and mouse, in one place. The game reads this, never
// raw DOM events: keys are named actions, and mouse clicks land as named
// buttons the screens can test.

import { KEYS } from './config.js';

/** Build the input state and wire it to the window. Returns the state. */
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const state = {
    held,
    pressed,
    /** Mouse position in canvas CSS pixels. */
    mouse: { x: 0, y: 0, down: false, clicked: false },
    /** True while the named action key is held. */
    action(name) {
      return KEYS[name].some((code) => held.has(code));
    },
    /** True only on the frame the named action key went down. */
    tapped(name) {
      return KEYS[name].some((code) => pressed.has(code));
    },
    /** Clear the per-frame edge state; call once a frame, after the update. */
    endFrame() {
      pressed.clear();
      state.mouse.clicked = false;
    },
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    // Keep the page from scrolling on game keys.
    if (Object.values(KEYS).flat().includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.down = true;
    state.mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    state.mouse.down = false;
  });
  return state;
}

/** A rectangular clickable button, drawn by render.js and tested here. */
export function buttonHit(input, x, y, w, h) {
  const m = input.mouse;
  return m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
}

/** True when the button was clicked this frame (mouse) or confirmed (Enter). */
export function buttonPressed(input, x, y, w, h) {
  return (input.mouse.clicked && buttonHit(input, x, y, w, h)) || input.tapped('confirm');
}
