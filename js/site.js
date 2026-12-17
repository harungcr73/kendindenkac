/* Kendinden Kaç — site etkileşimleri */
(() => {
"use strict";
const KK = window.KK, G = window.KKGame;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(pointer: fine)").matches;

/* ---------------- language ---------------- */
let lang = store.get("kk-lang", (navigator.language || "tr").toLowerCase().startsWith("tr") ? "tr" : "en");
const T = (tr, en) => (lang === "tr" ? tr : en);
const L = o => (lang === "tr" ? o.tr : o.en);
const langHooks = [];
function applyLang() {
  document.documentElement.lang = lang;
  for (const el of $$("[data-en]")) {
    if (el.dataset.tr === undefined) el.dataset.tr = el.textContent;
    el.textContent = lang === "tr" ? el.dataset.tr : el.dataset.en;
  }
  for (const el of $$("[data-en-html]")) {
    if (el.dataset.trHtml === undefined) el.dataset.trHtml = el.innerHTML;
    el.innerHTML = lang === "tr" ? el.dataset.trHtml : el.dataset.enHtml;
  }
  for (const el of $$("[data-en-aria]")) {
    if (el.dataset.trAria === undefined) el.dataset.trAria = el.getAttribute("aria-label") || "";
    el.setAttribute("aria-label", lang === "tr" ? el.dataset.trAria : el.dataset.enAria);
  }
  for (const el of $$("[data-en-alt]")) {
    if (el.dataset.trAlt === undefined) el.dataset.trAlt = el.getAttribute("title") || "";
    el.setAttribute("title", lang === "tr" ? el.dataset.trAlt : el.dataset.enAlt);
  }
  for (const b of $$("[data-lang-toggle]")) b.innerHTML = lang === "tr" ? "<b>TR</b>/EN" : "TR/<b>EN</b>";
  langHooks.forEach(f => f());
}
$$("[data-lang-toggle]").forEach(b => b.addEventListener("click", () => {
  lang = lang === "tr" ? "en" : "tr";
  store.set("kk-lang", lang);
  applyLang();
  sfx.play("sfx_tap", 0.5);
}));

/* ---------------- audio ---------------- */
const sfx = {
  ctx: null, on: false, buf: {}, out: null, music: null, musicName: null, want: "music_menu",
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.out = this.ctx.createGain();
    this.out.connect(this.ctx.destination);
    ["sfx_collect", "sfx_clone", "sfx_tap", "sfx_gate", "sfx_exit", "sfx_complete", "sfx_fail_clone", "sfx_fail_beam", "sfx_fail_time", "sfx_tick", "sfx_footstep"].forEach(n => this.load(n));
  },
  load(n) {
    if (!this.ctx) return Promise.resolve(null);
    if (!this.buf[n]) this.buf[n] = fetch(`assets/sfx/${n}.mp3`).then(r => r.arrayBuffer()).then(a => this.ctx.decodeAudioData(a)).catch(() => null);
    return this.buf[n];
  },
  async play(n, vol = 1) {
    if (!this.on || !this.ctx) return;
    const b = await this.load(n);
    if (!b || !this.on) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; g.gain.value = vol;
    s.connect(g).connect(this.out);
    s.start();
  },
  async setMusic(n) {
    this.want = n;
    if (!this.on || !this.ctx) return;
    if (this.musicName === n) return;
    this.musicName = n;
    const old = this.music;
    this.music = null;
    if (old) { const t = this.ctx.currentTime; old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 0.8); old.s.stop(t + 0.9); }
    if (!n) return;
    const b = await this.load(n);
    if (!b || this.musicName !== n || !this.on) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.loop = true;
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.32, this.ctx.currentTime + 1.2);
    s.connect(g).connect(this.out);
    s.start();
    this.music = { s, g };
  },
  setOn(v) {
    this.on = v;
    store.set("kk-sound", v);
    if (v) { this.init(); this.ctx && this.ctx.resume(); const w = this.want; this.musicName = null; this.setMusic(w); }
    else if (this.music) { this.music.s.stop(); this.music = null; this.musicName = null; }
    const b = $("#snd");
    b.setAttribute("aria-pressed", String(v));
    b.querySelector("use").setAttribute("href", v ? "#snd-on" : "#snd-off");
  },
};
$("#snd").addEventListener("click", () => sfx.setOn(!sfx.on));
document.addEventListener("visibilitychange", () => {
  if (!sfx.ctx) return;
  if (document.hidden) sfx.ctx.suspend(); else if (sfx.on) sfx.ctx.resume();
});

/* ---------------- shared frame loop ---------------- */
const loops = new Set();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!document.hidden) for (const f of loops) f(dt, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
function whenVisible(el, cb, margin = "100px") {
  const io = new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting)), { rootMargin: margin });
  io.observe(el);
}

/* ---------------- skin (shared) ---------------- */
let skinId = store.get("kk-skin", 0);
if (!KK.skins[skinId]) skinId = 0;
const skinColor = () => KK.skins[skinId].c;
const skinHooks = [];
function setSkin(id) {
  skinId = id;
  store.set("kk-skin", id);
  skinHooks.forEach(f => f());
}

