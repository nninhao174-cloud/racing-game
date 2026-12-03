// Ember Ridge GP — keyboard and pointer input. The world only ever sees a
// plain {up, down, left, right} object, so the sim test can drive the same
// race without a browser.

export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    steer: 0, // -1..1, from pointer steering when the mouse is held
    pointerSteer: false,
    anyKey: false,
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function attachInput(input, onAction) {
  const down = (e) => {
    const field = KEYMAP[e.code];
    if (field) {
      input[field] = true;
      input.anyKey = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      input.anyKey = true;
      onAction(e.code === 'Enter' ? 'confirm' : 'brake');
      e.preventDefault();
    }
    if (e.code === 'KeyP') onAction('pause');
    if (e.code === 'KeyR') onAction('restart');
    if (e.code === 'KeyM') onAction('mute');
  };
  const up = (e) => {
    const field = KEYMAP[e.code];
    if (field) input[field] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.steer = 0;
  });
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

// Pointer steering: hold the mouse on the road and the car steers toward
// it, for players who would rather drive with a mouse than keys.
export function attachPointerSteering(input, canvas, getCar) {
  const move = (e) => {
    if (!input.pointerSteer) return;
    const car = getCar();
    if (!car) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const want = Math.atan2(my - cy, mx - cx);
    let d = want - car.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    input.steer = Math.max(-1, Math.min(1, d * 1.6));
    input.up = true;
  };
  const start = (e) => {
    input.pointerSteer = true;
    move(e);
  };
  const end = () => {
    input.pointerSteer = false;
    input.steer = 0;
    input.up = false;
  };
  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
}
