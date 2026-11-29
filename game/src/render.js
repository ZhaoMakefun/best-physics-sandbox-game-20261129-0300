// Tumbleworks rendering: the canvas scene (sky, canyon, parts, stress, particles)
// and the DOM toolbar / HUD that sit around it.
import { MATERIALS, strainColor } from './materials.js';
import { GROUND_Y, GAP, TARGET, WORLD_W, WORLD_H } from './world.js';
import { distanceToLink } from './physics.js';

export function drawScene(ctx, world, view) {
  const W = WORLD_W;
  const H = WORLD_H;
  // Sky: dusk gradient with a low sun and far hills, so the scene reads as built, not dumped.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1b2a4a');
  sky.addColorStop(0.55, '#3a4a6b');
  sky.addColorStop(1, '#7a5a44');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(1080, 110, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 138, 0.25)';
  ctx.beginPath();
  ctx.arc(1080, 110, 64, 0, Math.PI * 2);
  ctx.fill();
  // Far hills.
  ctx.fillStyle = '#2c3a55';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  ctx.quadraticCurveTo(220, 380, 460, 460);
  ctx.quadraticCurveTo(760, 540, 1020, 440);
  ctx.quadraticCurveTo(1160, 390, W, 450);
  ctx.lineTo(W, GROUND_Y);
  ctx.lineTo(0, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  // Build grid, faint, so placements read as deliberate.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, GROUND_Y); }
  for (let y = 0; y <= GROUND_Y; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // Ground: two cliffs with a canyon between them.
  ctx.fillStyle = '#4a3a28';
  ctx.fillRect(0, GROUND_Y, GAP.x0, H - GROUND_Y);
  ctx.fillRect(GAP.x1, GROUND_Y, W - GAP.x1, H - GROUND_Y);
  ctx.fillStyle = '#5d7a3a';
  ctx.fillRect(0, GROUND_Y, GAP.x0, 10);
  ctx.fillRect(GAP.x1, GROUND_Y, W - GAP.x1, 10);
  // Canyon warning stripes on both lips.
  ctx.fillStyle = '#ffb02e';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(GAP.x0 - 8 - i * 14, GROUND_Y - 26, 8, 26);
    ctx.fillRect(GAP.x1 + i * 14, GROUND_Y - 26, 8, 26);
  }
  ctx.fillStyle = '#0e1420';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CANYON — bridge it!', (GAP.x0 + GAP.x1) / 2, GROUND_Y + 46);
  // Target ring on the right.
  ctx.strokeStyle = '#5fd68a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(TARGET.x, TARGET.y, TARGET.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(95, 214, 138, 0.18)';
  ctx.beginPath();
  ctx.arc(TARGET.x, TARGET.y, TARGET.r - 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5fd68a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('TARGET', TARGET.x, TARGET.y - TARGET.r - 8);
  // Wind streaks.
  if (world.windTime > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = 60 + i * 62;
      const x = ((world.time * 14 + i * 173) % 1400) - 60;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 70, y);
      ctx.stroke();
    }
  }
  drawLinks(ctx, world);
  drawBallsAndWheels(ctx, world);
  drawParticles(ctx, world);
  drawFlashes(ctx, world);
  // Drag preview line while the player aims a beam / rope / plank.
  if (view.dragFrom) {
    ctx.strokeStyle = 'rgba(255, 176, 46, 0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(view.dragFrom.x, view.dragFrom.y);
    ctx.lineTo(view.mouse.x, view.mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(view.dragFrom.x, view.dragFrom.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grabbed point highlight.
  if (view.grabbed) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(view.grabbed.x, view.grabbed.y, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Paused banner.
  if (world.paused) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffb02e';
    ctx.font = '900 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2 - 8);
    ctx.fillStyle = '#eef1f6';
    ctx.font = '16px sans-serif';
    ctx.fillText('Space to resume — your build holds still', W / 2, H / 2 + 24);
  }
}

function drawLinks(ctx, world) {
  for (const l of world.links) {
    if (l.broken) continue;
    const mat = MATERIALS[l.kind] || MATERIALS.beam;
    ctx.strokeStyle = strainColor(mat, l.strain, l.strength);
    ctx.lineCap = 'round';
    if (l.kind === 'rope') {
      // Ropes sag: draw a slight curve instead of a straight line.
      const mx = (l.a.x + l.b.x) / 2;
      const my = (l.a.y + l.b.y) / 2 + 6;
      ctx.lineWidth = mat.width;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.quadraticCurveTo(mx, my, l.b.x, l.b.y);
      ctx.stroke();
    } else {
      ctx.lineWidth = mat.width;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.lineTo(l.b.x, l.b.y);
      ctx.stroke();
      // A darker core line gives beams a plank-like texture.
      if (mat.width >= 6) {
        ctx.strokeStyle = mat.dark;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(l.a.x, l.a.y);
        ctx.lineTo(l.b.x, l.b.y);
        ctx.stroke();
      }
    }
    // Joint dots at free ends.
    for (const p of [l.a, l.b]) {
      if (!p.pinned) {
        ctx.fillStyle = '#20242e';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Anchors: pinned points get a bolt marker.
  ctx.fillStyle = '#b8bec9';
  for (const p of world.points) {
    if (!p.pinned) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d6675';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBallsAndWheels(ctx, world) {
  for (const b of world.balls) {
    const p = b.point;
    if (p.y > 9000) continue;
    const grad = ctx.createRadialGradient(p.x - b.r * 0.3, p.y - b.r * 0.3, 2, p.x, p.y, b.r);
    grad.addColorStop(0, '#ff9a8a');
    grad.addColorStop(1, '#c93a3a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a1f1f';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(p.x - b.r * 0.35, p.y - b.r * 0.35, b.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const w of world.wheels) {
    const h = w.hub;
    if (h.y > 9000) continue;
    // A solid disc: rim, four spokes turned by how far it has rolled, hub dot.
    ctx.fillStyle = '#2c3a55';
    ctx.beginPath();
    ctx.arc(h.x, h.y, w.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4e9fd8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(h.x, h.y, w.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#9ecdf0';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = w.angle + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y);
      ctx.lineTo(h.x + Math.cos(a) * (w.r - 2), h.y + Math.sin(a) * (w.r - 2));
      ctx.stroke();
    }
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / 40);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function drawFlashes(ctx, world) {
  ctx.textAlign = 'center';
  for (const f of world.flashes) {
    ctx.globalAlpha = Math.min(1, f.life / 40);
    ctx.fillStyle = '#ffd98a';
    ctx.font = '900 22px sans-serif';
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// ---- DOM: toolbar buttons, challenge list and build stats. ----

export function buildToolbar(toolbarEl, tools, active, onPick) {
  toolbarEl.innerHTML = '';
  for (const key of tools) {
    const mat = MATERIALS[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool' + (key === active ? ' active' : '');
    btn.dataset.tool = key;
    btn.title = `${mat.label} — press ${mat.key}`;
    const glyph = document.createElement('span');
    glyph.className = 'glyph';
    glyph.textContent = mat.glyph;
    const label = document.createElement('span');
    label.textContent = mat.label;
    const k = document.createElement('span');
    k.className = 'key';
    k.textContent = `key ${mat.key}`;
    btn.append(glyph, label, k);
    btn.addEventListener('click', () => onPick(key));
    toolbarEl.appendChild(btn);
  }
}

export function renderGoals(goalsEl, challenges) {
  goalsEl.innerHTML = '';
  for (const c of challenges) {
    const li = document.createElement('li');
    if (c.done) li.className = 'done';
    li.textContent = c.title;
    const sub = document.createElement('span');
    sub.className = 'sub';
    sub.textContent = c.sub;
    li.appendChild(sub);
    goalsEl.appendChild(li);
  }
}

export function renderStats(statsEl, world, score) {
  const liveLinks = world.links.filter((l) => !l.broken).length;
  const rows = [
    ['Score', String(score)],
    ['Parts built', String(world.built)],
    ['Beams live', String(liveLinks)],
    ['Beams snapped', String(world.broken)],
    ['Balls sunk', `${world.scoredBalls} / 3`],
    ['Tower best', `${Math.round(world.towerBest)} px`],
    ['Gravity', world.gravity > 0 ? 'down ↓' : 'up ↑'],
  ];
  statsEl.innerHTML = '';
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    statsEl.append(dt, dd);
  }
}

// Eraser hover preview: the nearest link lights up when the erase tool is armed.
export function eraseHoverLink(world, x, y) {
  let best = null;
  let bestD = 26;
  for (const l of world.links) {
    if (l.broken) continue;
    const d = distanceToLink(l, x, y);
    if (d < bestD) { bestD = d; best = l; }
  }
  return best;
}