/* ---------------- autopilot views ---------------- */
class AutoView {
  constructor(canvas, ids, opt = {}) {
    this.canvas = canvas; this.ids = ids; this.opt = opt; this.i = 0; this.acc = 0; this.visible = false;
    this.load();
    whenVisible(canvas, v => (this.visible = v));
    loops.add((dt, clock) => this.visible && this.tick(dt, clock));
  }
  setRooms(ids) { this.ids = ids; this.i = 0; this.load(); }
  load() {
    const id = this.ids[this.i % this.ids.length];
    this.id = id;
    this.level = KK.levels[id - 1];
    this.world = KK.worlds[this.level.world - 1];
    this.run = new G.Run(this.level);
    this.bot = G.makeBot(this.run);
    this.wait = 0;
    this.opt.onLoad && this.opt.onLoad(this);
  }
  tick(dt, clock) {
    const r = this.run;
    if (r.status === "playing") {
      this.acc += dt * (this.opt.speed || 1);
      while (this.acc >= G.C.DT && r.status === "playing") {
        r.step(this.bot(), G.C.DT);
        this.acc -= G.C.DT;
        if (r.events.length && this.opt.onEvent) this.opt.onEvent(this, r.events);
      }
    } else {
      this.wait += dt;
      if (this.wait > (this.opt.pause || 1.3)) { this.i++; this.load(); }
    }
    G.draw(this.canvas, this.run, this.world, { skin: this.opt.skin ? this.opt.skin() : "3fe0d2", clock });
  }
}
const roomLabel = id => T(`Oda ${id}`, `Room ${id}`);

/* ---------------- gate ---------------- */
const gate = $("#gate");
let gateView = null;
function closeGate(withSound) {
  if (gate.classList.contains("gone")) return;
  gate.classList.add("gone");
  document.body.classList.remove("locked");
  try { sessionStorage.setItem("kk-gate", "1"); } catch {}
  if (withSound) sfx.setOn(true);
  setTimeout(() => { if (gateView) gateView.visible = false; gate.hidden = true; }, 800);
  ghost.start();
}
$$("[data-gate]").forEach(b => b.addEventListener("click", () => closeGate(b.dataset.gate === "on")));
let gateSeen = false;
try { gateSeen = sessionStorage.getItem("kk-gate") === "1"; } catch {}

/* ---------------- nav ---------------- */
const nav = $("#nav"), menuBtn = $("#menu-btn"), links = $("#nav-links");
addEventListener("scroll", () => nav.classList.toggle("solid", scrollY > 30), { passive: true });
menuBtn.addEventListener("click", () => {
  const o = links.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", String(o));
});
links.addEventListener("click", e => { if (e.target.closest("a")) { links.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); } });
const navMap = new Map($$("a", links).map(a => [a.getAttribute("href").slice(1), a]));
const secIO = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { navMap.forEach(a => a.classList.remove("on")); const a = navMap.get(e.target.id); a && a.classList.add("on"); }
}), { rootMargin: "-45% 0px -50% 0px" });
navMap.forEach((a, id) => { const s = document.getElementById(id); s && secIO.observe(s); });

/* reveal */
const revIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); revIO.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
$$(".reveal").forEach(el => revIO.observe(el));

/* android: play first */
if (/android/i.test(navigator.userAgent)) $$(".stores").forEach(s => { const p = $('[data-store="android"]', s); p && s.prepend(p); });

/* ---------------- ticker ---------------- */
function buildTicker() {
  const words = KK.worlds.filter((_, i) => i % 3 === 0).map(w => L(w));
  const extra = [T("Her rota bir kopya bırakır", "Every route leaves a clone"), T("Tek parmak", "One thumb"), T("480 oda", "480 rooms")];
  const items = [];
  words.forEach((w, i) => { items.push(w); if (i % 5 === 4) items.push(extra[(i / 5 | 0) % 3]); });
  const html = items.map(w => `<span>${w}</span>`).join("");
  $("#ticker").innerHTML = html + html;
}
langHooks.push(buildTicker);

/* ---------------- hero ---------------- */
const HERO_ROOMS = [1, 7, 2, 25, 13, 31, 8, 43, 20, 37];
const heroCap = $("#hero-cap");
const heroView = new AutoView($("#hero-canvas"), HERO_ROOMS, {
  skin: skinColor,
  onLoad: v => (heroCap.textContent = `${roomLabel(v.id)} · ${L(v.level)}`),
  onEvent: (v, ev) => {
    if (ev.includes("rewind")) heroCap.textContent = T(`Zaman sarıldı · ${v.run.ghosts.length} kopya peşinde`, `Rewind · ${v.run.ghosts.length} clone${v.run.ghosts.length > 1 ? "s" : ""} on your tail`);
    if (ev.includes("exit")) heroCap.textContent = T("Son pil alındı · çıkışa koş", "Last cell · run for the exit");
    if (ev.includes("won")) heroCap.textContent = T(`Kaçtı! ${"★".repeat(v.run.rating())}`, `Escaped! ${"★".repeat(v.run.rating())}`);
  },
});
langHooks.push(() => (heroCap.textContent = `${roomLabel(heroView.id)} · ${L(heroView.level)}`));

