// Keyboard + mouse input. The race module only reads the plain `state`
// object; edge-triggered actions (item, pause, restart) are queued as flags
// the main loop consumes once per frame.

export function createInput(canvas) {
  const state = {
    up: false, down: false, left: false, right: false, drift: false,
    mouseSteer: 0, // -1..1 while the pointer is held down
    mouseHeld: false,
    pressed: { item: false, pause: false, restart: false, start: false, mute: false },
  };
  const held = new Set();

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift',
  };

  function onKeyDown(event) {
    if (event.repeat) return;
    const action = KEYMAP[event.code];
    if (action) {
      held.add(action);
      state[action] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'KeyE') {
      state.pressed.item = true;
      state.pressed.start = true;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      state.pressed.pause = true;
    } else if (event.code === 'KeyR') {
      state.pressed.restart = true;
    } else if (event.code === 'KeyM') {
      state.pressed.mute = true;
    } else if (event.code === 'Enter') {
      state.pressed.start = true;
    }
  }

  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) {
      held.delete(action);
      state[action] = false;
    }
  }

  function pointerSteer(event) {
    const rect = canvas.getBoundingClientRect();
    const rel = (event.clientX - rect.left) / rect.width; // 0..1 across canvas
    state.mouseSteer = Math.max(-1, Math.min(1, (rel - 0.5) * 2.4));
  }

  canvas.addEventListener('pointerdown', (event) => {
    state.mouseHeld = true;
    pointerSteer(event);
    state.pressed.start = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (state.mouseHeld) pointerSteer(event);
  });
  const release = () => { state.mouseHeld = false; state.mouseSteer = 0; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('dblclick', () => { state.pressed.item = true; });

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    held.clear();
    state.up = state.down = state.left = state.right = state.drift = false;
    release();
  });

  return {
    state,
    // Steering axis combining keys and held mouse, -1 (left) .. 1 (right).
    steerAxis() {
      const keys = (state.right ? 1 : 0) - (state.left ? 1 : 0);
      if (keys !== 0) return keys;
      return state.mouseHeld ? state.mouseSteer : 0;
    },
    consume(name) {
      const was = state.pressed[name];
      state.pressed[name] = false;
      return was;
    },
  };
}
