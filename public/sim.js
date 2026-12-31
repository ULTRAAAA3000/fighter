// Вся логика боя. Без DOM, времени и Math.random: на вход идут только команды игроков,
// поэтому тот же файл потом сможет крутить сервер для онлайна.
import { recognize, resample, pathLength } from './recognize.js';

export const W = 1280, GROUND = 600, DT = 1 / 60, REACH = 520, ROUND = 60;

export const HEROES = {
  spark: {
    name: 'Искра', hp: 100, speed: 330, jump: 860, w: 50, h: 126,
    punch: 6, punchCd: 0.3, range: 92, inkCost: 0.055, power: 1,
  },
  smith: {
    name: 'Кузнец', hp: 112, speed: 250, jump: 780, w: 68, h: 146,
    punch: 8, punchCd: 0.5, range: 100, inkCost: 0.075, power: 1.2,
  },
};

export const RUNES = { bolt: 'Ток', trap: 'Капкан', up: 'Взлёт', line: 'Железо' };

export const noInput = () => ({ mx: 0, jump: false, down: false, punch: false, dash: false, rune: false, pen: false, pts: [] });

function fighter(hero, i) {
  const h = HEROES[hero];
  return {
    i, hero, x: i ? 930 : 350, y: GROUND, vx: 0, vy: 0, face: i ? -1 : 1, hp: h.hp, ink: 100,
    runes: [], armed: 0, stroke: null, ground: true, plat: null, jumps: 0,
    hurt: 0, root: 0, inv: 0, dash: 0, dashCd: 0, dashDir: 1, punchT: 9, punchCd: 0, combo: 0, comboT: 0, castT: 9, dropT: 0,
  };
}

export function createMatch(h0, h1) {
  const S = { t: 0, round: 0, wins: [0, 0], heroes: [h0, h1], ev: [], uid: 1 };
  startRound(S);
  return S;
}

function startRound(S) {
  S.round++;
  S.phase = 'intro'; S.phaseT = 0; S.time = ROUND; S.stop = 0; S.winner = null;
  S.f = S.heroes.map(fighter);
  S.obj = [];
  S.ev.push({ k: 'round', n: S.round });
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const center = (S, f) => [f.x, f.y - HEROES[f.hero].h / 2];

function touches(f, pts, pad) {
  const h = HEROES[f.hero];
  return pts.some(([x, y]) => Math.abs(x - f.x) < h.w / 2 + pad && y < f.y + pad && y > f.y - h.h - pad);
}

function cross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return (o(a, b, c) > 0) !== (o(a, b, d) > 0) && (o(c, d, a) > 0) !== (o(c, d, b) > 0);
}

function crosses(a, b, pts) {
  for (let i = 1; i < pts.length; i++) if (cross(a, b, pts[i - 1], pts[i])) return true;
  return false;
}

function hit(S, t, o, h) {
  if (t.inv > 0 || t.hp <= 0) return false;
  let { dmg, kx = 0, ky = 0, stun = 0.25 } = h;
  for (const m of h.mods || []) {
    if (m === 'bolt') { dmg += 5; stun = Math.max(stun, 0.45); }
    if (m === 'trap') t.root = Math.max(t.root, 0.9);
    if (m === 'up') ky = Math.min(ky, -760);
    if (m === 'line') { dmg += 4; kx += Math.sign(kx || o.face) * 380; }
  }
  if (t.hurt > 0) stun *= 0.6; // чтобы нельзя было держать соперника в вечном стане
  t.hp = Math.max(0, t.hp - dmg);
  t.hurt = Math.max(t.hurt, stun);
  if (kx) t.vx = kx;
  if (ky) { t.vy = ky; t.ground = false; t.plat = null; }
  if (t.stroke) { S.ev.push({ k: 'break', pts: t.stroke, o: t.i }); t.stroke = null; }
  const [x, y] = center(S, t);
  S.ev.push({ k: 'hit', x, y, dmg: Math.round(dmg), t: t.i, spell: h.spell, mods: h.mods || [] });
  S.stop = Math.max(S.stop, dmg > 12 ? 0.09 : 0.05);
  if (h.spell && RUNES[h.spell] && !h.aura) { // кража: чем попали, то и осталось у тебя
    t.runes.push(h.spell);
    if (t.runes.length > 3) { t.runes.shift(); t.armed = Math.max(0, t.armed - 1); }
    S.ev.push({ k: 'steal', t: t.i, rune: h.spell, x, y });
  }
  return true;
}

