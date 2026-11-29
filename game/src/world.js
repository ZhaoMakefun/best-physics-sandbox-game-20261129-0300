// Tumbleworks world: the parts the player builds, the canyon and target the level
// provides, the three challenges, and the staged scenes used for screenshots.
import { makePoint, makeLink, GRAVITY } from './physics.js';
import { MATERIALS, mulberry32 } from './materials.js';

export const WORLD_W = 1280;
export const WORLD_H = 640;
export const GROUND_Y = 560;
export const GAP = { x0: 560, x1: 760 };
export const TARGET = { x: 1120, y: GROUND_Y - 46, r: 42 };

export function createWorld() {
  return {
    points: [],
    links: [],
    balls: [],      // free rolling spheres: {point, r}
    wheels: [],     // rolling wheels: {hub, rim[], r}
    carts: [],      // cart bodies: {body points, wheels}
    gravity: GRAVITY,
    wind: 0,
    windTime: 0,
    paused: false,
    built: 0,       // parts the player placed this session
    broken: 0,      // links snapped so far
    scoredBalls: 0, // balls landed in the target ring
    cartCrossed: false,
    towerBest: 0,   // highest point of any built part, in px above the ground
    time: 0,
    particles: [],  // break / impact sparks: {x,y,vx,vy,life,color}
    flashes: [],    // floating score text: {x,y,text,life}
    nextId: 1,
  };
}

function addPoint(world, x, y, pinned = false, radius = 0) {
  const p = makePoint(x, y, pinned, radius);
  p.id = world.nextId++;
  world.points.push(p);
  return p;
}

function addLink(world, a, b, kind) {
  const mat = MATERIALS[kind];
  const l = makeLink(a, b, kind, mat.strength);
  l.kind = kind;
  world.links.push(l);
  return l;
}

export function addBeam(world, x1, y1, x2, y2, kind) {
  const a = addPoint(world, x1, y1);
  const b = addPoint(world, x2, y2);
  addLink(world, a, b, kind);
  world.built++;
  return { a, b };
}

export function addBox(world, cx, cy, size) {
  const h = size / 2;
  const tl = addPoint(world, cx - h, cy - h);
  const tr = addPoint(world, cx + h, cy - h);
  const br = addPoint(world, cx + h, cy + h);
  const bl = addPoint(world, cx - h, cy + h);
  addLink(world, tl, tr, 'box');
  addLink(world, tr, br, 'box');
  addLink(world, br, bl, 'box');
  addLink(world, bl, tl, 'box');
  addLink(world, tl, br, 'box');
  addLink(world, tr, bl, 'box');
  world.built++;
  return { tl, tr, br, bl };
}

export function addBall(world, cx, cy, r) {
  const p = addPoint(world, cx, cy, false, r);
  world.balls.push({ point: p, r });
  world.built++;
  return p;
}

// A wheel is one rolling point with a real radius: it rests and rolls on the
// ground and on beams through the normal point collisions, and the renderer
// draws its spokes spinning from how far it has rolled. A wheel built from
// rim points and spokes kept tearing itself apart on the beams it rolled over,
// so the wheel is a disc, not a little truss.
export function addWheel(world, cx, cy, r) {
  const hub = addPoint(world, cx, cy, false, r);
  world.wheels.push({ hub, r, angle: 0 });
  world.built++;
  return { hub, r, angle: 0 };
}

// A little cart: a narrow box body on two wheels, ready to roll across a bridge.
// The body is exactly as wide as the wheelbase, so the body-to-hub links are
// vertical: a diagonal link would let the body swing down like a pendulum and
// squeeze the wheels against the deck. The body sits clear above the wheel tops.
export function addCart(world, cx, cy) {
  const body = addBox(world, cx, cy - 45, 44);
  const w1 = addWheel(world, cx - 22, cy + 8, 15);
  const w2 = addWheel(world, cx + 22, cy + 8, 15);
  addLink(world, body.bl, w1.hub, 'beam');
  addLink(world, body.br, w2.hub, 'beam');
  // Cross-brace the body to the far hubs so the box cannot tip over while
  // the cart rolls; without it the body swings like a pendulum on its wheels.
  addLink(world, body.tl, w2.hub, 'beam');
  addLink(world, body.tr, w1.hub, 'beam');
  world.carts.push({ body, wheels: [w1, w2] });
  return { body, wheels: [w1, w2] };
}

