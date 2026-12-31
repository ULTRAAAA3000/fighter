// Бот играет теми же командами, что и человек, в том числе рисует фигуры по точкам.
import { noInput, HEROES, GROUND, DT } from './sim.js';

export const LEVELS = {
  dummy: { name: 'Манекен' },
  easy: { name: 'Лёгкий', think: 0.75, draw: 0.95, cast: 0.45, react: 0.2, cut: 0, punch: 0.35 },
  normal: { name: 'Средний', think: 0.42, draw: 0.62, cast: 0.6, react: 0.55, cut: 0.25, punch: 0.65 },
  hard: { name: 'Злой', think: 0.24, draw: 0.42, cast: 0.72, react: 0.85, cut: 0.6, punch: 0.9 },
};

export function shapePoints(k, x, y, dir, s, rnd = Math.random) {
  const j = () => (rnd() - 0.5) * 7;
  const seg = (list) => {
    const out = [];
    for (let i = 1; i < list.length; i++) for (let t = 0; t < 1; t += 0.12)
      out.push([list[i - 1][0] + (list[i][0] - list[i - 1][0]) * t + j(), list[i - 1][1] + (list[i][1] - list[i - 1][1]) * t + j()]);
    return out;
  };
  if (k === 'bolt') return seg([[x, y], [x + dir * 70 * s, y - 60 * s], [x + dir * 90 * s, y + 25 * s], [x + dir * 170 * s, y - 35 * s]]);
  if (k === 'up') return seg([[x, y], [x + 6, y - 210 * s]]);
  if (k === 'line') return seg([[x - 110 * s, y], [x + 110 * s, y - 14]]);
  const arc = [], full = k === 'trap';
  for (let i = 0; i <= 26; i++) {
    const a = full ? (i / 26) * Math.PI * 2 : -1.15 + (i / 26) * 2.3;
    const r = (full ? 52 : 95) * s;
    arc.push([x + Math.cos(a) * r * dir + j() * 0.6, y + Math.sin(a) * r + j() * 0.6]);
  }
  return arc;
}

export function createBot(level, rnd = Math.random) {
  const L = LEVELS[level];
  let think = 0.5, mx = 0, plan = null, cool = 1, seen = null, mem = null;
  return (S, i) => {
    const inp = noInput();
    if (level === 'dummy' || S.phase !== 'fight') return inp;
    const f = S.f[i], e = S.f[1 - i];
    const d = Math.abs(e.x - f.x), dir = e.x > f.x ? 1 : -1;
    const start = (k, x, y, s = 0.8 + rnd() * 0.5) => { plan = { pts: shapePoints(k, x, y, dir, s, rnd), t: 0, sent: 0, dur: L.draw * (0.8 + rnd() * 0.4) }; };
    cool -= DT; think -= DT;

    if (plan && (f.hurt > 0 || f.blockPen)) { plan = null; cool = 0.35; }
    if (plan) {
      plan.t += DT;
      const upto = Math.min(plan.pts.length, Math.ceil((plan.t / plan.dur) * plan.pts.length));
      inp.pts = plan.pts.slice(plan.sent, upto);
      plan.sent = upto;
      inp.pen = upto < plan.pts.length || inp.pts.length > 0;
      if (!inp.pen) { plan = null; cool = L.think * (1 + rnd() * 2); }
    }

    // летит заклинание: щит, прыжок или рывок
    const danger = S.obj.find((o) => o.k === 'bolt' && o.o !== i && o.id !== seen && Math.abs(o.cx - f.x) < 480);
    if (danger) {
      seen = danger.id;
      if (rnd() < L.react) { if (rnd() < 0.5) inp.jump = true; else inp.dash = true; }
    }
    // соперник рисует: можно успеть перечеркнуть
    if (e.stroke && e.stroke.length > 8 && mem !== e.stroke) {
      mem = e.stroke;
      if (!plan && f.ink > 25 && rnd() < L.cut) {
        const [x, y] = e.stroke[e.stroke.length >> 1];
        plan = { pts: [], t: 0, sent: 0, dur: 0.16 };
        for (let k = 0; k <= 8; k++) plan.pts.push([x - 60 + k * 15, y - 90 + k * 22]);
      } else if (!plan && d > 200 && f.ink > 35 && rnd() < L.react * 0.5) start('shield', f.x + dir * 70, f.y - 70, 1);
    }

    if (think <= 0) {
      think = L.think * (0.7 + rnd() * 0.6);
      const far = d > 330;
      mx = far ? (rnd() < 0.6 ? dir : 0) : d < 120 ? (rnd() < 0.3 ? -dir : 0) : (rnd() < 0.65 ? dir : -dir);
      if (f.x < 120) mx = 1; if (f.x > 1160) mx = -1;
      if (rnd() < 0.12) inp.jump = true;
      if (f.runes.length && f.armed < f.runes.length && rnd() < 0.5) inp.rune = true;
      if (!plan && cool <= 0 && f.ink > 40 && d > 130 && rnd() < L.cast) {
        const r = rnd(), smith = f.hero === 'smith';
        if (r < 0.46) start('bolt', f.x + dir * 45, f.y - 80);
        else if (r < 0.62 && d < 470) start('up', e.x + e.vx * 0.5, GROUND - 40);
        else if (r < 0.78 && d < 460) start('line', smith ? e.x + e.vx * 0.6 : f.x + dir * 100, smith ? Math.max(170, e.y - 270) : f.y - 60);
        else if (r < 0.92) start('trap', f.x + dir * Math.min(230, d * 0.6), GROUND - 60, 1);
        else start('shield', f.x + dir * 75, f.y - 70, 1);
      }
    }
    if (!plan && d < HEROES[f.hero].range + 24 && f.punchCd <= 0 && rnd() < L.punch * 0.14) inp.punch = true;
    inp.mx = mx;
    return inp;
  };
}