function cast(S, f) {
  const raw = f.stroke;
  f.stroke = null;
  const len = pathLength(raw);
  if (len < 30) return punch(S, f);
  const k = recognize(raw);
  if (!k) { S.ev.push({ k: 'fizzle', pts: raw, o: f.i }); return; }
  const e = S.f[1 - f.i], hero = HEROES[f.hero];
  const size = clamp(len / 380, 0.65, 1.5);
  const mods = f.runes.splice(0, f.armed);
  f.armed = 0; f.castT = 0;
  const pts = resample(raw, 26);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const iron = f.hero === 'smith';
  const base = { id: S.uid++, k, o: f.i, hero: f.hero, pts, cx, cy, t: 0, size, mods, auraT: 0 };
  S.ev.push({ k: 'cast', shape: k, o: f.i, x: cx, y: cy, mods });

  if (k === 'bolt') {
    const [ex, ey] = center(S, e);
    const dx = raw[raw.length - 1][0] - raw[0][0], dy = raw[raw.length - 1][1] - raw[0][1];
    let a = Math.atan2(dy, dx);
    const toEnemy = Math.atan2(ey - cy, ex - cx);
    const off = Math.abs(Math.atan2(Math.sin(a - toEnemy), Math.cos(a - toEnemy)));
    if (Math.abs(dy) > Math.abs(dx) || off < 0.8) a = toEnemy;
    const v = iron ? 780 : 1050;
    for (const s of mods.includes('line') ? [-0.24, 0, 0.24] : [0]) {
      S.obj.push({ ...base, id: S.uid++, pts: pts.map((p) => [...p]), wind: 0.3, life: 1.8, vx: Math.cos(a + s) * v, vy: Math.sin(a + s) * v, dmg: 9 * size * hero.power, bounce: iron ? 0 : 1 });
    }
  } else if (k === 'shield') {
    S.obj.push({ ...base, life: iron ? 4.5 : 3, hp: Math.round((iron ? 2.4 : 1.4) * size) + 1 });
  } else if (k === 'trap') {
    const mine = S.obj.filter((o) => o.k === 'trap' && o.o === f.i);
    if (mine.length > 1) mine[0].life = 0;
    S.obj.push({ ...base, wind: 0.5, life: 9, dmg: 6 * hero.power, stun: iron ? 1.15 : 0.85 });
  } else if (k === 'up') {
    S.obj.push({ ...base, wind: 0.38, life: 0.75, dmg: 8 * hero.power, done: [false, false] });
  } else if (iron) {
    S.obj.push({ ...base, wind: 0.35, life: 4, vy: 0, dmg: 11 * size, fall: true });
  } else {
    S.obj.push({ ...base, pts: pts[0][0] <= pts[25][0] ? pts : [...pts].reverse(), life: 6 });
  }
}

function punch(S, f) {
  if (f.punchCd > 0 || f.hurt > 0 || f.stroke) return;
  const h = HEROES[f.hero];
  f.punchCd = h.punchCd; f.punchT = 0; f.swung = false;
  f.combo = f.comboT > 0 ? (f.combo + 1) % 3 : 0;
  f.comboT = 0.75;
  S.ev.push({ k: 'swing', o: f.i });
}

function platformY(o, x) {
  const p = o.pts;
  if (x < p[0][0] - 12 || x > p[p.length - 1][0] + 12) return null;
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const d = p[i][0] - p[i - 1][0] || 1;
      return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * clamp((x - p[i - 1][0]) / d, 0, 1);
    }
  }
  return p[p.length - 1][1];
}

