// Tumbleworks main: boots the sandbox, runs the loop, wires tools to the world,
// and stages the screenshot scenes (?shot=bridge|tower|catapult|build).
import { createWorld, addBeam, addBox, addBall, addWheel, addAnchor, addCart,
  eraseAt, spawnDebris, addFlash, challengeList, computeScore, loadShotScene,
  GROUND_Y, GAP, TARGET, WORLD_W, WORLD_H } from './world.js';
import { stepPhysics, explode, GRAVITY } from './physics.js';
import { MATERIALS, TOOL_ORDER } from './materials.js';
import { drawScene, buildToolbar, renderGoals, renderStats } from './render.js';
import { createView, bindPointer, bindKeyboard, snapPoint, dragGrabbed,
  pickNearestFreePoint } from './input.js';
import { unlockAudio, soundPlace, soundSnap, soundScore, soundPop, soundThud } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const toolbarEl = document.getElementById('toolbar');
const goalsEl = document.getElementById('goals');
const statsEl = document.getElementById('stats');
const statusEl = document.getElementById('status');
const toastEl = document.getElementById('toast');
const srStatus = document.getElementById('sr-status');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1');

let world = createWorld();
let activeTool = 'beam';
let view = createView();
let lastTime = 0;
let hudTick = 0;
let announced = new Set();

function setStatus(text) {
  statusEl.textContent = text;
  srStatus.textContent = text;
}

function toast(text) {
  toastEl.textContent = text;
  setTimeout(() => { if (toastEl.textContent === text) toastEl.textContent = ''; }, 2600);
}

function pickTool(key) {
  activeTool = key;
  view.dragFrom = null;
  view.grabbed = null;
  buildToolbar(toolbarEl, TOOL_ORDER, activeTool, pickTool);
  setStatus(`${MATERIALS[key].label} tool — ${toolHint(key)}`);
  canvas.style.cursor = key === 'grab' ? 'grab' : 'crosshair';
}

function toolHint(key) {
  switch (key) {
    case 'beam': case 'plank': case 'rope': return 'drag between two points to span a member';
    case 'box': return 'click to drop a box';
    case 'wheel': return 'click to drop a rolling wheel';
    case 'ball': return 'click to drop a ball';
    case 'anchor': return 'click to pin a fixed anchor point';
    case 'grab': return 'drag any free point around';
    case 'bomb': return 'click to blast everything nearby';
    case 'erase': return 'click near a beam or ball to remove it';
    default: return '';
  }
}

function placeDragMember(from, to) {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  if (len < 18) return;
  addBeam(world, from.x, from.y, to.x, to.y, activeTool);
  soundPlace();
  setStatus(`${MATERIALS[activeTool].label} placed — ${Math.round(len)}px long`);
}

function press(p, shiftKey) {
  unlockAudio();
  const q = snapPoint(p, shiftKey);
  if (activeTool === 'beam' || activeTool === 'plank' || activeTool === 'rope') {
    view.dragFrom = q;
    return;
  }
  if (activeTool === 'grab') {
    view.grabbed = pickNearestFreePoint(world, q);
    return;
  }
  if (activeTool === 'bomb') {
    const hit = explode(world.points, q.x, q.y, 190, 16);
    spawnDebris(world, q.x, q.y, '#ffb02e', 18);
    soundSnap();
    setStatus(`Boom! ${hit} points blasted.`);
    return;
  }
  if (activeTool === 'erase') {
    const n = eraseAt(world, q.x, q.y);
    if (n > 0) { soundPop(); setStatus(`Removed ${n} piece${n > 1 ? 's' : ''}.`); }
    return;
  }
  if (activeTool === 'box') { addBox(world, q.x, q.y, 62); soundPlace(); }
  if (activeTool === 'wheel') { addWheel(world, q.x, q.y, 17); soundPlace(); }
  if (activeTool === 'ball') { addBall(world, q.x, q.y, 15); soundPop(); }
  if (activeTool === 'anchor') { addAnchor(world, q.x, q.y); soundPlace(); }
  setStatus(`${MATERIALS[activeTool].label} placed at ${Math.round(q.x)}, ${Math.round(q.y)}`);
}

function move(p) {
  if (view.grabbed) dragGrabbed(view);
}

function release(p, shiftKey) {
  if (view.dragFrom) {
    const q = snapPoint(p, shiftKey);
    placeDragMember(view.dragFrom, q);
    view.dragFrom = null;
  }
  view.grabbed = null;
}

function togglePause() {
  world.paused = !world.paused;
  document.getElementById('btn-sim').textContent = world.paused ? '▶ Resume' : '⏸ Pause';
  setStatus(world.paused ? 'Paused — your build holds still.' : 'Simulation running.');
}

function flipGravity() {
  world.gravity = world.gravity > 0 ? -GRAVITY : GRAVITY;
  toast(world.gravity > 0 ? 'Gravity: down ↓' : 'Gravity: UP ↑ — everything floats!');
  setStatus(`Gravity flipped ${world.gravity > 0 ? 'down' : 'up'}.`);
}

function gustWind() {
  world.windTime = 90;
  world.wind = 2.2;
  toast('💨 Wind gust!');
}

function resetWorld() {
  const keepShot = shot;
  world = createWorld();
  if (keepShot) loadShotScene(world, keepShot);
  setStatus('Fresh bench — build something, then break it.');
}

function clearWorld() {
  world = createWorld();
  toast('Bench cleared.');
  setStatus('Fresh bench — build something, then break it.');
}