/* ---------------- PLAY ---------------- */
const best = store.get("kk-best", {});
const cvs = $("#play-canvas"), ov = $("#ov"), ovBody = $("#ov-body"), toast = $("#toast");
const arenaDevice = $("#arena .device");
const TOUR = [1, 7, 13, 19, 25, 31, 37, 43];
const P = { id: store.get("kk-room", 1), run: null, world: null, state: "ready", acc: 0, keys: new Set(), stick: { active: false, ox: 0, oy: 0, dx: 0, dy: 0, pid: null }, visible: false, tickSec: 99, step: 0, firstClone: false, firstGate: false, firstBeam: false };
if (!(P.id >= 1 && P.id <= 480)) P.id = 1;
const fmt = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${String(m).padStart(2, "0")}:${r.toFixed(2).padStart(5, "0")}`; };
const starStr = n => "★".repeat(n) + "☆".repeat(3 - n);

function mechList(l) {
  const m = [];
  if (l.gates) m.push(T("mor kapı", "purple gate"));
  if (l.ice) m.push(T("buz", "ice"));
  if (l.belts) m.push(T("yürüyen bant", "conveyor"));
  if (l.beams) m.push(T("lazer", "laser"));
  return m;
}
function factsHTML(l) {
  const f = [`⚡ ${l.cells.length} ${T("pil", "cells")}`, `⏱ ${l.seconds} ${T("sn / tur", "s / phase")}`, `◉ ${l.cells.length - 1} ${T("kopya", "clones")}`];
  mechList(l).forEach(x => f.push(x));
  if (l.cs && l.cs > 1.005) f.push(T(`kopya hızı ×${l.cs.toFixed(2)}`, `clone speed ×${l.cs.toFixed(2)}`));
  return f.map(x => `<span>${x}</span>`).join("");
}
function loadRoom(id, autostart = false) {
  P.id = id;
  store.set("kk-room", id);
  const l = KK.levels[id - 1];
  P.level = l;
  P.world = KK.worlds[l.world - 1];
  P.run = new G.Run(l);
  P.state = "ready";
  P.acc = 0;
  P.tickSec = 99;
  arenaDevice.style.setProperty("--acc", "#" + P.world.accent);
  renderRoomInfo();
  if (autostart) begin(); else showReady();
  renderTour();
  updateMusic();
}
function renderRoomInfo() {
  const l = P.level;
  const floor = Math.floor((P.id - 1) / 48) + 1;
  $("#room-world").textContent = `${roomLabel(P.id)} · ${T("Kat", "Floor")} ${floor} · ${L(P.world)}`;
  $("#room-name").textContent = L(l);
  $("#room-hint").textContent = lang === "tr" ? P.world.hint_tr : P.world.hint_en;
  $("#room-facts").innerHTML = factsHTML(l);
  $("#room-best").textContent = starStr(best[P.id] || 0);
}
function showReady() {
  ovBody.innerHTML = `<h3>${L(P.level)}</h3>
    <p>${roomLabel(P.id)} · ${P.level.cells.length} ${T("pil", "cells")} · ${P.level.seconds} ${T("saniye her tur", "seconds a phase")}</p>
    <p class="big-hint">${finePointer ? T("WASD / ok tuşları ya da tıklayıp sürükle", "WASD / arrows, or click and drag") : T("Odaya bas ve sürükle", "Press on the room and drag")}</p>
    <div class="row"><button class="btn" type="button" data-act="go">${T("Başla", "Start")}</button></div>`;
  ov.classList.add("on");
}
function begin() {
  if (P.state === "playing") return;
  if (P.state !== "ready") { P.run = new G.Run(P.level); P.acc = 0; P.tickSec = 99; }
  P.state = "playing";
  ov.classList.remove("on");
  sfx.init();
  updateMusic();
  if (document.activeElement !== cvs) cvs.focus({ preventScroll: true });
}
function restart() { P.run = new G.Run(P.level); P.state = "ready"; P.acc = 0; P.tickSec = 99; begin(); }
function next() { loadRoom(P.id % 480 + 1); }
ov.addEventListener("click", e => {
  const a = e.target.closest("[data-act]");
  if (!a) return;
  sfx.play("sfx_tap", 0.6);
  if (a.dataset.act === "go") begin();
  if (a.dataset.act === "retry") restart();
  if (a.dataset.act === "next") next();
});
let toastT = 0;
function say(msg, kind = "", ms = 1600) {
  toast.textContent = msg;
  toast.className = "toastg on " + kind;
  clearTimeout(toastT);
  toastT = setTimeout(() => toast.classList.remove("on"), ms);
}
function shake() {
  if (reduce) return;
  arenaDevice.animate([{ transform: "translate(0,0)" }, { transform: "translate(-8px,3px)" }, { transform: "translate(7px,-4px)" }, { transform: "translate(-5px,2px)" }, { transform: "translate(0,0)" }], { duration: 320 });
}
function finish(r) {
  if (r.status === "won") {
    const stars = r.rating();
    const prev = best[P.id] || 0;
    if (stars > prev) { best[P.id] = stars; store.set("kk-best", best); }
    sfx.play("sfx_complete", 0.8);
    ovBody.innerHTML = `<h3 class="win">${T("Oda tamamlandı", "Room cleared")}</h3>
      <div class="stars">${[0, 1, 2].map(i => `<span class="${i < stars ? "on" : ""}" style="animation-delay:${0.15 + i * 0.18}s">★</span>`).join("")}</div>
      <p>⏱ ${fmt(r.totalTime)} · ${r.ghosts.length} ${T("kopyadan kaçtın", "clones dodged")}${stars > prev && prev ? " · " + T("yeni rekor!", "new best!") : ""}</p>
      <div class="row"><button class="btn" type="button" data-act="next">${T("Sonraki oda", "Next room")} →</button><button class="btn ghost" type="button" data-act="retry">${T("Tekrar", "Retry")}</button></div>
      <p style="margin:16px 0 0;font-size:13px">${T("Uygulamada 480 oda seni bekliyor.", "480 rooms are waiting in the app.")} <a href="#indir">${T("İndir", "Download")}</a></p>`;
    renderRoomInfo();
    renderRooms();
  } else {
    const why = { clone: [T("Kendi kopyana çarptın", "You ran into your own clone"), "sfx_fail_clone"], beam: [T("Lazere yakalandın", "The laser got you"), "sfx_fail_beam"], time: [T("Süre doldu", "Out of time"), "sfx_fail_time"] }[r.failure];
    sfx.play(why[1], 0.8);
    shake();
    const tip = { clone: T("Kırmızı kopyanın az önceki yolunu hatırla, ona kesişmeyen bir rota seç.", "Remember where your red clone will run and pick a route that never crosses it."), beam: T("Sarı uyarıyı gör. Kırmızı ışın sönünce geç.", "Watch for amber. Cross when the red beam switches off."), time: T("Her tur için süre sınırlı. Pile en kısa yoldan git.", "Each phase is timed. Take the shortest path to the cell.") }[r.failure];
    ovBody.innerHTML = `<h3 class="lose">${why[0]}</h3><p>${tip}</p>
      <div class="row"><button class="btn red" type="button" data-act="retry">${T("Tekrar dene", "Try again")}</button><button class="btn ghost" type="button" data-act="next">${T("Atla", "Skip")}</button></div>`;
  }
  setTimeout(() => ov.classList.add("on"), r.status === "won" ? 250 : 450);
  updateMusic();
}
function inputVec() {
  let x = 0, y = 0;
  const k = P.keys;
  if (k.has("ArrowLeft") || k.has("KeyA")) x -= 1;
  if (k.has("ArrowRight") || k.has("KeyD")) x += 1;
  if (k.has("ArrowUp") || k.has("KeyW")) y -= 1;
  if (k.has("ArrowDown") || k.has("KeyS")) y += 1;
  if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
  const s = P.stick;
  if (s.active) {
    const l = Math.hypot(s.dx, s.dy);
    if (l < 61 * 0.12) return { x: 0, y: 0 };
    return { x: s.dx / 61, y: s.dy / 61 };
  }
  return { x: 0, y: 0 };
}
function playTick(dt, clock) {
  const r = P.run;
  if (P.state === "playing" && r.status === "playing") {
    P.acc += dt;
    while (P.acc >= G.C.DT && r.status === "playing") {
      const inp = inputVec();
      r.step(inp, G.C.DT);
      P.acc -= G.C.DT;
      if (Math.hypot(inp.x, inp.y) > 0.2 && (P.step = (P.step + 1) % 19) === 0) sfx.play("sfx_footstep", 0.18);
      for (const e of r.events) {
        if (e === "cell") sfx.play("sfx_collect", 0.8);
        if (e === "rewind") {
          sfx.play("sfx_clone", 0.7);
          if (!P.firstClone) { P.firstClone = true; say(T("Bu, az önceki yolun. Ona dikkat et!", "That's your last route. Watch out for it!"), "r", 2600); }
          else say(T(`Zaman sarıldı · ${r.ghosts.length} kopya`, `Rewind · ${r.ghosts.length} clones`), "r");
          P.tickSec = 99;
        }
        if (e === "exit") { sfx.play("sfx_exit", 0.8); say(T("Çıkış açıldı! Yeşil halkaya koş", "Exit open! Reach the green ring"), "g", 2200); }
        if (e === "gate") { sfx.play("sfx_gate", 0.6); if (!P.firstGate) { P.firstGate = true; say(T("Mor plaka kapıyı açtı. Kopyan da basabilir.", "The plate opened the gate. Clones can press it too."), "", 2600); } }
      }
      if (r.status !== "playing") { P.state = r.status; finish(r); break; }
    }
    const left = r.limit - r.phaseTime;
    const sec = Math.ceil(left);
    if (left <= 3 && sec < P.tickSec && sec > 0) { P.tickSec = sec; sfx.play("sfx_tick", 0.6); }
  }
  // HUD
  const left = Math.max(0, r.limit - r.phaseTime);
  $("#hud-cells").textContent = `${Math.min(r.gathered, r.cells.length)}/${r.cells.length}`;
  $("#hud-clones").textContent = `◉ ${r.ghosts.length}`;
  const ht = $("#hud-time");
  ht.textContent = `⏱ ${Math.ceil(left)}`;
  ht.classList.toggle("low", P.state === "playing" && left <= 3);
  $("#hud-bar").style.transform = `scaleX(${left / r.limit})`;
  $("#hud-bar").style.background = left <= 3 ? "var(--red)" : "#" + P.world.accent;
  G.draw(cvs, r, P.world, { skin: skinColor(), clock, stick: P.stick });
}
whenVisible($("#arena"), v => {
  P.visible = v;
  if (!v && P.state === "playing") P.keys.clear();
  updateMusic();
}, "0px");
loops.add((dt, clock) => P.visible && playTick(dt, clock));
function updateMusic() {
  const inGame = P.visible && P.state === "playing";
  sfx.setMusic(inGame ? (P.world && P.world.base >= 8 ? "music_reactor" : "music_run") : "music_menu");
}

// keyboard
const MOVE = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"]);
addEventListener("keydown", e => {
  if (!P.visible || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea") return;
  if (MOVE.has(e.code)) {
    if (P.state === "won" || P.state === "lost") return;
    e.preventDefault();
    P.keys.add(e.code);
    if (P.state === "ready") begin();
  } else if (e.code === "KeyR") { e.preventDefault(); restart(); }
  else if (e.code === "KeyN") { e.preventDefault(); next(); }
  else if ((e.code === "Enter" || e.code === "Space") && (e.target === cvs || e.target === document.body)) {
    e.preventDefault();
    if (P.state === "ready") begin(); else if (P.state === "won") next(); else if (P.state === "lost") restart();
  }
});
addEventListener("keyup", e => P.keys.delete(e.code));
addEventListener("blur", () => P.keys.clear());

// touch / mouse stick
arenaDevice.addEventListener("pointerdown", e => {
  if (e.target.closest("button,a")) return;
  if (P.state === "won" || P.state === "lost") return;
  const rc = cvs.getBoundingClientRect();
  const s = P.stick;
  s.active = true; s.pid = e.pointerId;
  s.ox = e.clientX - rc.left; s.oy = e.clientY - rc.top; s.dx = s.dy = 0;
  try { arenaDevice.setPointerCapture(e.pointerId); } catch {}
  e.preventDefault();
  if (P.state === "ready") begin();
});
arenaDevice.addEventListener("pointermove", e => {
  const s = P.stick;
  if (!s.active || e.pointerId !== s.pid) return;
  const rc = cvs.getBoundingClientRect();
  let dx = e.clientX - rc.left - s.ox, dy = e.clientY - rc.top - s.oy;
  const l = Math.hypot(dx, dy);
  if (l > 61) { dx *= 61 / l; dy *= 61 / l; }
  s.dx = dx; s.dy = dy;
});
const endStick = e => { const s = P.stick; if (e.pointerId === s.pid) { s.active = false; s.dx = s.dy = 0; s.pid = null; } };
arenaDevice.addEventListener("pointerup", endStick);
arenaDevice.addEventListener("pointercancel", endStick);
arenaDevice.addEventListener("touchmove", e => { if (P.stick.active) e.preventDefault(); }, { passive: false });

// tour
function renderTour() {
  $("#tour").innerHTML = TOUR.map(id => {
    const l = KK.levels[id - 1], w = KK.worlds[l.world - 1], b = best[id] || 0;
    return `<button type="button" data-room="${id}" class="${id === P.id ? "on" : ""}" style="--acc:#${w.accent}">${b ? `<span class="st">${"★".repeat(b)}</span>` : ""}<b>${id}</b>${L(w)}</button>`;
  }).join("");
  const total = Object.values(best).reduce((a, b) => a + b, 0);
  $("#tour-stars").textContent = `★ ${total}`;
}
$("#tour").addEventListener("click", e => { const b = e.target.closest("[data-room]"); if (b) { sfx.play("sfx_tap", 0.6); loadRoom(+b.dataset.room); } });
function renderMiniSkins() {
  const ids = [0, 1, 2, 3, 4, 5, 8, 13, 20, 40, 50, 52];
  if (!ids.includes(skinId)) ids[ids.length - 1] = skinId;
  $("#mini-skins").innerHTML = ids.map(i => `<button type="button" data-skin="${i}" class="${i === skinId ? "on" : ""}" style="--c:#${KK.skins[i].c}" aria-label="${L(KK.skins[i])}" title="${L(KK.skins[i])}"></button>`).join("");
}
$("#mini-skins").addEventListener("click", e => { const b = e.target.closest("[data-skin]"); if (b) { sfx.play("sfx_tap", 0.6); setSkin(+b.dataset.skin); } });
skinHooks.push(renderMiniSkins);
langHooks.push(() => { if (P.level) { renderRoomInfo(); renderTour(); renderMiniSkins(); if (P.state === "ready") showReady(); } });

/* ---------------- mechanics cards ---------------- */
const MECHS = [
  { id: 2, acc: "ff5a6c", tag: ["Kopya", "Clone"], h: ["Geçmişin peşinde", "Your past is chasing"], p: ["Her pil zamanı sarar. Az önceki rotan kırmızı bir kopya olarak aynen tekrar koşar.", "Every cell rewinds time. Your last route runs again as a red clone, step for step."] },
  { id: 7, acc: "c58bff", tag: ["Mor plaka", "Purple plate"], h: ["Kopyan da basar", "Clones press it too"], p: ["Plakaya basınca kapı birkaç saniye açılır. Eski rotan plakadan geçiyorsa kapıyı kopyan tutar.", "Step on the plate and the gate opens for a few seconds. If an old route crosses the plate, your clone holds it."] },
  { id: 20, acc: "8ad8ff", tag: ["Buz", "Ice"], h: ["Yavaş ama kaygan", "Slow and slippery"], p: ["Buzda hızın %61'e düşer. Kenarındaki kuru zeminden dolaşmak çoğu zaman daha hızlıdır.", "On ice you move at 61% speed. Going around on dry floor is often faster."] },
  { id: 25, acc: "ffb438", tag: ["Lazer", "Laser"], h: ["Sarıyı gör, bekle", "See amber, wait"], p: ["Işın 6 saniyelik bir döngüyle yanar. Sarı uyarıdan sonra kırmızı yanar; sönünce geç.", "Beams fire on a 6-second cycle. Amber warns, red burns: cross when it switches off."] },
  { id: 31, acc: "3fe39f", tag: ["Yürüyen bant", "Conveyor"], h: ["Akıntıyı kullan", "Ride the current"], p: ["Bantlar seni oklar yönünde iter. Doğru açıyla girersen kopyandan kaçmak için hız kazanırsın.", "Belts push you along their arrows. Enter at the right angle and you'll outrun your clone."] },
  { id: 43, acc: "ff7a59", tag: ["Reaktör", "Reactor"], h: ["Hepsi bir arada", "Everything at once"], p: ["Son katlarda buz, bant, kapı, lazer ve hızlanan kopyalar aynı odada buluşur.", "In the last floors, ice, belts, gates, lasers and faster clones meet in a single room."] },
];
function buildMechs() {
  $("#mechs").innerHTML = MECHS.map((m, i) => `<article class="mech reveal ${["", "d1", "d2"][i % 3]} in" style="--acc:#${m.acc}"><canvas data-mech="${i}" aria-hidden="true"></canvas><div><small>${L({ tr: m.tag[0], en: m.tag[1] })} · ${roomLabel(m.id)}</small><h3>${L({ tr: m.h[0], en: m.h[1] })}</h3><p>${L({ tr: m.p[0], en: m.p[1] })}</p></div></article>`).join("");
  $$("[data-mech]").forEach(c => {
    const m = MECHS[+c.dataset.mech];
    if (m.view) { m.view.canvas = c; } else m.view = new AutoView(c, [m.id], { skin: skinColor, pause: 1 });
    whenVisible(c, v => (m.view.visible = v));
  });
}
langHooks.push(buildMechs);

/* ---------------- worlds (pinned horizontal) ---------------- */
const hs = $("#katlar"), track = $("#hs-track");
function buildWorlds() {
  track.innerHTML = KK.worlds.slice(0, 8).map((w, i) => `<figure class="world" style="--acc:#${w.accent}"><img src="assets/img/world/${String(i + 1).padStart(2, "0")}.webp" alt="${L(w)}" width="1200" height="1200" loading="lazy"><span class="num">0${i + 1}</span><figcaption><small>${T("Alan", "Area")} ${i + 1} · ${T("oda", "rooms")} ${i * 6 + 1}–${i * 6 + 6}</small><b>${L(w)}</b><p>${lang === "tr" ? w.hint_tr : w.hint_en}</p></figcaption></figure>`).join("");
  sizeHS();
}
function sizeHS() {
  const extra = Math.max(0, track.scrollWidth - innerWidth + Math.max(20, (innerWidth - 1200) / 2) + 20);
  hs.style.height = `${innerHeight + extra}px`;
  hs.dataset.extra = extra;
  moveHS();
}
function moveHS() {
  const extra = +hs.dataset.extra || 0;
  const top = hs.getBoundingClientRect().top;
  const p = Math.min(1, Math.max(0, -top / Math.max(1, hs.offsetHeight - innerHeight)));
  track.style.transform = `translate3d(${-p * extra}px,0,0)`;
  $("#hs-bar").style.width = `${p * 100}%`;
  $("#hs-n").textContent = String(Math.min(8, Math.floor(p * 7.999) + 1)).padStart(2, "0");
}
addEventListener("scroll", moveHS, { passive: true });
addEventListener("resize", sizeHS);
langHooks.push(buildWorlds);

/* ---------------- 480 rooms map ---------------- */
let floor = Math.floor((P.id - 1) / 48), sel = P.id, daily = 0;
function buildFloors() {
  $("#floors").innerHTML = Array.from({ length: 10 }, (_, f) => `<button type="button" role="tab" data-floor="${f}" aria-selected="${f === floor}" class="${f === floor ? "on" : ""}">${T("KAT", "FLOOR")} ${f + 1}</button>`).join("");
}
function renderRooms() {
  let html = "";
  for (let w = 0; w < 8; w++) {
    const wi = floor * 8 + w, world = KK.worlds[wi];
    html += `<div class="wname" style="--acc:#${world.accent}">${L(world)}</div>`;
    for (let k = 0; k < 6; k++) {
      const id = wi * 6 + k + 1, b = best[id] || 0;
      html += `<button type="button" class="room${id === sel ? " on" : ""}${id === daily ? " daily" : ""}" data-id="${id}" style="--acc:#${world.accent}" aria-label="${roomLabel(id)}: ${L(KK.levels[id - 1])}">${id}${b ? `<span class="s">${"★".repeat(b)}</span>` : ""}</button>`;
    }
  }
  $("#rooms").innerHTML = html;
}
const pv = new AutoView($("#pv-canvas"), [sel], { skin: skinColor, pause: 1 });
function selectRoom(id) {
  sel = id;
  const l = KK.levels[id - 1], w = KK.worlds[l.world - 1];
  $("#pv-world").textContent = `${roomLabel(id)} · ${L(w)}`;
  $("#pv-name").textContent = L(l);
  $("#pv-facts").innerHTML = factsHTML(l);
  if (pv.ids[0] !== id) pv.setRooms([id]);
  $$("#rooms .room").forEach(b => b.classList.toggle("on", +b.dataset.id === id));
}
$("#floors").addEventListener("click", e => {
  const b = e.target.closest("[data-floor]");
  if (!b) return;
  sfx.play("sfx_tap", 0.6);
  floor = +b.dataset.floor;
  buildFloors();
  renderRooms();
  selectRoom(floor * 48 + 1);
});
$("#rooms").addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) { sfx.play("sfx_tap", 0.6); selectRoom(+b.dataset.id); } });
$("#rooms").addEventListener("mouseover", e => { const b = e.target.closest("[data-id]"); if (b && finePointer && +b.dataset.id !== sel) selectRoom(+b.dataset.id); });
function playRoom(id) {
  loadRoom(id);
  $("#oyna").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
}
$("#pv-play").addEventListener("click", () => playRoom(sel));
langHooks.push(() => { buildFloors(); renderRooms(); selectRoom(sel); });

/* ---------------- characters ---------------- */
function costText(s, i) {
  if (s.lux) return T(`◆ ${s.gems} elmas · lüks görünüm`, `◆ ${s.gems} gems · luxury look`);
  if (i === 0) return T("Başlangıç karakteri", "Starting character");
  if (!s.cost) return T("Kat ortası ödülü", "Mid-floor reward");
  return T(`★ ${s.cost} yıldızla açılır`, `Unlocks at ★ ${s.cost}`);
}
function buildSkins() {
  $("#skin-wall").innerHTML = KK.skins.map((s, i) => `<button type="button" data-skin="${i}" class="${s.lux ? "lux " : ""}${i === skinId ? "on" : ""}" style="--c:#${s.c}" aria-label="${L(s)}" title="${L(s)}"><i></i></button>`).join("");
  renderSkinCard();
}
function renderSkinCard() {
  const s = KK.skins[skinId];
  $("#skin-card").style.setProperty("--c", "#" + s.c);
  $("#sk-name").textContent = L(s);
  $("#sk-cost").textContent = `#${skinId + 1} / 75 · ${costText(s, skinId)}`;
  $$("#skin-wall button").forEach(b => b.classList.toggle("on", +b.dataset.skin === skinId));
}
$("#skin-wall").addEventListener("click", e => { const b = e.target.closest("[data-skin]"); if (b) { sfx.play("sfx_tap", 0.6); setSkin(+b.dataset.skin); } });
skinHooks.push(renderSkinCard);
langHooks.push(buildSkins);
$$("[data-crew]").forEach(b => b.addEventListener("click", () => {
  $$("[data-crew]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  const img = $("#crew-img");
  img.style.opacity = 0;
  setTimeout(() => { img.src = `assets/img/crew_${b.dataset.crew}.webp`; img.onload = () => (img.style.opacity = 1); }, 250);
}));
let crewAuto = setInterval(() => { const cur = $('[data-crew][aria-pressed="true"]'); const nx = $$("[data-crew]").find(x => x !== cur); nx && nx.click(); }, 6000);
$$("[data-crew]").forEach(b => b.addEventListener("pointerdown", () => clearInterval(crewAuto)));

/* ---------------- daily ---------------- */
let dlView = null;
async function dailyRoom(date) {
  if (!(window.crypto && crypto.subtle)) return 0;
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(date));
  const hex = Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, "0")).join("");
  return 13 + parseInt(hex.slice(0, 7), 16) % (KK.levels.length - 12);
}
const utcDate = () => new Date().toISOString().slice(0, 10);
let dlDate = "";
async function refreshDaily() {
  const d = utcDate();
  if (d === dlDate) return;
  dlDate = d;
  daily = await dailyRoom(d);
  if (!daily) { $("#gunluk").hidden = true; return; }
  renderDaily();
  renderRooms();
  if (dlView) dlView.setRooms([daily]); else dlView = new AutoView($("#dl-canvas"), [daily], { skin: skinColor, pause: 1 });
}
function renderDaily() {
  if (!daily) return;
  const l = KK.levels[daily - 1], w = KK.worlds[l.world - 1];
  $("#dl-num").textContent = `#${daily}`;
  $("#dl-name").textContent = L(l);
  $("#dl-world").textContent = `${L(w)} · ${T("Kat", "Floor")} ${Math.floor((daily - 1) / 48) + 1} · ${utcDate()} UTC`;
}
function countdown() {
  const now = new Date();
  const nextMid = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const s = Math.max(0, Math.floor((nextMid - now.getTime()) / 1000));
  $("#dl-cd").textContent = [s / 3600 | 0, (s % 3600) / 60 | 0, s % 60].map(n => String(n).padStart(2, "0")).join(":");
  if (s === 0 || utcDate() !== dlDate) refreshDaily();
}
setInterval(countdown, 1000);
$("#dl-play").addEventListener("click", () => daily && playRoom(daily));
langHooks.push(renderDaily);