function moveFighter(S, f, inp) {
  const h = HEROES[f.hero], e = S.f[1 - f.i];
  for (const k of ['hurt', 'root', 'inv', 'dash', 'dashCd', 'punchCd', 'comboT', 'dropT']) f[k] = Math.max(0, f[k] - DT);
  f.punchT += DT; f.castT += DT;
  const can = f.hurt <= 0;
  if (can && f.dash <= 0) f.face = e.x >= f.x ? 1 : -1;

  if (can) {
    if (inp.rune && f.runes.length) { f.armed = (f.armed + 1) % (f.runes.length + 1); S.ev.push({ k: 'arm', o: f.i, n: f.armed }); }
    if (inp.punch) punch(S, f);
    if (inp.dash && f.dashCd <= 0 && f.root <= 0) {
      f.dash = 0.17; f.dashCd = 0.9; f.inv = Math.max(f.inv, 0.17); f.dashDir = inp.mx || f.face;
      S.ev.push({ k: 'dash', o: f.i, x: f.x, y: f.y });
    }
    if (inp.jump && f.root <= 0 && (f.ground || f.jumps < 1)) {
      if (!f.ground) f.jumps++;
      f.vy = -h.jump * (f.ground ? 1 : 0.85); f.ground = false; f.plat = null;
      S.ev.push({ k: 'jump', x: f.x, y: f.y });
    }
    if (inp.down && f.plat) { f.plat = null; f.ground = false; f.dropT = 0.25; }
  }

  // рисование
  if (can && inp.pen) {
    if (!f.stroke && inp.pts.length) f.stroke = [];
    if (f.stroke && !f.dry) {
      const [cx, cy] = center(S, f);
      for (const p of inp.pts) {
        if (Math.hypot(p[0] - cx, p[1] - cy) > REACH || p[1] > GROUND + 60) continue;
        const last = f.stroke[f.stroke.length - 1];
        const d = last ? Math.hypot(p[0] - last[0], p[1] - last[1]) : 0;
        if (last && d < 4) continue;
        if (f.ink < d * h.inkCost) { f.dry = true; S.ev.push({ k: 'dry', o: f.i }); break; }
        f.ink -= d * h.inkCost;
        f.stroke.push([p[0], p[1]]);
        if (last && e.stroke && crosses(last, p, e.stroke)) { // перечеркнул чужой рисунок
          S.ev.push({ k: 'break', pts: e.stroke, o: e.i, crossed: true, x: p[0], y: p[1] });
          e.stroke = null; e.blockPen = true;
        }
      }
    }
  } else if (f.stroke) {
    if (can && f.stroke.length) cast(S, f); else f.stroke = null;
  }
  if (!inp.pen) f.dry = false;
  const drawing = !!f.stroke;
  if (!drawing) f.ink = Math.min(100, f.ink + (f.plat ? 44 : 24) * DT);

  // движение
  if (f.dash > 0) { f.vx = f.dashDir * 980; f.vy = Math.min(f.vy, 0) * 0.5; }
  else if (can) {
    const want = f.root > 0 ? 0 : inp.mx * h.speed * (drawing ? 0.55 : 1) * (f.plat ? 1.3 : 1);
    f.vx += (want - f.vx) * (f.ground ? 0.3 : 0.12);
  } else f.vx *= f.ground ? 0.9 : 0.985;

  const py = f.y;
  f.x = clamp(f.x + f.vx * DT, 40, W - 40);
  if (f.plat) {
    const y = S.obj.includes(f.plat) ? platformY(f.plat, f.x) : null;
    if (y == null) { f.plat = null; f.ground = false; } else { f.y = y; f.vy = 0; }
  }
  if (!f.plat) {
    f.vy += 2300 * DT;
    f.y += f.vy * DT;
    if (f.y >= GROUND) { if (!f.ground && f.vy > 500) S.ev.push({ k: 'land', x: f.x }); f.y = GROUND; f.vy = 0; f.ground = true; f.jumps = 0; }
    else {
      f.ground = false;
      if (f.vy > 0 && f.dropT <= 0) for (const o of S.obj) {
        if (o.k !== 'line' || o.fall || o.o !== f.i) continue;
        const y = platformY(o, f.x);
        if (y != null && py <= y + 10 && f.y >= y - 2) { f.y = y; f.vy = 0; f.ground = true; f.jumps = 0; f.plat = o; }
      }
    }
  }
}

function separate(S) {
  const [a, b] = S.f;
  const min = (HEROES[a.hero].w + HEROES[b.hero].w) / 2;
  const d = b.x - a.x;
  if (Math.abs(d) < min && Math.abs(a.y - b.y) < 100 && a.dash <= 0 && b.dash <= 0) {
    const p = (min - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1);
    a.x = clamp(a.x - p, 40, W - 40); b.x = clamp(b.x + p, 40, W - 40);
  }
}

