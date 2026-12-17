/* Kendinden Kaç — web motoru.
   Oyun mantığı GODOT/scripts/run_state.gd dosyasının birebir çevirisidir (aynı sabitler, aynı kurallar). */
(() => {
"use strict";

const C = {
  PLAYER_SPEED: 5.35, PLAYER_RADIUS: 0.32, CLONE_HIT_RADIUS: 0.58, CELL_RADIUS: 0.57,
  PAD_RADIUS: 0.76, EXIT_RADIUS: 0.74, START_GRACE: 0.90, CLONE_START_DELAY: 0.34, CLONE_RESET_GAP: 0.38,
  BOUNDS: { x: -6.03, y: -8.11, w: 12.06, h: 16.22 }, HALF: { x: 6.35, y: 8.45 }, DT: 1 / 60,
};

const rect = r => ({ x: r[0] - r[2] / 2, y: r[1] - r[3] / 2, w: r[2], h: r[3] });
const grow = (r, g) => ({ x: r.x - g, y: r.y - g, w: r.w + 2 * g, h: r.h + 2 * g });
const has = (r, p) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
const pt = a => ({ x: a[0], y: a[1] });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fposmod = (a, b) => ((a % b) + b) % b;

class Run {
  constructor(level) {
    this.def = level;
    this.spawn = pt(level.start);
    this.exit = pt(level.exit);
    this.limit = +level.seconds;
    this.cloneRate = +(level.cs || 1);
    this.walls = level.walls.map(rect);
    this.cells = level.cells.map(pt);
    this.ice = (level.ice || []).map(rect);
    this.belts = (level.belts || []).map(b => ({ rect: rect(b.rect), push: pt(b.push) }));
    this.gates = (level.gates || []).map(g => ({ rect: rect(g.body), pad: pt(g.pad), hold: +g.hold, left: 0 }));
    this.beams = (level.beams || []).map(b => ({ rect: rect(b.rect), cycle: +b.cycle, warn: +b.warn, on: +b.on, offset: +b.offset }));
    this.ghosts = [];
    this.totalTime = 0;
    this.gathered = 0;
    this.phaseIndex = 0;
    this.status = "playing";
    this.failure = "";
    this.events = [];
    this._startPhase();
  }
  _startPhase() {
    this.pos = { ...this.spawn };
    this.heading = { x: 0, y: -1 };
    this.phaseTime = 0;
    this.record = [this._sample()];
    this.gates.forEach(g => (g.left = 0));
  }
  _sample() { return { t: this.phaseTime, p: { ...this.pos }, h: { ...this.heading } }; }
  beamState(b) {
    const ph = fposmod(this.totalTime + b.offset, b.cycle);
    if (ph < b.warn) return 1;
    if (ph < b.warn + b.on) return 2;
    return 0;
  }
  ghostState(i) {
    const track = this.ghosts[i];
    const elapsed = this.phaseTime - C.CLONE_START_DELAY - i * 0.06;
    if (elapsed < 0) return null;
    const duration = track[track.length - 1].t;
    const within = fposmod(elapsed * this.cloneRate, duration + C.CLONE_RESET_GAP);
    if (within > duration) return null;
    let lo = 0, hi = track.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (track[mid].t <= within) lo = mid; else hi = mid; }
    const a = track[lo], b = track[hi];
    const span = b.t - a.t, t = span > 0 ? (within - a.t) / span : 0;
    return { p: { x: a.p.x + (b.p.x - a.p.x) * t, y: a.p.y + (b.p.y - a.p.y) * t }, h: b.h,
      moving: (a.p.x - b.p.x) ** 2 + (a.p.y - b.p.y) ** 2 > 0.0002, within, duration };
  }
  overlapsWall(p) {
    if (!has(C.BOUNDS, p)) return true;
    for (const w of this.walls) if (has(grow(w, C.PLAYER_RADIUS), p)) return true;
    for (const g of this.gates) if (g.left <= 0 && has(grow(g.rect, C.PLAYER_RADIUS), p)) return true;
    return false;
  }
  _updateGates(dt, ghostPos) {
    for (const g of this.gates) {
      const was = g.left > 0;
      g.left = Math.max(0, g.left - dt);
      if (has(grow(g.rect, C.PLAYER_RADIUS + 0.03), this.pos)) g.left = Math.max(g.left, 0.08);
      if (dist(this.pos, g.pad) < C.PAD_RADIUS) g.left = g.hold;
      for (const gp of ghostPos) if (dist(gp, g.pad) < C.PAD_RADIUS) { g.left = g.hold; break; }
      if (!was && g.left > 0) this.events.push("gate");
    }
  }
  step(input, dt) {
    this.events = [];
    if (this.status !== "playing") return;
    this.phaseTime += dt;
    this.totalTime += dt;
    const ghostPos = [];
    for (let i = 0; i < this.ghosts.length; i++) { const s = this.ghostState(i); if (s) ghostPos.push(s.p); }
    this._updateGates(dt, ghostPos);
    let speed = C.PLAYER_SPEED;
    for (const t of this.ice) if (has(t, this.pos)) { speed *= 0.61; break; }
    let ix = input.x, iy = input.y;
    const il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }
    let mx = ix * speed, my = iy * speed;
    for (const b of this.belts) if (has(b.rect, this.pos)) { mx += b.push.x; my += b.push.y; }
    if (mx * mx + my * my > 0.01) { const l = Math.hypot(mx, my); this.heading = { x: mx / l, y: my / l }; }
    const nx = { x: this.pos.x + mx * dt, y: this.pos.y };
    if (!this.overlapsWall(nx)) this.pos.x = nx.x;
    const nz = { x: this.pos.x, y: this.pos.y + my * dt };
    if (!this.overlapsWall(nz)) this.pos.y = nz.y;
    this.record.push(this._sample());
    for (const b of this.beams) {
      if (this.beamState(b) === 2 && has(grow(b.rect, 0.13), this.pos)) { this._fail("beam"); return; }
    }
    if (this.phaseTime >= C.START_GRACE) {
      for (const g of ghostPos) if (dist(this.pos, g) <= C.CLONE_HIT_RADIUS) { this._fail("clone"); return; }
    }
    if (this.gathered < this.cells.length && dist(this.pos, this.cells[this.gathered]) <= C.CELL_RADIUS) {
      this.gathered++;
      this.events.push("cell");
      if (this.gathered < this.cells.length) {
        this.ghosts.push(this.record);
        this.phaseIndex++;
        this.events.push("rewind");
        this._startPhase();
        return;
      }
      this.events.push("exit");
    }
    if (this.gathered === this.cells.length && dist(this.pos, this.exit) <= C.EXIT_RADIUS) {
      this.status = "won"; this.events.push("won"); return;
    }
    if (this.phaseTime >= this.limit) this._fail("time");
  }
  _fail(r) { this.status = "lost"; this.failure = r; this.events.push("lost"); }
  rating() {
    if (this.status !== "won") return 0;
    const ratio = this.totalTime / (this.limit * this.cells.length);
    return ratio <= 0.55 ? 3 : ratio <= 0.75 ? 2 : 1;
  }
}