/* ---------------- screens ---------------- */
const SHOTS = ["ana_menu", "oyun_1", "oyun_2", "bolumler", "oyun_3", "karakterler", "oyun_4", "sonuc"];
function buildShots() {
  $("#shots").innerHTML = SHOTS.map(n => `<figure class="shot"><img src="assets/img/shots/${lang}-${n}.webp" alt="${T("Uygulama ekranı", "App screen")}: ${n.replace("_", " ")}" width="540" height="1174" loading="lazy"></figure>`).join("");
}
langHooks.push(buildShots);

/* ---------------- counters ---------------- */
const cntIO = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  cntIO.unobserve(e.target);
  const el = e.target, to = +el.dataset.count, t0 = performance.now(), dur = reduce ? 1 : 1400;
  const f = now => { const k = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = v.toLocaleString(lang === "tr" ? "tr-TR" : "en-US"); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}), { threshold: 0.5 });
$$("[data-count]").forEach(el => cntIO.observe(el));

/* ---------------- cursor clone (site-wide meta mechanic) ---------------- */
const ghost = {
  cv: $("#ghost-layer"), on: store.get("kk-ghost", true), running: false, mx: -999, my: -999, moved: false,
  rec: [], tracks: [], phase: 0, PHASE: 5, cool: 0, last: { x: -999, y: -999 },
  start() {
    if (!finePointer || reduce) { $("#ghost-toggle").hidden = true; return; }
    if (this.running) return;
    this.running = true;
    addEventListener("pointermove", e => { if (e.pointerType === "mouse") { this.mx = e.clientX; this.my = e.clientY; this.moved = true; } }, { passive: true });
    document.addEventListener("mouseleave", () => { this.mx = this.my = -999; });
    loops.add(dt => this.tick(dt));
    this.sync();
  },
  sync() { const b = $("#ghost-toggle"); b.setAttribute("aria-pressed", String(this.on)); if (!this.on) this.reset(); },
  reset() { this.tracks = []; this.rec = []; this.phase = 0; const g = this.cv.getContext("2d"); g.clearRect(0, 0, this.cv.width, this.cv.height); },
  posAt(track, t) {
    const dur = track[track.length - 1].t;
    if (t < 0) return null;
    const w = t % (dur + 0.38);
    if (w > dur) return null;
    let lo = 0, hi = track.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (track[m].t <= w) lo = m; else hi = m; }
    const a = track[lo], b = track[hi], k = b.t > a.t ? (w - a.t) / (b.t - a.t) : 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, i: hi, w };
  },
  tick(dt) {
    if (!this.on || gate && !gate.classList.contains("gone")) return;
    const overGame = this.mx > -999 && document.elementFromPoint(this.mx, this.my)?.closest("#arena");
    if (overGame) return;
    this.phase += dt;
    this.cool = Math.max(0, this.cool - dt);
    if (this.mx > -999) this.rec.push({ t: this.phase, x: this.mx, y: this.my });
    if (this.phase >= this.PHASE) {
      let len = 0;
      for (let i = 1; i < this.rec.length; i++) len += Math.hypot(this.rec[i].x - this.rec[i - 1].x, this.rec[i].y - this.rec[i - 1].y);
      if (len > 400 && this.rec.length > 20) { this.tracks.push(this.rec); if (this.tracks.length > 3) this.tracks.shift(); }
      this.rec = [];
      this.phase = 0;
    }
    // draw
    const cv = this.cv, dpr = Math.min(devicePixelRatio || 1, 2);
    const w = innerWidth * dpr | 0, h = innerHeight * dpr | 0;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!this.tracks.length) return;
    g.scale(dpr, dpr);
    this.tracks.forEach((tr, i) => {
      const p = this.posAt(tr, this.phase - 0.34 - i * 0.06);
      if (!p) return;
      g.strokeStyle = "rgba(255,90,108,.35)";
      g.lineWidth = 2;
      g.beginPath();
      for (let k = Math.max(0, p.i - 24); k < p.i; k++) { const q = tr[k]; k === Math.max(0, p.i - 24) ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y); }
      g.lineTo(p.x, p.y);
      g.stroke();
      g.save();
      g.translate(p.x, p.y);
      g.shadowColor = "#ff3d55"; g.shadowBlur = 12;
      g.fillStyle = "rgba(255,90,108,.92)";
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 17); g.lineTo(4.5, 13); g.lineTo(8, 20); g.lineTo(10.5, 19); g.lineTo(7, 12); g.lineTo(12.5, 12); g.closePath(); g.fill();
      g.restore();
      if (this.phase > 0.9 && this.cool <= 0 && this.mx > -999 && Math.hypot(p.x - this.mx, p.y - this.my) < 11) this.caught();
    });
  },
  caught() {
    this.cool = 4;
    this.tracks = [];
    sfx.play("sfx_fail_clone", 0.6);
    $("#caught").classList.add("on");
    $("#flashred").classList.add("on");
    setTimeout(() => { $("#caught").classList.remove("on"); $("#flashred").classList.remove("on"); }, 1500);
  },
};
$("#ghost-toggle").addEventListener("click", () => { ghost.on = !ghost.on; store.set("kk-ghost", ghost.on); ghost.sync(); sfx.play("sfx_tap", 0.5); });

window.KKSite = { P, loadRoom, begin };
/* ---------------- boot ---------------- */
applyLang();
buildFloors();
selectRoom(sel);
renderRooms();
renderMiniSkins();
loadRoom(P.id);
refreshDaily();
countdown();
if (gateSeen) {
  gate.classList.add("gone"); gate.hidden = true;
  document.body.classList.remove("locked");
  ghost.start();
  if (store.get("kk-sound", false)) {
    // ses tarayıcı kuralı gereği ilk dokunuşta açılır
    const resume = () => { sfx.setOn(true); removeEventListener("pointerdown", resume); removeEventListener("keydown", resume); };
    addEventListener("pointerdown", resume); addEventListener("keydown", resume);
  }
} else {
  gateView = new AutoView($("#gate-canvas"), [1, 2, 7], { skin: skinColor, speed: 0.9 });
  gateView.canvas.style.opacity = 0.22;
}
})();