function resolvePunch(S, f) {
  const h = HEROES[f.hero], e = S.f[1 - f.i];
  if (f.swung || f.punchT < 0.07 || f.punchT > 0.17 || f.hurt > 0) return;
  const d = (e.x - f.x) * f.face;
  if (d < -20 || d > h.range + HEROES[e.hero].w / 2 || Math.abs(e.y - f.y) > 105) return;
  f.swung = true;
  const a = center(S, f), b = center(S, e);
  const sh = S.obj.find((o) => o.k === 'shield' && o.o === e.i && crosses(a, b, o.pts));
  if (sh) { sh.hp--; f.vx = -f.face * 420; S.ev.push({ k: 'block', x: (a[0] + b[0]) / 2, y: a[1] }); return; }
  const fin = f.combo === 2;
  hit(S, e, f, { dmg: h.punch * (fin ? 1.6 : 1), kx: f.face * (fin ? 620 : 230), ky: fin ? -330 : 0, stun: fin ? 0.4 : 0.24 });
}

function updateObjects(S) {
  for (const o of S.obj) {
    o.t += DT;
    const own = S.f[o.o], e = S.f[1 - o.o];
    const live = o.t >= (o.wind || 0);
    if (o.k === 'bolt' && live) {
      for (const p of o.pts) { p[0] += o.vx * DT; p[1] += o.vy * DT; }
      o.cx += o.vx * DT; o.cy += o.vy * DT;
      const sh = S.obj.find((s) => s.k === 'shield' && s.o !== o.o && s.hp > 0 &&
        s.pts.some((q) => o.pts.some((p) => Math.abs(p[0] - q[0]) < 24 && Math.abs(p[1] - q[1]) < 24)));
      if (sh) {
        sh.hp -= o.hero === 'smith' ? 2 : 1;
        S.ev.push({ k: 'block', x: o.cx, y: o.cy });
        if (sh.hero === 'spark') { // упругая краска Искры отбивает заклинание обратно
          o.o = sh.o; o.vx *= -1; o.vy *= -1; o.t = o.wind; o.bounce = 0; o.hero = 'spark';
        } else o.life = 0;
      } else if (touches(e, o.pts, 8)) {
        if (hit(S, e, own, { dmg: o.dmg, kx: Math.sign(o.vx) * 340, ky: -180, stun: 0.34, spell: 'bolt', mods: o.mods })) o.life = 0;
      } else if (o.bounce > 0 && ((o.cx < 20 && o.vx < 0) || (o.cx > W - 20 && o.vx > 0))) {
        o.bounce--; o.vx *= -1; S.ev.push({ k: 'block', x: o.cx, y: o.cy });
      } else if (o.bounce > 0 && o.cy > GROUND - 10 && o.vy > 0) { o.bounce--; o.vy *= -1; }
      if (o.cx < -300 || o.cx > W + 300 || o.cy < -400 || o.cy > GROUND + 60) o.life = 0;
    } else if (o.k === 'trap' && live) {
      const h = HEROES[e.hero];
      const r = o.size * 48;
      const nx = clamp(o.cx, e.x - h.w / 2, e.x + h.w / 2), ny = clamp(o.cy, e.y - h.h, e.y);
      if (Math.hypot(nx - o.cx, ny - o.cy) < r && hit(S, e, own, { dmg: o.dmg, stun: o.stun, spell: 'trap', mods: o.mods })) {
        e.vx = 0; o.life = 0; S.ev.push({ k: 'snap', x: o.cx, y: o.cy, o: o.o });
      }
    } else if (o.k === 'up' && live) {
      if (!o.fired) { o.fired = true; S.ev.push({ k: 'geyser', x: o.cx, o: o.o, hero: o.hero }); }
      for (const f of S.f) {
        if (o.done[f.i] || Math.abs(f.x - o.cx) > 58 + HEROES[f.hero].w / 2) continue;
        o.done[f.i] = true;
        if (f.i === o.o) { f.vy = -1080; f.ground = false; f.plat = null; f.jumps = 0; }
        else hit(S, f, own, { dmg: o.dmg, ky: -900, kx: 0, stun: 0.5, spell: 'up', mods: o.mods });
      }
    } else if (o.fall && live && !o.landed) {
      o.vy += 2600 * DT;
      for (const p of o.pts) p[1] += o.vy * DT;
      o.cy += o.vy * DT;
      if (!o.hitDone && touches(e, o.pts, 8)) o.hitDone = hit(S, e, own, { dmg: o.dmg, kx: Math.sign(e.x - own.x) * 160, stun: 0.5, spell: 'line', mods: o.mods });
      if (Math.max(...o.pts.map((p) => p[1])) >= GROUND) { o.landed = true; o.life = o.t + 0.4; S.ev.push({ k: 'slam', x: o.cx }); }
    }
    // руна, вплетённая в щит или мостик, бьёт всех рядом
    const lasting = o.k === 'shield' || (o.k === 'line' && !o.fall);
    if (lasting && o.mods.length) {
      o.auraT -= DT;
      if (o.auraT <= 0 && touches(e, o.pts, 70)) {
        o.auraT = 1;
        if (hit(S, e, own, { dmg: 3, kx: Math.sign(e.x - o.cx) * 200, stun: 0.2, spell: o.mods[0], mods: o.mods, aura: true })) S.ev.push({ k: 'zap', x: o.cx, y: o.cy, tx: e.x, ty: e.y - 70 });
      }
    }
    // железная дуга это стена: сквозь неё не пройти
    if (o.k === 'shield' && o.hero === 'smith') {
      const ys = o.pts.map((p) => p[1]), h = HEROES[e.hero];
      if (Math.max(...ys) > e.y - h.h && Math.min(...ys) < e.y && Math.max(...ys) - Math.min(...ys) > 70) {
        const side = o.side ??= e.x < o.cx ? -1 : 1;
        const lim = o.cx + side * (h.w / 2 + 14);
        if ((e.x - lim) * side < 0 && Math.abs(e.x - o.cx) < 60) { e.x = lim; if (e.vx * side < 0) e.vx = 0; }
        else o.side = e.x < o.cx ? -1 : 1;
      } else o.side = undefined;
    }
  }
  S.obj = S.obj.filter((o) => o.t < o.life && !(o.k === 'shield' && o.hp <= 0));
}