export function addAnchor(world, x, y) {
  const p = addPoint(world, x, y, true, 5);
  world.built++;
  return p;
}

// Snap a link at (x, y) out of the world, with a puff of debris.
export function eraseAt(world, x, y) {
  let removed = 0;
  for (const l of world.links) {
    if (l.broken) continue;
    const mx = (l.a.x + l.b.x) / 2;
    const my = (l.a.y + l.b.y) / 2;
    if (Math.hypot(mx - x, my - y) < 26) {
      l.broken = true;
      spawnDebris(world, mx, my, MATERIALS[l.kind].color, 6);
      removed++;
    }
  }
  for (const b of world.balls) {
    if (Math.hypot(b.point.x - x, b.point.y - y) < b.r + 10) {
      b.point.y = 99999; // dropped far below the world; swept up by cleanup
      removed++;
    }
  }
  return removed;
}

export function spawnDebris(world, x, y, color, n) {
  const rnd = mulberry32((x * 31 + y * 17 + world.time) | 0);
  for (let i = 0; i < n; i++) {
    world.particles.push({
      x, y,
      vx: (rnd() - 0.5) * 7,
      vy: -rnd() * 5 - 1,
      life: 26 + rnd() * 20,
      color,
    });
  }
}

export function addFlash(world, x, y, text) {
  world.flashes.push({ x, y, text, life: 70 });
}

// The three challenges, each with a live progress readout for the HUD.
export function challengeList(world) {
  const tower = Math.round(world.towerBest);
  return [
    {
      id: 'bridge',
      done: world.cartCrossed,
      title: 'Bridge the canyon',
      sub: world.cartCrossed ? 'Cart rolled across!' : 'Span the gap, then roll the cart over it',
    },
    {
      id: 'tower',
      done: tower >= 380,
      title: 'Tower to the sky',
      sub: `Tallest build so far: ${tower}px — reach 380px`,
    },
    {
      id: 'target',
      done: world.scoredBalls >= 3,
      title: 'Sink three balls',
      sub: `Balls in the ring: ${world.scoredBalls} / 3 — launch them from the left`,
    },
  ];
}

// Score: construction, height, crossings and sunk balls, minus breakage.
export function computeScore(world) {
  return (
    world.built * 10 +
    Math.round(world.towerBest) +
    (world.cartCrossed ? 500 : 0) +
    world.scoredBalls * 150 -
    world.broken * 2
  );
}

// ---- Staged scenes: deterministic starting builds for the screenshots. ----

function trussBridge(world) {
  // A beam truss across the canyon with a flat road deck at ground level: the
  // top chord IS the road the cart rolls on, and the bracing hangs below it
  // into the gap, so nothing crosses the cart's path. The ends bury into the
  // cliff lips and are pinned there.
  const deckY = GROUND_Y;
  const step = 40;
  let prevTop = null;
  let prevBot = null;
  for (let x = GAP.x0 - 20; x <= GAP.x1 + 20; x += step) {
    const top = addPoint(world, x, deckY);
    const bot = addPoint(world, x, deckY + 44);
    if (prevTop) {
      addLink(world, prevTop, top, 'beam');
      addLink(world, prevBot, bot, 'beam');
      addLink(world, prevTop, bot, 'beam');
      addLink(world, prevBot, top, 'beam');
    }
    prevTop = top;
    prevBot = bot;
  }
  // Pin the ends to the cliffs so the bridge hangs from its anchors.
  world.points[0].pinned = true;
  world.points[1].pinned = true;
  const last = world.points[world.points.length - 2];
  const lastB = world.points[world.points.length - 1];
  last.pinned = true;
  lastB.pinned = true;
  addCart(world, GAP.x0 - 130, GROUND_Y - 23);
  // Roll the cart onto the deck instead: park a second cart mid-crossing on
  // the road itself, so the shot catches a vehicle on the player's build.
  const crosser = addCart(world, 660, GROUND_Y - 23);
  const cartPoints = [crosser.body.tl, crosser.body.tr, crosser.body.br, crosser.body.bl,
    crosser.wheels[0].hub, crosser.wheels[1].hub];
  for (const p of cartPoints) p.px = p.x - 1.0;
  addBall(world, 180, 120, 16);
  addBall(world, 260, 90, 13);
}

