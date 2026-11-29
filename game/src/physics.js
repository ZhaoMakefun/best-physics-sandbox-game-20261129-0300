// Tumbleworks physics core: a small verlet point-and-beam engine written for this game.
// Points carry position and previous position (velocity is implicit); links hold two
// points at a rest length and snap when over-strained, so structures sag, groan and fail.
export const GRAVITY = 0.55;
export const ITERATIONS = 4;

export function makePoint(x, y, pinned = false, radius = 0) {
  return { x, y, px: x, py: y, pinned, radius, id: -1 };
}

export function makeLink(a, b, kind, strength) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b, kind,
    rest: Math.hypot(dx, dy),
    strength,
    strain: 0,
    broken: false,
  };
}

// One fixed step of the world. `bounds` is {left, right, ground, ceiling} in canvas
// pixels; `gap` is an optional {x0, x1} canyon in the ground the points can fall into.
export function stepPhysics(points, links, bounds, gap, gravity, wind) {
  for (const p of points) {
    if (p.pinned) { p.px = p.x; p.py = p.y; continue; }
    const vx = (p.x - p.px) * 0.992;
    const vy = (p.y - p.py) * 0.992;
    p.px = p.x;
    p.py = p.y;
    p.x += vx + wind;
    p.y += vy + gravity;
  }
  for (let iter = 0; iter < ITERATIONS; iter++) {
    for (const l of links) {
      if (l.broken) continue;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - l.rest) / dist;
      l.strain = Math.abs(diff);
      const wa = l.a.pinned ? 0 : 1;
      const wb = l.b.pinned ? 0 : 1;
      const sum = wa + wb;
      if (sum === 0) continue;
      const ox = dx * diff * 0.5;
      const oy = dy * diff * 0.5;
      l.a.x += (ox * 2 * wa) / sum;
      l.a.y += (oy * 2 * wa) / sum;
      l.b.x -= (ox * 2 * wb) / sum;
      l.b.y -= (oy * 2 * wb) / sum;
    }
    for (const p of points) {
      if (p.pinned) continue;
      const r = p.radius;
      if (p.x < bounds.left + r) p.x = bounds.left + r;
      if (p.x > bounds.right - r) p.x = bounds.right - r;
      if (p.y < bounds.ceiling + r) p.y = bounds.ceiling + r;
      const overGap = gap && p.x > gap.x0 && p.x < gap.x1;
      if (!overGap && p.y > bounds.ground - r) {
        p.y = bounds.ground - r;
        // Ground friction: damp the sideways slide on contact.
        p.px = p.x - (p.x - p.px) * 0.4;
      }
      if (p.y > bounds.ground + 400) { p.y = bounds.ground + 400; p.py = p.y; }
    }
  }
  // Points rest on beams: push any free point out of the beam it touches, so
  // wheels roll across a bridge deck and boxes stack instead of falling through.
  for (let pass = 0; pass < 2; pass++) collidePointsWithLinks(points, links);
  // Break links whose strain passed their material limit; report how many snapped.
  let snapped = 0;
  for (const l of links) {
    if (!l.broken && l.strain > l.strength) { l.broken = true; snapped++; }
  }
  return snapped;
}

// Push free points out of the beams they touch, so parts rest and roll on
// each other instead of passing through. A point that is itself an endpoint of
// the beam is skipped, and a point resting on a beam loses a little slide.
// Only the point moves: pushing the beam's own ends as well feeds energy
// back into the structure and shakes it apart.
export function collidePointsWithLinks(points, links) {
  for (const p of points) {
    if (p.pinned) continue;
    const reach = p.radius + 4;
    for (const l of links) {
      if (l.broken || l.a === p || l.b === p) continue;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = l.a.x + t * dx;
      const cy = l.a.y + t * dy;
      let ox = p.x - cx;
      let oy = p.y - cy;
      const d = Math.hypot(ox, oy);
      if (d >= reach || d < 0.001) continue;
      ox /= d;
      oy /= d;
      const push = reach - d;
      // The point's velocity before the push, so contact can be inelastic:
      // pushing the point out without touching its velocity would add the
      // push itself as new velocity every step and bounce parts apart.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      p.x += ox * push;
      p.y += oy * push;
      const vn = vx * ox + vy * oy;
      const tx = (vx - vn * ox) * 0.9;
      const ty = (vy - vn * oy) * 0.9;
      p.px = p.x - tx;
      p.py = p.y - ty;
    }
  }
}

// Push every free point away from (cx, cy): the explosion tool's impulse.
export function explode(points, cx, cy, radius, power) {
  let hit = 0;
  for (const p of points) {
    if (p.pinned) continue;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 0.01) {
      const push = power * (1 - d / radius);
      p.px -= (dx / d) * push;
      p.py -= (dy / d) * push;
      hit++;
    }
  }
  return hit;
}

// Nearest free point within `maxDist` of (x, y), for the grab and erase tools.
export function nearestPoint(points, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// Distance from (x, y) to the segment a-b, for picking a beam to erase.
export function distanceToLink(l, x, y) {
  const dx = l.b.x - l.a.x;
  const dy = l.b.y - l.a.y;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((x - l.a.x) * dx + (y - l.a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = l.a.x + t * dx;
  const cy = l.a.y + t * dy;
  return Math.hypot(x - cx, y - cy);
}
