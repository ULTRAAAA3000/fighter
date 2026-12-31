import { createMatch, step, noInput, DT } from './sim.js';
import { createBot } from './bot.js';
import { createRenderer } from './render.js';
import { unlock, sound, spraying, setMuted, muted } from './audio.js';

const $ = (id) => document.getElementById(id);
const R = createRenderer($('game'));
const store = { get(k) { try { return localStorage.getItem('fighter.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('fighter.' + k, v); } catch { /* приватный режим */ } } };
let S = null, bot = null, paused = false, acc = 0, prev = 0;
let hero = store.get('hero') === 'smith' ? 'smith' : 'spark', level = ['dummy', 'easy', 'normal', 'hard'].includes(store.get('level')) ? store.get('level') : 'easy';

// ---------- ввод ----------
const keys = new Set(), edge = {};
let pen = null, pts = [];
const KEY = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'jump', Space: 'jump', ArrowUp: 'jump', KeyS: 'down', ArrowDown: 'down', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'punch', KeyF: 'punch', KeyQ: 'rune' };
const press = (k) => { keys.add(k); edge[k] = true; };
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && S) return pause(!paused);
  const k = KEY[e.code]; if (!k || !playing()) return;
  e.preventDefault(); if (!e.repeat) press(k);
});
addEventListener('keyup', (e) => { const k = KEY[e.code]; if (k) keys.delete(k); });
const release = () => { keys.clear(); pen = null; };
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { if (document.hidden && playing()) pause(true); });

const cv = $('game');
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (!playing() || pen !== null || e.button > 0) return;
  touchMode(e.pointerType === 'touch');
  const p = R.toWorld(e.clientX, e.clientY);
  if (S.f[0].runes.some((_, k) => { const [x, y] = R.slot(0, k); return Math.hypot(p[0] - x, p[1] - y) < 34; })) { edge.rune = true; return; }
  pen = e.pointerId; pts.push(p);
  try { cv.setPointerCapture(pen); } catch { /* указатель уже отпущен */ }
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pen) return;
  const list = e.getCoalescedEvents?.() || [];
  for (const q of list.length ? list : [e]) pts.push(R.toWorld(q.clientX, q.clientY));
});
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => { if (e.pointerId === pen) pen = null; });

function touchMode(on) { R.V.touch = on; document.body.classList.toggle('touch', on); }
touchMode(matchMedia('(pointer: coarse)').matches);
for (const b of document.querySelectorAll('[data-k]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); press(b.dataset.k); });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { b.classList.remove('on'); keys.delete(b.dataset.k); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}

function readInput() {
  const i = noInput();
  i.mx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  i.down = keys.has('down');
  for (const k of ['jump', 'punch', 'dash', 'rune']) { i[k] = !!edge[k]; edge[k] = false; }
  i.pts = pts; pts = [];
  // быстрый росчерк может начаться и закончиться внутри одного кадра
  i.pen = pen !== null || i.pts.length > 0;
  return i;
}

// ---------- матч ----------
const playing = () => S && !paused && S.phase !== 'over';
function start() {
  unlock(); store.set('hero', hero); store.set('level', level);
  S = createMatch(hero, hero === 'spark' ? 'smith' : 'spark');
  bot = createBot(level); paused = false; acc = 0; release(); pts = []; R.reset();
  show(null);
}
function pause(on) { if (S && S.phase !== 'over') { paused = on; release(); spraying(false); show(on ? 'pause' : null); } }
function show(id) {
  for (const n of ['menu', 'pause', 'over']) $(n).hidden = n !== id;
  document.body.classList.toggle('fight', !id);
  if (id) $(id).querySelector('.go')?.focus({ preventScroll: true });
}

function frame(now) {
  const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now;
  if (playing()) {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      step(S, [readInput(), bot(S, 1)]);
      for (const e of S.ev.splice(0)) {
        R.event(e, S); sound(e);
        if (e.k === 'over') { $('result').textContent = e.winner === 0 ? 'Победа!' : 'Проиграл'; $('score').textContent = `Счёт по раундам ${S.wins[0]}:${S.wins[1]}`; show('over'); }
      }
      if (S.phase === 'over') break;
    }
    spraying(!!(S.f[0].stroke || S.f[1].stroke) && S.phase === 'fight');
  }
  R.draw(S, paused ? 0 : dt, 0);
  if (!S || !$('menu').hidden) portraits();
  requestAnimationFrame(frame);
}

// ---------- меню ----------
function portraits() {
  for (const el of document.querySelectorAll('[data-hero] canvas')) {
    const g = el.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height);
    g.setTransform(1.72, 0, 0, 1.72, el.width / 2 - 14, el.height - 26);
    const on = el.closest('[data-hero]').dataset.hero === hero;
    R.drawFighter({ i: 0, hero: el.closest('[data-hero]').dataset.hero, x: 0, y: 0, vx: 0, vy: 0, face: 1, hp: 1, hurt: 0, dash: 0, inv: 0, ground: true, punchT: 9, castT: on ? .1 : 9, combo: 0, stroke: null }, {}, g, true);
  }
}
function sync() {
  document.querySelectorAll('[data-hero]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.hero === hero));
  document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.level === level));
}
document.querySelectorAll('[data-hero]').forEach((b) => b.onclick = () => { hero = b.dataset.hero; sync(); });
document.querySelectorAll('[data-level]').forEach((b) => b.onclick = () => { level = b.dataset.level; sync(); });
$('start').onclick = start; $('again').onclick = start;
$('resume').onclick = () => pause(false); $('bpause').onclick = () => pause(true);
for (const b of document.querySelectorAll('.tomenu')) b.onclick = () => { S = null; spraying(false); show('menu'); };
$('mute').onclick = () => { setMuted(!muted); $('mute').textContent = muted ? 'Звук: выкл' : 'Звук: вкл'; };
sync(); show('menu');
window.__fight = { get S() { return S; } }; // для проверки из консоли
requestAnimationFrame(frame);