/* ---------- autopilot (A*) for the attract-mode demos ---------- */
function makeBot(run) {
  const G = 0.25, W = Math.ceil(12.06 / G), H = Math.ceil(16.22 / G);
  const ox = C.BOUNDS.x, oy = C.BOUNDS.y;
  const blocked = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = { x: ox + (i + 0.5) * G, y: oy + (j + 0.5) * G };
    let b = !has({ x: C.BOUNDS.x + 0.05, y: C.BOUNDS.y + 0.05, w: C.BOUNDS.w - 0.1, h: C.BOUNDS.h - 0.1 }, p);
    if (!b) for (const w of run.walls) if (has(grow(w, C.PLAYER_RADIUS + 0.12), p)) { b = true; break; }
    if (!b) for (const g of run.gates) if (has(grow(g.rect, C.PLAYER_RADIUS + 0.12), p)) { b = true; break; }
    blocked[j * W + i] = b ? 1 : 0;
  }
  const cell = p => [Math.max(0, Math.min(W - 1, Math.floor((p.x - ox) / G))), Math.max(0, Math.min(H - 1, Math.floor((p.y - oy) / G)))];
  function path(a, b) {
    const [si, sj] = cell(a), [ti, tj] = cell(b);
    const N = W * H, gs = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [[0, sj * W + si]];
    gs[sj * W + si] = 0;
    const hfn = k => Math.hypot((k % W) - ti, ((k / W) | 0) - tj);
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, cur] = open.splice(bi, 1)[0];
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === tj * W + ti) break;
      const ci = cur % W, cj = (cur / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const nk = nj * W + ni;
        if (blocked[nk] && nk !== tj * W + ti) continue;
        if (di && dj && (blocked[cj * W + ni] || blocked[nj * W + ci])) continue;
        const ng = gs[cur] + (di && dj ? 1.414 : 1);
        if (ng < gs[nk]) { gs[nk] = ng; came[nk] = cur; open.push([ng + hfn(nk), nk]); }
      }
    }
    const out = [];
    let k = tj * W + ti;
    if (came[k] < 0 && k !== sj * W + si) return [b];
    while (k >= 0 && k !== sj * W + si) { out.unshift({ x: ox + ((k % W) + 0.5) * G, y: oy + (((k / W) | 0) + 0.5) * G }); k = came[k]; }
    out.push(b);
    return out;
  }
  let route = null, phase = -1, gathered = -1, wiggle = Math.random() * 6;
  return function input() {
    if (run.phaseIndex !== phase || run.gathered !== gathered || !route) {
      phase = run.phaseIndex; gathered = run.gathered;
      const target = run.gathered < run.cells.length ? run.cells[run.gathered] : run.exit;
      route = path(run.pos, target);
    }
    while (route.length > 1 && dist(run.pos, route[0]) < 0.3) route.shift();
    const t = route[0];
    const dx = t.x - run.pos.x, dy = t.y - run.pos.y, l = Math.hypot(dx, dy);
    if (l < 0.02) return { x: 0, y: 0 };
    wiggle += 0.03;
    const k = Math.min(1, l / 0.4) * 0.92;
    return { x: dx / l * k, y: dy / l * k };
  };
}