// ---- Scoring checks, run after each physics step. ----
function checkEvents(snapped) {
  if (snapped > 0) {
    world.broken += snapped;
    soundSnap();
    for (const l of world.links) {
      if (l.broken && !l.counted) {
        l.counted = true;
        spawnDebris(world, (l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2, '#ff5d5d', 5);
      }
    }
  }
  // Tallest point of the structure that is still standing: walk the unbroken
  // links out from every point resting on the ground, so a flung ball or a
  // falling plank never counts as tower height.
  const grounded = new Set();
  const adjacency = new Map();
  for (const l of world.links) {
    if (l.broken) continue;
    if (!adjacency.has(l.a)) adjacency.set(l.a, []);
    if (!adjacency.has(l.b)) adjacency.set(l.b, []);
    adjacency.get(l.a).push(l.b);
    adjacency.get(l.b).push(l.a);
  }
  const queue = [];
  for (const p of world.points) {
    if (p.y >= GROUND_Y - 4 && p.y <= GROUND_Y + 4 && !p.pinned) { grounded.add(p); queue.push(p); }
  }
  let top = GROUND_Y;
  while (queue.length > 0) {
    const p = queue.pop();
    if (p.y < top) top = p.y;
    for (const n of adjacency.get(p) || []) {
      if (!grounded.has(n)) { grounded.add(n); queue.push(n); }
    }
  }
  world.towerBest = Math.max(world.towerBest, GROUND_Y - top);
  // Cart across the canyon?
  for (const cart of world.carts) {
    if (!world.cartCrossed && cart.body.tr.x > GAP.x1 + 30) {
      world.cartCrossed = true;
      addFlash(world, GAP.x1 + 60, GROUND_Y - 140, 'BRIDGE CROSSED! +500');
      soundScore();
      toast('🎉 The cart crossed your bridge! +500');
      announce('bridge');
    }
  }
  // Balls sunk in the target ring.
  for (const b of world.balls) {
    if (b.scored) continue;
    const p = b.point;
    if (Math.hypot(p.x - TARGET.x, p.y - TARGET.y) < TARGET.r && Math.abs(p.y - p.py) < 6) {
      b.scored = true;
      world.scoredBalls++;
      addFlash(world, TARGET.x, TARGET.y - 60, `SUNK! ${world.scoredBalls}/3 +150`);
      soundScore();
      if (world.scoredBalls >= 3) announce('target');
    }
  }
  if (world.towerBest >= 380 && !announced.has('tower')) {
    announce('tower');
    addFlash(world, 640, 120, 'TOWER 380px! +height');
    soundScore();
    toast('🏗️ Tower reached 380px!');
  }
}

function announce(id) {
  announced.add(id);
}

function updateHud() {
  const score = computeScore(world);
  renderGoals(goalsEl, challengeList(world));
  renderStats(statsEl, world, score);
}

function frame(t) {
  const dt = Math.min(50, t - lastTime || 16);
  lastTime = t;
  if (!world.paused) {
    world.time++;
    if (world.windTime > 0) {
      world.windTime--;
      if (world.windTime === 0) world.wind = 0;
    }
    const snapped = stepPhysics(
      world.points, world.links,
      { left: 0, right: WORLD_W, ground: GROUND_Y, ceiling: 0 },
      GAP, world.gravity, world.wind,
    );
    // Spin each wheel's spokes by how far its hub rolled this step.
    for (const w of world.wheels) w.angle += (w.hub.x - w.hub.px) / w.r;
    checkEvents(snapped);
    // Particles and flashes age out.
    for (const pt of world.particles) {
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.25; pt.life--;
    }
    world.particles = world.particles.filter((pt) => pt.life > 0);
    for (const f of world.flashes) { f.y -= 0.6; f.life--; }
    world.flashes = world.flashes.filter((f) => f.life > 0);
    // Sweep balls erased or fallen into the canyon pit.
    world.balls = world.balls.filter((b) => b.point.y < 9000);
    world.points = world.points.filter((p) => p.y < 9000);
    world.links = world.links.filter((l) => l.a.y < 9000 && l.b.y < 9000);
  }
  drawScene(ctx, world, view);
  hudTick += dt;
  if (hudTick > 350) { hudTick = 0; updateHud(); }
  requestAnimationFrame(frame);
}

// ---- Boot. ----
if (shot) {
  loadShotScene(world, shot);
  // Let the staged scene settle into motion before the first paint the
  // screenshot sees; the loop keeps it moving after that. Breaks during the
  // settle count in the HUD just like breaks during play.
  let settledSnaps = 0;
  for (let i = 0; i < 18; i++) {
    settledSnaps += stepPhysics(world.points, world.links,
      { left: 0, right: WORLD_W, ground: GROUND_Y, ceiling: 0 },
      GAP, world.gravity, 0);
  }
  world.broken += settledSnaps;
  checkEvents(0);
} else {
  // A gentle starter build so a first-time player sees what is possible.
  addBox(world, 300, GROUND_Y - 30, 62);
  addWheel(world, 620, GROUND_Y - 17, 17);
  addBall(world, 900, 160, 15);
}

buildToolbar(toolbarEl, TOOL_ORDER, activeTool, pickTool);
bindPointer(canvas, view, { press, move, release });
bindKeyboard({
  pickTool,
  togglePause,
  flipGravity,
  gustWind,
  reset: resetWorld,
  clear: clearWorld,
});
document.getElementById('btn-sim').addEventListener('click', togglePause);
document.getElementById('btn-gravity').addEventListener('click', flipGravity);
document.getElementById('btn-wind').addEventListener('click', gustWind);
document.getElementById('btn-clear').addEventListener('click', clearWorld);
updateHud();
setStatus(shot ? `Scene: ${shot} — watch it play, then build your own.` : 'Build something, then break it.');
window.__tumbleworks = { world: () => world, pickTool, version: 1 };
requestAnimationFrame(frame);