export function step(S, inputs) {
  S.t += DT; S.phaseT += DT;
  if (S.stop > 0) {
    S.stop -= DT;
    // в микропаузе удара бой замирает, но линия под пальцем не должна терять точки
    S.held = inputs.map((inp, i) => merge(S.held?.[i], inp));
    return;
  }
  if (S.held) { inputs = inputs.map((inp, i) => { const m = merge(S.held[i], inp); return { ...m, pen: inp.pen || m.pts.length > 0 }; }); S.held = null; }
  if (S.phase === 'intro') {
    if (S.phaseT > 1.5) { S.phase = 'fight'; S.ev.push({ k: 'go' }); }
    inputs = [noInput(), noInput()];
  }
  if (S.phase === 'end') inputs = [noInput(), noInput()];
  S.f.forEach((f, i) => {
    let inp = inputs[i];
    if (f.blockPen) { if (inp.pen) inp = { ...inp, pen: false, pts: [] }; else f.blockPen = false; }
    if (f.hurt > 0 && inp.pen) f.blockPen = true; // сбили рисунок: надо начать заново
    moveFighter(S, f, inp);
  });
  separate(S);
  if (S.phase === 'fight') { S.f.forEach((f) => resolvePunch(S, f)); }
  updateObjects(S);

  if (S.phase === 'fight') {
    S.time = Math.max(0, S.time - DT);
    const [a, b] = S.f;
    if (a.hp <= 0 || b.hp <= 0 || S.time <= 0) {
      const ra = a.hp / HEROES[a.hero].hp, rb = b.hp / HEROES[b.hero].hp;
      S.winner = Math.abs(ra - rb) < 1e-6 ? -1 : ra > rb ? 0 : 1;
      if (S.winner >= 0) S.wins[S.winner]++;
      S.phase = 'end'; S.phaseT = 0; S.obj = S.obj.filter((o) => o.k === 'shield' || (o.k === 'line' && !o.fall));
      S.ev.push({ k: 'ko', winner: S.winner, time: S.time <= 0 });
    }
  } else if (S.phase === 'end' && S.phaseT > 2.6) {
    if (Math.max(...S.wins) >= 2) { S.phase = 'over'; S.ev.push({ k: 'over', winner: S.winner }); }
    else startRound(S);
  }
}

function merge(a, b) {
  if (!a) return b;
  const o = { ...b, pts: [...a.pts, ...b.pts] };
  for (const k of ['jump', 'punch', 'dash', 'rune']) o[k] = a[k] || b[k];
  return o;
}