/* ---------- renderer ---------- */
const hex = h => "#" + h;
function shade(h, f) {
  const n = parseInt(h, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function rgba(h, a) { const n = parseInt(h, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

function fit(canvas) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { w, h, dpr };
}

function draw(canvas, run, world, opt = {}) {
  const { w, h, dpr } = fit(canvas);
  const g = canvas.getContext("2d");
  const s = Math.min(w / (C.HALF.x * 2), h / (C.HALF.y * 2));
  const offX = w / 2, offY = h / 2;
  const X = x => offX + x * s, Y = y => offY + y * s;
  const t = run.totalTime, now = opt.clock ?? performance.now() / 1000;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = shade(world.wall, -0.55);
  g.fillRect(0, 0, w, h);
  // floor
  g.fillStyle = shade(world.floor, 0.04);
  g.fillRect(X(-C.HALF.x), Y(-C.HALF.y), C.HALF.x * 2 * s, C.HALF.y * 2 * s);
  g.strokeStyle = rgba(world.accent, 0.07);
  g.lineWidth = Math.max(1, s * 0.03);
  g.beginPath();
  for (let x = -6; x <= 6; x += 1.5) { g.moveTo(X(x), Y(-C.HALF.y)); g.lineTo(X(x), Y(C.HALF.y)); }
  for (let y = -8; y <= 8; y += 1.5) { g.moveTo(X(-C.HALF.x), Y(y)); g.lineTo(X(C.HALF.x), Y(y)); }
  g.stroke();
  // rim
  const B = C.BOUNDS;
  g.strokeStyle = shade(world.wall, 0.1);
  g.lineWidth = 0.32 * s;
  g.strokeRect(X(B.x) - 0.16 * s, Y(B.y) - 0.16 * s, B.w * s + 0.32 * s, B.h * s + 0.32 * s);
  g.strokeStyle = rgba(world.accent, 0.55);
  g.lineWidth = Math.max(1, 0.05 * s);
  g.strokeRect(X(B.x), Y(B.y), B.w * s, B.h * s);
  // hazard stripe at the top
  g.save();
  g.beginPath(); g.rect(X(B.x), Y(B.y) - 0.3 * s, B.w * s, 0.3 * s); g.clip();
  for (let x = B.x - 1; x < B.x + B.w + 1; x += 0.5) {
    g.fillStyle = "#f2c230";
    g.beginPath(); g.moveTo(X(x), Y(B.y)); g.lineTo(X(x + 0.25), Y(B.y)); g.lineTo(X(x + 0.55), Y(B.y) - 0.3 * s); g.lineTo(X(x + 0.3), Y(B.y) - 0.3 * s); g.fill();
  }
  g.restore();
  // ice
  for (const r of run.ice) {
    g.fillStyle = "rgba(150,215,255,.32)";
    g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s);
    g.strokeStyle = "rgba(220,245,255,.75)";
    g.lineWidth = Math.max(1, 0.04 * s);
    g.strokeRect(X(r.x), Y(r.y), r.w * s, r.h * s);
    g.strokeStyle = "rgba(230,250,255,.35)";
    g.beginPath();
    g.moveTo(X(r.x + r.w * 0.2), Y(r.y + r.h * 0.1)); g.lineTo(X(r.x + r.w * 0.45), Y(r.y + r.h * 0.55)); g.lineTo(X(r.x + r.w * 0.8), Y(r.y + r.h * 0.7));
    g.moveTo(X(r.x + r.w * 0.45), Y(r.y + r.h * 0.55)); g.lineTo(X(r.x + r.w * 0.3), Y(r.y + r.h * 0.9));
    g.stroke();
  }
  // belts
  for (const b of run.belts) {
    const r = b.rect;
    g.fillStyle = "rgba(60,200,140,.28)";
    g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s);
    g.save();
    g.beginPath(); g.rect(X(r.x), Y(r.y), r.w * s, r.h * s); g.clip();
    const pl = Math.hypot(b.push.x, b.push.y), ux = b.push.x / pl, uy = b.push.y / pl;
    const off = (now * 1.45) % 0.8;
    g.strokeStyle = "rgba(120,255,190,.8)";
    g.lineWidth = Math.max(1.5, 0.08 * s);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, span = Math.max(r.w, r.h);
    for (let k = -span; k <= span; k += 0.8) {
      for (let q = -span; q <= span; q += 1.0) {
        const px = cx + ux * (k + off) - uy * q, py = cy + uy * (k + off) + ux * q;
        g.beginPath();
        g.moveTo(X(px - ux * 0.22 - uy * 0.22), Y(py - uy * 0.22 + ux * 0.22));
        g.lineTo(X(px), Y(py));
        g.lineTo(X(px - ux * 0.22 + uy * 0.22), Y(py - uy * 0.22 - ux * 0.22));
        g.stroke();
      }
    }
    g.restore();
  }
  // beams
  for (const b of run.beams) {
    const st = run.beamState(b), r = b.rect;
    if (st === 2) {
      g.fillStyle = "rgba(255,60,80,.35)";
      g.fillRect(X(r.x) - 0.15 * s, Y(r.y) - 0.15 * s, r.w * s + 0.3 * s, r.h * s + 0.3 * s);
      g.fillStyle = "#ff3d55";
      g.shadowColor = "#ff3d55"; g.shadowBlur = 0.6 * s;
      g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s);
      g.shadowBlur = 0;
    } else if (st === 1) {
      if (t % 0.22 < 0.15) { g.fillStyle = "rgba(255,180,56,.85)"; g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s); }
    } else {
      g.fillStyle = "rgba(255,90,108,.14)";
      g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s);
    }
    // emitters
    const wide = r.w >= r.h;
    for (const side of [-1, 1]) {
      const ex = wide ? r.x + r.w / 2 + side * (r.w / 2 + 0.16) : r.x + r.w / 2, ey = wide ? r.y + r.h / 2 : r.y + r.h / 2 + side * (r.h / 2 + 0.16);
      g.fillStyle = "#1b1f27"; g.fillRect(X(ex) - 0.17 * s, Y(ey) - 0.17 * s, 0.34 * s, 0.34 * s);
      g.fillStyle = st === 2 ? "#ff3d55" : st === 1 ? "#ffb438" : "#552028";
      g.beginPath(); g.arc(X(ex), Y(ey), 0.09 * s, 0, 7); g.fill();
    }
  }
  // gates + pads
  for (const gt of run.gates) {
    const p = gt.pad, open = gt.left > 0;
    g.fillStyle = open ? "rgba(190,110,255,.55)" : "rgba(170,90,255,.3)";
    g.strokeStyle = "#c58bff";
    g.lineWidth = Math.max(1.5, 0.06 * s);
    g.beginPath(); g.roundRect ? g.roundRect(X(p.x - 0.55), Y(p.y - 0.55), 1.1 * s, 1.1 * s, 0.15 * s) : g.rect(X(p.x - 0.55), Y(p.y - 0.55), 1.1 * s, 1.1 * s);
    g.fill(); g.stroke();
    const r = gt.rect;
    if (open) {
      g.strokeStyle = "rgba(220,120,255,.6)";
      g.setLineDash([0.18 * s, 0.14 * s]);
      g.strokeRect(X(r.x), Y(r.y), r.w * s, r.h * s);
      g.setLineDash([]);
      const k = Math.min(1, gt.left / gt.hold);
      g.fillStyle = "rgba(220,120,255,.8)";
      if (r.w >= r.h) g.fillRect(X(r.x), Y(r.y + r.h / 2) - 0.04 * s, r.w * s * k, 0.08 * s);
      else g.fillRect(X(r.x + r.w / 2) - 0.04 * s, Y(r.y), 0.08 * s, r.h * s * k);
    } else {
      g.fillStyle = "#ff3fb0";
      g.shadowColor = "#ff3fb0"; g.shadowBlur = 0.35 * s;
      g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s);
      g.shadowBlur = 0;
      g.fillStyle = "rgba(255,255,255,.25)";
      const n = Math.max(2, Math.round(Math.max(r.w, r.h) / 0.35));
      for (let k = 0; k < n; k += 2) {
        if (r.w >= r.h) g.fillRect(X(r.x + k * r.w / n), Y(r.y), r.w / n * s, r.h * s);
        else g.fillRect(X(r.x), Y(r.y + k * r.h / n), r.w * s, r.h / n * s);
      }
    }
  }
  // start ring
  ring(g, X(run.spawn.x), Y(run.spawn.y), 0.62 * s, "#3fe0d2", 0.5, s);
  // exit
  const exitOpen = run.gathered >= run.cells.length;
  const pulse = 1 + 0.08 * Math.sin(now * 6);
  ring(g, X(run.exit.x), Y(run.exit.y), 0.74 * s * (exitOpen ? pulse : 1), exitOpen ? "#3fe39f" : "#56647a", exitOpen ? 1 : 0.6, s, exitOpen);
  // walls (with a front face for depth)
  for (const r of run.walls) {
    const lift = 0.32 * s;
    g.fillStyle = "rgba(0,0,0,.35)";
    g.fillRect(X(r.x) + 0.12 * s, Y(r.y) + 0.18 * s, r.w * s, r.h * s);
    g.fillStyle = shade(world.wall, -0.25);
    g.fillRect(X(r.x), Y(r.y + r.h) - lift, r.w * s, lift);
    g.fillStyle = shade(world.wall, 0.18);
    g.fillRect(X(r.x), Y(r.y) - lift, r.w * s, r.h * s);
    g.strokeStyle = rgba(world.accent, 0.8);
    g.lineWidth = Math.max(1, 0.05 * s);
    g.strokeRect(X(r.x) + 0.1 * s, Y(r.y) - lift + 0.1 * s, r.w * s - 0.2 * s, r.h * s - 0.2 * s);
    g.fillStyle = rgba(world.accent, 0.9);
    g.fillRect(X(r.x + r.w / 2) - 0.25 * s, Y(r.y + r.h) - lift * 0.6, 0.5 * s, 0.06 * s);
  }
  // clone routes (faint) + clones
  run.ghosts.forEach((track, i) => {
    g.strokeStyle = "rgba(255,90,108,.28)";
    g.lineWidth = Math.max(1.5, 0.07 * s);
    g.setLineDash([0.22 * s, 0.16 * s]);
    g.beginPath();
    for (let k = 0; k < track.length; k += 3) { const p = track[k].p; k ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y)); }
    g.stroke();
    g.setLineDash([]);
  });
  // current cell
  if (run.gathered < run.cells.length) {
    const c = run.cells[run.gathered];
    const bob = Math.sin(now * 4) * 0.06 * s;
    const gl = g.createRadialGradient(X(c.x), Y(c.y), 0, X(c.x), Y(c.y), 1.1 * s);
    gl.addColorStop(0, "rgba(255,208,74,.55)"); gl.addColorStop(1, "rgba(255,208,74,0)");
    g.fillStyle = gl; g.beginPath(); g.arc(X(c.x), Y(c.y), 1.1 * s, 0, 7); g.fill();
    g.fillStyle = "#3a2c08"; g.fillRect(X(c.x) - 0.24 * s, Y(c.y) - 0.38 * s + bob, 0.48 * s, 0.7 * s);
    g.fillStyle = "#ffd04a"; g.fillRect(X(c.x) - 0.2 * s, Y(c.y) - 0.34 * s + bob, 0.4 * s, 0.62 * s);
    g.fillStyle = "#ffd04a"; g.fillRect(X(c.x) - 0.1 * s, Y(c.y) - 0.46 * s + bob, 0.2 * s, 0.1 * s);
    g.fillStyle = "#3a2c08";
    g.beginPath(); g.moveTo(X(c.x + 0.05), Y(c.y - 0.22) + bob); g.lineTo(X(c.x - 0.1), Y(c.y + 0.03) + bob); g.lineTo(X(c.x + 0.02), Y(c.y + 0.03) + bob); g.lineTo(X(c.x - 0.06), Y(c.y + 0.22) + bob); g.lineTo(X(c.x + 0.11), Y(c.y - 0.04) + bob); g.lineTo(X(c.x - 0.01), Y(c.y - 0.04) + bob); g.closePath(); g.fill();
  }
  // clones
  for (let i = 0; i < run.ghosts.length; i++) {
    const st = run.ghostState(i);
    if (!st) continue;
    runner(g, X(st.p.x), Y(st.p.y), st.h, s, "ff5a6c", true, now + i);
  }
  // player trail of this phase
  if (opt.trail !== false && run.record.length > 2) {
    g.strokeStyle = rgba(opt.skin || "3fe0d2", 0.35);
    g.lineWidth = Math.max(1.5, 0.08 * s);
    g.beginPath();
    const start = Math.max(0, run.record.length - 90);
    for (let k = start; k < run.record.length; k += 2) { const p = run.record[k].p; k === start ? g.moveTo(X(p.x), Y(p.y)) : g.lineTo(X(p.x), Y(p.y)); }
    g.stroke();
  }
  if (run.status !== "lost" || (now * 6 | 0) % 2) runner(g, X(run.pos.x), Y(run.pos.y), run.heading, s, opt.skin || "3fe0d2", false, now);
  // grace shield
  if (run.ghosts.length && run.phaseTime < C.START_GRACE && run.status === "playing") {
    g.strokeStyle = `rgba(63,224,210,${0.8 - run.phaseTime})`;
    g.lineWidth = Math.max(1.5, 0.06 * s);
    g.beginPath(); g.arc(X(run.pos.x), Y(run.pos.y), (0.6 + run.phaseTime * 0.6) * s, 0, 7); g.stroke();
  }
  // joystick overlay
  if (opt.stick && opt.stick.active) {
    const o = opt.stick, R = 61 * dpr;
    g.fillStyle = "rgba(6,12,20,.5)"; g.beginPath(); g.arc(o.ox * dpr, o.oy * dpr, R, 0, 7); g.fill();
    g.strokeStyle = "rgba(115,210,227,.7)"; g.lineWidth = 2 * dpr; g.stroke();
    g.fillStyle = "rgba(79,227,224,.88)"; g.beginPath(); g.arc((o.ox + o.dx) * dpr, (o.oy + o.dy) * dpr, 24 * dpr, 0, 7); g.fill();
  }
  return { s, X, Y };
}
function ring(g, x, y, r, color, alpha, s, glow) {
  g.save();
  g.globalAlpha = alpha;
  if (glow) { g.shadowColor = color; g.shadowBlur = 0.6 * s; }
  g.strokeStyle = color; g.lineWidth = Math.max(2, 0.12 * s);
  g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  g.globalAlpha = alpha * 0.18; g.fillStyle = color; g.fill();
  g.restore();
}
function runner(g, x, y, h, s, color, ghost, clock) {
  const r = 0.3 * s;
  g.save();
  if (ghost) { g.shadowColor = "#ff3d55"; g.shadowBlur = 0.5 * s; }
  g.fillStyle = "rgba(0,0,0,.35)";
  g.beginPath(); g.ellipse(x + 0.06 * s, y + 0.12 * s, r * 1.05, r * 0.8, 0, 0, 7); g.fill();
  g.globalAlpha = ghost ? 0.82 : 1;
  g.fillStyle = "#" + color;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = ghost ? "rgba(255,210,215,.9)" : "rgba(255,255,255,.95)";
  g.lineWidth = Math.max(1.5, 0.05 * s);
  g.stroke();
  // visor facing the heading
  g.fillStyle = ghost ? "#3a0a12" : "#0c2430";
  g.beginPath(); g.arc(x + h.x * r * 0.45, y + h.y * r * 0.45, r * 0.38, 0, 7); g.fill();
  g.fillStyle = ghost ? "#ff9aa5" : "#bff8ff";
  g.beginPath(); g.arc(x + h.x * r * 0.6, y + h.y * r * 0.6, r * 0.14, 0, 7); g.fill();
  g.restore();
}

window.KKGame = { Run, makeBot, draw, C };
})();
