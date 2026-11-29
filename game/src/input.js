// Tumbleworks input: mouse placement on the canvas and the keyboard shortcuts.
// The canvas is scaled to fit its box; pointer positions are mapped back into the
// 1280x640 world coordinates the physics runs in.
import { MATERIALS } from './materials.js';
import { nearestPoint } from './physics.js';

export function createView() {
  return {
    mouse: { x: 0, y: 0 },
    dragFrom: null,   // start point of an aimed beam / rope / plank
    grabbed: null,    // point the grab tool is dragging
    down: false,
  };
}

export function canvasPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 640,
  };
}

// Snap a placement to the 20px build grid when the player holds Shift.
export function snapPoint(p, snap) {
  if (!snap) return { x: Math.round(p.x), y: Math.round(p.y) };
  return { x: Math.round(p.x / 20) * 20, y: Math.round(p.y / 20) * 20 };
}

export function bindPointer(canvas, view, handlers) {
  canvas.addEventListener('pointerdown', (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = canvasPoint(canvas, ev.clientX, ev.clientY);
    view.mouse = p;
    view.down = true;
    handlers.press(p, ev.shiftKey);
  });
  canvas.addEventListener('pointermove', (ev) => {
    const p = canvasPoint(canvas, ev.clientX, ev.clientY);
    view.mouse = p;
    handlers.move(p, ev.shiftKey);
  });
  canvas.addEventListener('pointerup', (ev) => {
    const p = canvasPoint(canvas, ev.clientX, ev.clientY);
    view.mouse = p;
    view.down = false;
    handlers.release(p, ev.shiftKey);
  });
  canvas.addEventListener('pointerleave', () => {
    view.down = false;
    handlers.release(view.mouse, false);
  });
}

// Keyboard: number keys pick tools, the rest drive the simulation.
export function bindKeyboard(handlers) {
  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const toolKey = Object.keys(MATERIALS).find((k) => MATERIALS[k].key === ev.key);
    if (toolKey) { handlers.pickTool(toolKey); return; }
    switch (ev.key) {
      case ' ': ev.preventDefault(); handlers.togglePause(); break;
      case 'g': case 'G': handlers.flipGravity(); break;
      case 'w': case 'W': handlers.gustWind(); break;
      case 'r': case 'R': handlers.reset(); break;
      case 'c': case 'C': handlers.clear(); break;
      case 'p': case 'P': handlers.togglePause(); break;
      default: break;
    }
  });
}

// The grab tool's drag: pull a point toward the cursor with a soft spring.
export function dragGrabbed(view) {
  if (!view.grabbed) return;
  const p = view.grabbed;
  p.x += (view.mouse.x - p.x) * 0.35;
  p.y += (view.mouse.y - p.y) * 0.35;
  p.px = p.x;
  p.py = p.y;
}

export function pickNearestFreePoint(world, p, maxDist = 30) {
  return nearestPoint(world.points, p.x, p.y, maxDist);
}