function tallTower(world) {
  // A braced lattice tower: two columns with cross-bracing at every level, so it
  // stands on its own until the wrecking ball arrives. It stands on solid
  // ground right of the canyon — never over the gap, or it would fall straight in.
  const cx = 880;
  const half = 36;
  const levels = 8;
  const step = 46;
  let prevL = null;
  let prevR = null;
  for (let i = 0; i <= levels; i++) {
    const y = GROUND_Y - i * step;
    const left = addPoint(world, cx - half, y);
    const right = addPoint(world, cx + half, y);
    addLink(world, left, right, 'beam');
    if (prevL) {
      addLink(world, prevL, left, 'beam');
      addLink(world, prevR, right, 'beam');
      addLink(world, prevL, right, 'beam');
      addLink(world, prevR, left, 'beam');
    }
    prevL = left;
    prevR = right;
  }
  addBox(world, cx, GROUND_Y - levels * step - 34, 56);
  // Wrecking ball on a rope, already swinging into the tower's midriff.
  const anchor = addAnchor(world, 620, 90);
  const ball = addBall(world, 760, 260, 26);
  addLink(world, anchor, ball, 'rope');
  ball.px = ball.x - 9;
  ball.py = ball.y - 1;
  addBall(world, 180, 120, 15);
  addBall(world, 260, 200, 12);
}

function catapultScene(world) {
  // A beam catapult arm, a ball already in the air arcing toward the ring.
  const base = addBox(world, 240, GROUND_Y - 30, 60);
  const pivot = addPoint(world, 240, GROUND_Y - 90);
  addLink(world, base.tl, pivot, 'beam');
  addLink(world, base.tr, pivot, 'beam');
  const armA = addPoint(world, 150, GROUND_Y - 150);
  const armB = addPoint(world, 350, GROUND_Y - 60);
  addLink(world, pivot, armA, 'plank');
  addLink(world, pivot, armB, 'plank');
  const flying = addBall(world, 500, 320, 16);
  flying.px = flying.x - 6;
  flying.py = flying.y + 11;
  addBall(world, 180, 140, 14);
  addBall(world, 700, 420, 15);
  addWheel(world, 880, GROUND_Y - 16, 16);
  addWheel(world, 950, GROUND_Y - 16, 16);
}

function freshBuild(world) {
  // A half-finished build: a small tower, a bridge stub, a wheel and balls — the
  // sandbox as a player leaves it mid-session, toolbar in view.
  addBox(world, 300, GROUND_Y - 30, 64);
  addBox(world, 380, GROUND_Y - 28, 56);
  addBeam(world, 380, GROUND_Y - 10, 480, GROUND_Y - 10, 'beam');
  addBeam(world, 380, GROUND_Y - 60, 480, GROUND_Y - 10, 'beam');
  addBeam(world, 430, GROUND_Y - 10, 430, GROUND_Y - 90, 'beam');
  addWheel(world, 850, GROUND_Y - 18, 18);
  addBall(world, 820, 200, 15);
  addBall(world, 900, 120, 12);
  addBall(world, 150, 150, 16);
}

export function loadShotScene(world, shot) {
  if (shot === 'bridge') trussBridge(world);
  else if (shot === 'tower') tallTower(world);
  else if (shot === 'catapult') catapultScene(world);
  else freshBuild(world);
}
