// Рисует бой: стена, герои-наклейки, краска, интерфейс поверх арены.
import { W, GROUND, HEROES, RUNES, REACH } from './sim.js';

export const COL = {
  ink: '#1d1626', paper: '#fff8e7', wall: '#16a394', wall2: '#0f8578', ground: '#352a45', ground2: '#241b32',
  spark: '#ff3d7f', sparkHi: '#ffd23f', smith: '#ff7a1a', iron: '#aab4c4',
};
const RUNE_COL = { bolt: '#ffd23f', trap: '#ff3d7f', up: '#7ae582', line: '#aab4c4' };
const DISPLAY = '"Rubik Wet Paint","Rubik",Impact,sans-serif', BODY = '"Rubik",system-ui,sans-serif';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function glyph(c, k, x, y, r, color, w = 5) {
  c.save(); c.translate(x, y); c.strokeStyle = color; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath();
  if (k === 'bolt') { c.moveTo(-r, r * .35); c.lineTo(-r * .2, -r * .7); c.lineTo(r * .15, r * .6); c.lineTo(r, -r * .4); }
  if (k === 'shield') c.arc(-r * .55, 0, r * 1.15, -1.05, 1.05);
  if (k === 'trap') c.arc(0, 0, r * .8, -1.2, TAU - 1.45);
  if (k === 'up') { c.moveTo(0, r); c.lineTo(0, -r); }
  if (k === 'line') { c.moveTo(-r, r * .1); c.lineTo(r, -r * .1); }
  c.stroke(); c.restore();
}

function trace(c, pts) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
}

