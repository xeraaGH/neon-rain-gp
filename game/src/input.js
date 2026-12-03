// Keyboard + mouse input. One job: read the player's hands.
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    up: false, down: false, left: false, right: false,
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    pressed: new Set(), // keys pressed since last poll (for menus)
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) { state[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR') {
      if (!keys.has(e.code)) state.pressed.add(e.code);
      e.preventDefault();
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) state[KEYMAP[e.code]] = false;
    keys.delete(e.code);
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    state.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
    state.mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    state.mouse.clicked = true;
  });

  state.pollMenu = () => {
    const clicked = state.mouse.clicked;
    state.mouse.clicked = false;
    const pressed = new Set(state.pressed);
    state.pressed.clear();
    return { clicked, clickX: state.mouse.clickX, clickY: state.mouse.clickY, pressed };
  };
  return state;
}