function paint(c, pts, color, w, { hi, alpha = 1, sharp } = {}) {
  if (pts.length < 2) return;
  c.save(); c.globalAlpha *= alpha; c.lineCap = c.lineJoin = 'round';
  if (sharp) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); } else trace(c, pts);
  for (const [col, lw] of [[COL.paper, w + 13], [COL.ink, w + 7], [color, w]]) { c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
  if (hi) { c.translate(-1, -w * .22); c.strokeStyle = hi; c.lineWidth = w * .3; c.stroke(); }
  c.restore();
}

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  const V = { scale: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
  let parts = [], texts = [], shake = 0, flash = 0, banner = null, wall = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    V.dpr = Math.min(devicePixelRatio || 1, 2);
    V.w = innerWidth; V.h = innerHeight;
    canvas.width = V.w * V.dpr; canvas.height = V.h * V.dpr;
    V.scale = Math.min(V.w / W, V.h / 720);
    V.ox = (V.w - W * V.scale) / 2;
    V.oy = V.h > V.w ? V.h * 0.16 : (V.h - 720 * V.scale) / 2;
    wall = null;
  }
  const toWorld = (x, y) => [(x - V.ox) / V.scale, (y - V.oy) / V.scale];

  // Стена рисуется один раз в отдельный холст
  function drawWall() {
    wall = document.createElement('canvas'); wall.width = canvas.width; wall.height = canvas.height;
    const g = wall.getContext('2d');
    g.scale(V.dpr, V.dpr); g.translate(V.ox, V.oy); g.scale(V.scale, V.scale);
    const [l, t] = toWorld(0, 0), [r, b] = toWorld(V.w, V.h);
    g.fillStyle = COL.wall; g.fillRect(l, t, r - l, b - t);
    let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // кирпич
    for (let y = Math.floor(t / 34) * 34, row = 0; y < GROUND; y += 34, row++)
      for (let x = Math.floor(l / 84) * 84 - (Math.round(y / 34) % 2 ? 42 : 0); x < r; x += 84) {
        const q = rnd();
        if (q < .2) { g.fillStyle = q < .1 ? '#0f857855' : '#4cc4b455'; g.fillRect(x + 2, y + 2, 80, 30); }
        g.strokeStyle = '#0c766b44'; g.lineWidth = 2; g.strokeRect(x, y, 84, 34);
      }
    // большое старое граффити
    g.save(); g.translate(640, 330); g.rotate(-.07); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 300px "Rubik","Arial Black",sans-serif`; g.lineJoin = 'round';
    g.strokeStyle = '#0c766b'; g.lineWidth = 44; g.strokeText('ФАЙТ', 8, 14);
    g.strokeStyle = '#8fe0d0'; g.lineWidth = 20; g.strokeText('ФАЙТ', 0, 0);
    g.fillStyle = '#f2a65a'; g.fillText('ФАЙТ', 0, 0);
    g.restore();
    g.fillStyle = '#16a39499'; g.fillRect(l, t, r - l, GROUND - t); // выцвело
    // пятна и потёки
    for (let i = 0; i < 16; i++) {
      const x = l + rnd() * (r - l), y = 60 + rnd() * 420, s = 14 + rnd() * 40;
      g.fillStyle = ['#ff3d7f44', '#ffd23f44', '#fff8e733', '#ff7a1a3a'][i % 4];
      g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
      for (let k = 0; k < 3; k++) g.fillRect(x - s * .6 + rnd() * s * 1.2, y, 3 + rnd() * 4, s + rnd() * 90);
      for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(x + (rnd() - .5) * s * 4, y + (rnd() - .5) * s * 4, 1 + rnd() * 4, 0, TAU); g.fill(); }
    }
    // асфальт
    g.fillStyle = COL.ink; g.fillRect(l, GROUND - 6, r - l, 6);
    g.fillStyle = COL.ground; g.fillRect(l, GROUND, r - l, b - GROUND);
    g.fillStyle = '#4a3b60'; g.fillRect(l, GROUND, r - l, 12);
    g.fillStyle = COL.ground2; g.fillRect(l, GROUND + 52, r - l, b - GROUND);
    g.fillStyle = '#ffffff10';
    for (let i = 0; i < 90; i++) g.fillRect(l + rnd() * (r - l), GROUND + 14 + rnd() * 60, 3 + rnd() * 9, 2);
    // баллончики у стены
    for (const [x, col] of [[62, COL.spark], [92, COL.sparkHi], [1206, COL.smith]]) {
      g.fillStyle = COL.ink; g.fillRect(x - 13, GROUND - 48, 26, 48); g.fillStyle = col; g.fillRect(x - 9, GROUND - 34, 18, 30);
      g.fillStyle = COL.paper; g.fillRect(x - 9, GROUND - 44, 18, 8); g.fillStyle = COL.ink; g.fillRect(x - 5, GROUND - 57, 10, 10);
    }
  }

  // ---------- герои ----------
  function joint(ax, ay, bx, by, l1, l2, bend) {
    const dx = bx - ax, dy = by - ay, d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - .5);
    const a = Math.atan2(dy, dx), k = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    return [[ax + Math.cos(a + k * bend) * l1, ay + Math.sin(a + k * bend) * l1], [ax + Math.cos(a) * d, ay + Math.sin(a) * d]];
  }

  function drawFighter(f, S, g = c, menu = false) {
    const t = menu ? performance.now() / 1000 : S.t, big = f.hero === 'smith';
    const run = f.ground && Math.abs(f.vx) > 50, air = !f.ground, hurt = f.hurt > 0, dead = f.hp <= 0;
    const won = S.phase && (S.phase === 'end' || S.phase === 'over') && S.winner === f.i;
    let lean = run ? clamp(f.vx * f.face / 330, -1, 1) * 9 : 0;
    if (hurt) lean = -15; if (f.dash > 0) lean = 20 * f.dashDir * f.face;
    const bob = Math.sin(t * (big ? 3.4 : 5) + f.i * 2) * 2.4;
    const hipY = -56 + (run ? Math.abs(Math.sin(f.x * .035)) * 4 : bob * .4) + (air ? -5 : 0);
    const nx = lean, ny = hipY - 46 + bob * .4;
    // ступни
    const ph = f.x * .035 * f.face;
    let f1 = [-19, 0], f2 = [21, 0];
    if (run) { f1 = [Math.cos(ph) * 32, Math.min(0, Math.sin(ph) * 24)]; f2 = [Math.cos(ph + Math.PI) * 32, Math.min(0, Math.sin(ph + Math.PI) * 24)]; }
    if (air) { f1 = f.vy < 0 ? [-20, -8] : [-24, -18]; f2 = f.vy < 0 ? [14, -30] : [20, -10]; }
    // руки
    const P = f.punchT, reach = big ? 60 : 56;
    let h1 = [nx + 24, ny + 17 + bob], h2 = [nx + 4, ny + 30 - bob];
    if (P < .3) {
      const k = P < .07 ? -P / .07 * .4 : clamp(1.2 - (P - .1) * 5, 0, 1);
      const alt = f.combo === 1; const target = [nx + reach * k + 12, ny + (f.combo === 2 ? 8 - k * 26 : 12)];
      if (alt) h2 = target; else h1 = target;
    }
    const pen = f.stroke && f.stroke[f.stroke.length - 1];
    if (pen) { const a = Math.atan2(pen[1] - (f.y + ny), (pen[0] - f.x) * f.face); h1 = [nx + Math.cos(a) * 58, ny + 6 + Math.sin(a) * 58]; }
    else if (f.castT < .25) h1 = [nx + 54, ny - 8];
    if (hurt) { h1 = [nx + 30, ny - 14]; h2 = [nx + 12, ny - 24]; }
    if (won) { h1 = [nx + 20, ny - 48 + bob * 2]; h2 = [nx - 24, ny - 46 - bob * 2]; }
    const L = big ? 32 : 30, A = big ? 32 : 29;
    const k1 = joint(-6, hipY, ...f1, L, L, -1), k2 = joint(6, hipY, ...f2, L, L, -1);
    const s1 = [nx + (big ? 14 : 6), ny + 9], s2 = [nx - (big ? 18 : 9), ny + 9];
    const a1 = joint(...s1, ...h1, A, A, 1), a2 = joint(...s2, ...h2, A, A, 1);
    const hx = nx + (big ? 5 : 3) + (hurt ? -5 : 0), hy = ny - (big ? 18 : 21);

    const P_ = [];
    const line = (pts, w, col) => P_.push({ pts, w, col });
    const poly = (pts, col, r = 6) => P_.push({ pts, w: r, col, fill: true });
    const dot = (x, y, r, col) => P_.push({ x, y, r, col });
    const C = big
      ? { skin: '#c98a5e', top: '#e8e0d0', leg: '#3d4a63', shoe: '#5b3a29', arm: '#c98a5e' }
      : { skin: '#ffc9a3', top: COL.sparkHi, leg: '#5a3fa8', shoe: COL.paper, arm: COL.sparkHi };
    // задняя рука и нога
    line([s2, a2[0], a2[1]], big ? 17 : 12, C.arm); dot(...a2[1], big ? 11 : 7, big ? '#6b4632' : C.skin);
    line([[-6, hipY], k1[0], k1[1]], big ? 19 : 14, C.leg); line([[k1[1][0] - 2, k1[1][1] - 5], [k1[1][0] + 11, k1[1][1] - 4]], big ? 13 : 11, C.shoe);
    if (!big) { // хвост волос
      const sw = Math.sin(t * 6) * 4 - f.vx * f.face * .035;
      line([[hx - 12, hy - 10], [hx - 30 + sw * .5, hy - 8], [hx - 42 + sw, hy + 12 - f.vy * .02]], 13, COL.spark);
    }
    line([[6, hipY], k2[0], k2[1]], big ? 19 : 14, C.leg); line([[k2[1][0] - 2, k2[1][1] - 5], [k2[1][0] + 12, k2[1][1] - 4]], big ? 13 : 11, C.shoe);
    if (big) {
      poly([[-19, hipY + 2], [19, hipY + 2], [nx + 25, ny + 10], [nx + 10, ny - 1], [nx - 16, ny - 1], [nx - 28, ny + 10]], C.top, 10);
      poly([[-14, hipY + 20], [20, hipY + 20], [nx + 19, ny + 14], [nx - 8, ny + 14]], '#8a4b2a', 6);
    } else poly([[-11, hipY + 4], [12, hipY + 4], [nx + 12, ny + 4], [nx - 13, ny + 4]], C.top, 9);
    if (big) { // молот в руке
      const [x, y] = a1[1], ang = Math.atan2(y - s1[1], x - s1[0]) - 1.1;
      const e = [x + Math.cos(ang) * 40, y + Math.sin(ang) * 40], px = -Math.sin(ang), py = Math.cos(ang);
      line([[x - Math.cos(ang) * 14, y - Math.sin(ang) * 14], e], 7, '#d9a066');
      line([[e[0] - px * 13, e[1] - py * 13], [e[0] + px * 13, e[1] + py * 13]], 24, COL.iron);
    }
    // голова
    if (big) { dot(hx, hy, 19, C.skin); poly([[hx - 13, hy + 11], [hx + 2, hy + 9], [hx + 17, hy + 11], [hx + 14, hy + 25], [hx + 4, hy + 35 + bob], [hx - 9, hy + 24]], COL.smith, 7); }
    else { dot(hx, hy, 18, C.skin); poly([[hx - 15, hy - 2], [hx - 12, hy - 15], [hx + 6, hy - 19], [hx + 17, hy - 10], [hx + 2, hy - 8]], COL.spark, 7); }
    // передняя рука
    line([s1, a1[0], a1[1]], big ? 18 : 12, C.arm); dot(...a1[1], big ? 12 : 7.5, big ? '#6b4632' : C.skin);
    if (!big) line([[a1[1][0] + 2, a1[1][1] + 5], [a1[1][0] + 5, a1[1][1] - 13]], 11, COL.spark);

    g.save(); g.translate(f.x, f.y);
    if (!menu) { g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, GROUND - f.y + 5, clamp(40 - (GROUND - f.y) * .05, 12, 40), 7, 0, 0, TAU); g.fill(); }
    if (dead && f.ground) { g.translate(0, -14); g.rotate(-f.face * 1.5); g.translate(0, 34); }
    g.scale(f.face * (big ? 1.18 : 1.06), big ? 1.12 : 1.06);
    if (f.inv > 0 && f.dash > 0) g.globalAlpha = .65;
    g.lineCap = g.lineJoin = 'round';
    const pass = (extra, over) => {
      for (const p of P_) {
        g.beginPath();
        if (p.r) { g.arc(p.x, p.y, p.r + extra / 2, 0, TAU); g.fillStyle = over || p.col; g.fill(); continue; }
        p.pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
        if (p.fill) { g.closePath(); g.fillStyle = over || p.col; g.fill(); }
        g.strokeStyle = over || p.col; g.lineWidth = p.w + extra; g.stroke();
      }
    };
    pass(15, COL.paper);
    // каждая часть со своим контуром, чтобы руки читались поверх тела
    for (const p of [...P_]) { const all = P_.splice(0); P_.push(p); pass(6, COL.ink); pass(0, hurt && Math.floor(t * 30) % 2 ? COL.paper : null); P_.splice(0); P_.push(...all); }
    // лицо
    g.fillStyle = COL.ink; g.strokeStyle = COL.ink; g.lineWidth = 3;
    if (big) {
      g.beginPath(); g.arc(hx - 1, hy - 4, 19.5, Math.PI * 1.02, TAU - .15); g.closePath(); g.fillStyle = '#4a5468'; g.fill(); g.stroke();
      g.fillStyle = '#ffb347'; g.beginPath(); g.arc(hx + 10, hy - 9, 7, 0, TAU); g.fill(); g.stroke(); // очки сварщика
      g.fillStyle = COL.paper; g.fillRect(hx + 7, hy - 13, 4, 4);
      g.fillStyle = COL.ink; g.beginPath(); g.arc(hx + 9, hy + 2, hurt ? 1.5 : 2.6, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(hx + 6, hy + 16); g.lineTo(hx + 14, hy + (won ? 13 : 16)); g.stroke();
    } else {
      if (hurt || dead) { g.beginPath(); g.moveTo(hx + 4, hy - 3); g.lineTo(hx + 11, hy + 2); g.moveTo(hx + 11, hy - 3); g.lineTo(hx + 4, hy + 2); g.stroke(); }
      else { g.beginPath(); g.ellipse(hx + 8, hy - 1, 2.8, 4.4, 0, 0, TAU); g.fill(); }
      g.beginPath(); g.arc(hx + 9, hy + 7, 4, won ? 0 : .3, won ? Math.PI : 2); g.stroke();
      g.fillStyle = '#ff3d7f88'; g.beginPath(); g.arc(hx + 1, hy + 6, 3.4, 0, TAU); g.fill();
      g.fillStyle = COL.spark; g.beginPath(); // молния на толстовке
      g.moveTo(nx + 3, ny + 10); g.lineTo(nx - 6, ny + 25); g.lineTo(nx + 1, ny + 25); g.lineTo(nx - 3, ny + 38); g.lineTo(nx + 8, ny + 20); g.lineTo(nx + 1, ny + 20); g.closePath(); g.fill();
    }
    g.restore();
    if (menu) return;
    if (f.root > 0) paint(c, [[f.x - 34, f.y - 8], [f.x - 12, f.y - 2], [f.x + 12, f.y - 8], [f.x + 34, f.y - 2]], COL.spark, 6);
    if (f.hurt > .4) for (let i = 0; i < 3; i++) { const a = t * 7 + i * TAU / 3; star(f.x + Math.cos(a) * 30, f.y - HEROES[f.hero].h - 22 + Math.sin(a) * 8, 8, COL.sparkHi); }
  }

  function star(x, y, r, col, n = 5, inner = .45) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath(); c.fillStyle = col; c.strokeStyle = COL.ink; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke(); c.fill();
  }

  // ---------- заклинания ----------
  function drawObj(o, S) {
    const iron = o.hero === 'smith', wind = o.wind || 0, live = o.t >= wind;
    const col = iron ? (live ? COL.iron : '#ff9a3d') : COL.spark, hi = iron ? COL.paper : '#ffb3cf';
    const left = o.life - o.t, fade = left < .6 ? .35 + .65 * Math.abs(Math.sin(S.t * 18)) : 1;
    if (o.k === 'up') {
      const k = clamp(o.t / wind, 0, 1);
      if (!live) {
        paint(c, o.pts, col, 9, { hi });
        c.strokeStyle = COL.paper; c.lineWidth = 6; c.setLineDash([12, 10]); c.beginPath(); c.moveTo(o.cx - 58, GROUND + 4); c.lineTo(o.cx + 58, GROUND + 4); c.stroke(); c.setLineDash([]);
        c.fillStyle = col; c.globalAlpha = .4; c.fillRect(o.cx - 58 * k, GROUND - 6, 116 * k, 12); c.globalAlpha = 1;
      } else {
        const p = (o.t - wind) / (o.life - wind), h = Math.sin(Math.min(1, p * 1.25) * Math.PI) * 400;
        c.save(); c.beginPath(); c.moveTo(o.cx - 54, GROUND + 4);
        if (iron) { c.lineTo(o.cx - 44, GROUND - h * .8); c.lineTo(o.cx, GROUND - h); c.lineTo(o.cx + 44, GROUND - h * .8); }
        else { c.bezierCurveTo(o.cx - 30, GROUND - h * .4, o.cx - 66, GROUND - h * .8, o.cx - 26, GROUND - h); c.quadraticCurveTo(o.cx, GROUND - h - 40, o.cx + 26, GROUND - h); c.bezierCurveTo(o.cx + 66, GROUND - h * .8, o.cx + 30, GROUND - h * .4, o.cx + 54, GROUND + 4); }
        c.lineTo(o.cx + 54, GROUND + 4); c.lineJoin = 'round'; c.strokeStyle = COL.paper; c.lineWidth = 14; c.stroke(); c.strokeStyle = COL.ink; c.lineWidth = 7; c.stroke(); c.fillStyle = col; c.fill();
        c.fillStyle = hi; c.globalAlpha = .6; c.fillRect(o.cx - 26, GROUND - h * .8, 10, h * .75); c.restore();
      }
      return;
    }
    if (o.k === 'bolt') {
      const j = live ? 0 : 5 * (o.t / wind);
      const pts = o.pts.map((p) => [p[0] + (Math.random() - .5) * j, p[1] + (Math.random() - .5) * j]);
      if (live) for (let i = 3; i > 0; i--) paint(c, pts.map((p) => [p[0] - o.vx * .016 * i, p[1] - o.vy * .016 * i]), col, 9, { alpha: .16, sharp: true });
      paint(c, pts, col, live ? 12 : 8, { hi, sharp: true });
    } else if (o.k === 'trap') {
      c.save(); c.globalAlpha = (live ? 1 : .55) * fade;
      c.fillStyle = iron ? '#aab4c433' : '#ff3d7f33'; c.beginPath(); c.arc(o.cx, o.cy, o.size * 44, 0, TAU); c.fill();
      paint(c, [...o.pts, o.pts[0]], col, 9, { hi });
      if (iron) for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + .2, r = o.size * 36; c.fillStyle = COL.ink; c.beginPath(); c.moveTo(o.cx + Math.cos(a - .16) * r, o.cy + Math.sin(a - .16) * r); c.lineTo(o.cx + Math.cos(a) * r * .55, o.cy + Math.sin(a) * r * .55); c.lineTo(o.cx + Math.cos(a + .16) * r, o.cy + Math.sin(a + .16) * r); c.fill(); }
      c.restore();
    } else {
      if (!iron) for (let i = 2; i < o.pts.length; i += 5) { const l = Math.min(34, o.t * 26) * (.4 + (i * 7 % 5) / 5); c.strokeStyle = COL.ink; c.lineCap = 'round'; c.lineWidth = 9; c.beginPath(); c.moveTo(...o.pts[i]); c.lineTo(o.pts[i][0], o.pts[i][1] + 10 + l); c.stroke(); c.strokeStyle = col; c.lineWidth = 4; c.stroke(); }
      paint(c, o.pts, col, iron ? 17 : 11, { hi, alpha: fade });
      if (iron) { c.fillStyle = COL.ink; for (let i = 2; i < o.pts.length; i += 5) { c.beginPath(); c.arc(...o.pts[i], 3, 0, TAU); c.fill(); } }
    }
    // вплетённые руны видны на самом заклинании
    o.mods.forEach((m, i) => { const a = S.t * 5 + i * 2.1, p = o.pts[(i * 9 + 6) % o.pts.length]; badge(p[0] + Math.cos(a) * 14, p[1] + Math.sin(a) * 14, m, 13); });
  }

  function badge(x, y, k, r, on) {
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = RUNE_COL[k]; c.strokeStyle = COL.ink; c.lineWidth = r > 15 ? 5 : 3; c.fill(); c.stroke();
    if (on) { c.beginPath(); c.arc(x, y, r + 6, 0, TAU); c.strokeStyle = COL.paper; c.lineWidth = 5; c.stroke(); }
    glyph(c, k, x, y, r * .5, COL.ink, r * .2);
  }

  // ---------- частицы и события ----------
  const splat = (x, y, col, n, v = 420) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = v * (.25 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, r: 3 + Math.random() * 9, col, t: 0, life: .35 + Math.random() * .4 }); } };
  const say = (x, y, s, col, size = 34) => texts.push({ x, y: Math.max(130, y), s, col, size, t: 0 });
  const heroCol = (S, i) => (S.heroes[i] === 'smith' ? COL.smith : COL.spark);

  function event(e, S) {
    const kick = (n) => { if (!calm) shake = Math.max(shake, n); };
    if (e.k === 'hit') {
      splat(e.x, e.y, e.spell ? heroCol(S, 1 - e.t) : COL.sparkHi, e.dmg > 10 ? 22 : 10); kick(e.dmg > 10 ? 13 : 6);
      parts.push({ x: e.x, y: e.y, star: true, r: e.dmg > 10 ? 62 : 38, t: 0, life: .14, col: COL.paper, vx: 0, vy: 0 });
      say(e.x, e.y - 74, `-${e.dmg}`, COL.paper, 28 + Math.min(20, e.dmg));
    }
    if (e.k === 'steal') say(e.x, e.y - 118, `украл руну: ${RUNES[e.rune]}`, RUNE_COL[e.rune], 26);
    if (e.k === 'break') { for (const p of e.pts) if (Math.random() < .5) splat(p[0], p[1], heroCol(S, e.o), 1, 200); if (e.crossed) say(e.x, e.y - 20, 'ПЕРЕЧЁРКНУТО!', COL.sparkHi, 40); }
    if (e.k === 'fizzle' && e.pts.length) { e.pts.forEach((p) => Math.random() < .4 && splat(p[0], p[1], '#fff8e7', 1, 120)); if (e.o === 0) say(...e.pts[e.pts.length >> 1], 'не понял фигуру', COL.paper, 24); }
    if (e.k === 'dry' && e.o === 0) say(S.f[0].x, S.f[0].y - 170, 'краска кончилась', COL.paper, 24);
    if (e.k === 'block') { splat(e.x, e.y, COL.paper, 12, 300); say(e.x, e.y - 40, 'блок!', COL.paper, 30); kick(5); }
    if (e.k === 'geyser' || e.k === 'slam') { splat(e.x, GROUND - 10, heroCol(S, e.o ?? 1), 22, 520); kick(9); }
    if (e.k === 'snap') { splat(e.x, e.y, heroCol(S, e.o), 24); kick(9); }
    if (e.k === 'zap') parts.push({ zap: [e.x, e.y, e.tx, e.ty], t: 0, life: .2, x: 0, y: 0, vx: 0, vy: 0 });
    if (e.k === 'dash' || e.k === 'jump') for (let i = 0; i < 6; i++) parts.push({ x: e.x + (Math.random() - .5) * 30, y: e.y - 6, vx: (Math.random() - .5) * 200, vy: -Math.random() * 80, r: 5 + Math.random() * 7, col: '#fff8e7aa', t: 0, life: .3 });
    if (e.k === 'round') banner = { s: `Раунд ${e.n}`, t: 0, life: 1.4 };
    if (e.k === 'go') banner = { s: 'РИСУЙ!', t: 0, life: .7 };
    if (e.k === 'ko') { banner = { s: e.winner < 0 ? 'Ничья' : e.time ? 'Время!' : 'НОКАУТ', t: 0, life: 2.4 }; kick(18); flash = .5; }
  }

  // ---------- интерфейс ----------
  function text(s, x, y, size, col, { align = 'center', font = BODY, w = 800, stroke = 7 } = {}) {
    c.font = `${w} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (stroke) { c.strokeStyle = COL.ink; c.lineWidth = stroke; c.strokeText(s, x, y); }
    c.fillStyle = col; c.fillText(s, x, y);
  }

  const slot = (i, k) => [i ? W - 46 - k * 58 : 46 + k * 58, 126];

  function hud(S) {
    for (const f of S.f) {
      const h = HEROES[f.hero], L = f.i ? 712 : 24, w = 544, side = f.i ? -1 : 1, r = f.hp / h.hp;
      f.show = f.show == null ? r : f.show + (r - f.show) * .06;
      const bar = (y, hh, v, col, back) => {
        c.fillStyle = COL.paper; c.beginPath(); c.roundRect(L - 7, y - 7, w + 14, hh + 14, 10); c.fill();
        c.fillStyle = COL.ink; c.beginPath(); c.roundRect(L - 3, y - 3, w + 6, hh + 6, 7); c.fill();
        const x = (q) => (f.i ? L : L + w * (1 - q));
        if (back) { c.fillStyle = COL.paper; c.fillRect(x(back), y, w * back, hh); }
        c.fillStyle = col; c.fillRect(x(v), y, w * v, hh);
      };
      bar(26, 26, r, f.hero === 'smith' ? COL.smith : COL.spark, f.show);
      c.fillStyle = COL.ink; c.beginPath(); c.roundRect(f.i ? L : L + w - 260, 60, 260, 14, 6); c.fill();
      const iw = 252 * f.ink / 100; c.fillStyle = f.ink < 22 ? COL.spark : COL.sparkHi; c.fillRect(f.i ? L + 4 : L + w - 4 - iw, 63, iw, 8);
      text(h.name + (f.i ? '' : ' (ты)'), f.i ? W - 26 : 26, 78, 23, COL.paper, { align: f.i ? 'right' : 'left' });
      for (let k = 0; k < 2; k++) if (S.wins[f.i] > k) star(640 + side * -(82 + 30 * k) , 88, 12, COL.sparkHi);
      for (let k = 0; k < 3; k++) {
        const [x, y] = slot(f.i, k);
        if (f.runes[k]) badge(x, y, f.runes[k], 22, k < f.armed);
        else { c.setLineDash([6, 6]); c.beginPath(); c.arc(x, y, 20, 0, TAU); c.strokeStyle = '#fff8e799'; c.lineWidth = 3; c.stroke(); c.setLineDash([]); }
      }
      if (f.i === 0 && f.runes.length) text(f.armed ? 'вплетётся в рисунок' : V.touch ? 'нажми на руну' : 'Q: вплести', 202, 127, 18, COL.paper, { align: 'left', w: 600, stroke: 5 });
    }
    c.beginPath(); c.arc(640, 46, 42, 0, TAU); c.fillStyle = COL.paper; c.fill(); c.beginPath(); c.arc(640, 46, 36, 0, TAU); c.fillStyle = S.time < 10 && S.phase === 'fight' ? COL.spark : COL.ink; c.fill();
    text(Math.ceil(S.time), 640, 48, 34, COL.paper, { stroke: 0 });
    // шпаргалка
    const smith = S.heroes[0] === 'smith';
    [['bolt', smith ? 'Копьё' : 'Молния'], ['shield', smith ? 'Стена' : 'Щит'], ['trap', 'Ловушка'], ['up', 'Подброс'], ['line', smith ? 'Балка сверху' : 'Мостик']].forEach(([k, n], i) => {
      const x = 640 + (i - 2) * 124; glyph(c, k, x, 658, 16, S.heroes[0] === 'smith' ? '#ff9a3d' : '#ff7fa9', 5); text(n, x, 694, 17, COL.paper, { w: 600, stroke: 0 });
    });
  }

  function draw(S, dt, me) {
    if (!wall) drawWall();
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(wall, 0, 0);
    shake *= .86; const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake;
    c.setTransform(V.dpr * V.scale, 0, 0, V.dpr * V.scale, (V.ox + sx * V.scale) * V.dpr, (V.oy + sy * V.scale) * V.dpr);
    if (!S) return;
    for (const o of S.obj) if (o.k === 'up') drawObj(o, S);
    const order = S.f[0].punchT < S.f[1].punchT ? [1, 0] : [0, 1];
    for (const i of order) drawFighter(S.f[i], S);
    for (const o of S.obj) if (o.k !== 'up') drawObj(o, S);
    for (const f of S.f) if (f.stroke) {
      if (f.i === me) { c.setLineDash([4, 16]); c.lineCap = 'round'; c.strokeStyle = '#fff8e766'; c.lineWidth = 4; c.beginPath(); c.arc(f.x, f.y - 65, REACH, 0, TAU); c.stroke(); c.setLineDash([]); }
      paint(c, f.stroke, f.hero === 'smith' ? '#ff9a3d' : COL.spark, 9, { hi: '#fff8e7aa' });
    }
    parts = parts.filter((p) => (p.t += dt) < p.life);
    for (const p of parts) {
      const k = 1 - p.t / p.life;
      if (p.zap) { const [x, y, a, b] = p.zap, z = [[x, y]]; for (let i = 1; i < 6; i++) z.push([x + (a - x) * i / 6 + (Math.random() - .5) * 40, y + (b - y) * i / 6 + (Math.random() - .5) * 40]); z.push([a, b]); paint(c, z, COL.sparkHi, 5, { sharp: true }); continue; }
      p.vy += p.star ? 0 : 1100 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.star) star(p.x, p.y, p.r * (1.2 - k * .4), p.col, 9, .5); else { c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r * k, 0, TAU); c.fill(); }
    }
    texts = texts.filter((q) => (q.t += dt) < 1);
    for (const q of texts) { c.globalAlpha = clamp((1 - q.t) * 3, 0, 1); text(q.s, clamp(q.x, 150, W - 150), q.y - q.t * 40, q.size, q.col, { stroke: 8 }); c.globalAlpha = 1; }
    hud(S);
    if (banner && (banner.t += dt) < banner.life) {
      const k = Math.min(1, banner.t * 7); c.save(); c.translate(640, 300); c.rotate(-.05); c.scale(1.6 - k * .6, 1.6 - k * .6); c.globalAlpha = k;
      c.font = `400 132px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.strokeStyle = COL.paper; c.lineWidth = 34; c.strokeText(banner.s, 0, 0); c.strokeStyle = COL.ink; c.lineWidth = 20; c.strokeText(banner.s, 0, 0); c.fillStyle = COL.sparkHi; c.fillText(banner.s, 0, 0); c.restore();
    }
    if (flash > 0) { flash -= dt; c.fillStyle = `rgba(255,248,231,${clamp(flash, 0, .5)})`; c.fillRect(-2000, -2000, 6000, 6000); }
  }

  resize(); addEventListener('resize', resize);
  document.fonts?.ready.then(() => { wall = null; });
  return { draw, event, toWorld, drawFighter, slot, V, reset() { parts = []; texts = []; banner = null; } };
}
