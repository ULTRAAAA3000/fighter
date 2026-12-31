import test from 'node:test';
import assert from 'node:assert/strict';
import { recognize } from '../public/recognize.js';
import { createMatch, step, noInput, W, GROUND } from '../public/sim.js';
import { createBot, shapePoints } from '../public/bot.js';

const rng = (s) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

test('фигуры узнаются при дрожащей руке, в обе стороны и любого размера', () => {
  const r = rng(7);
  for (const k of ['bolt', 'shield', 'trap', 'up', 'line']) {
    let ok = 0;
    for (let i = 0; i < 200; i++) if (recognize(shapePoints(k, 500, 400, i % 2 ? 1 : -1, 0.6 + r(), r)) === k) ok++;
    assert.ok(ok >= 194, `${k}: ${ok}/200`);
  }
});

test('незамкнутый круг, Z, молния сверху вниз, острая дуга', () => {
  const ring = (to) => Array.from({ length: 40 }, (_, i) => [300 + 70 * Math.cos(i / 39 * to), 300 + 55 * Math.sin(i / 39 * to)]);
  assert.equal(recognize(ring(5.4)), 'trap');
  assert.equal(recognize(ring(7.2)), 'trap');
  assert.equal(recognize(ring(3.1)), 'shield');
  assert.equal(recognize([[0, 0], [100, 0], [10, 90], [110, 90]]), 'bolt');
  assert.equal(recognize([[60, 0], [10, 90], [60, 85], [15, 190]]), 'bolt');
  assert.equal(recognize([[0, 0], [2, 1], [3, 3]]), null);
});

function fight(S, script, frames) {
  const ev = [];
  for (let i = 0; i < frames; i++) { step(S, script(S, i)); ev.push(...S.ev.splice(0)); }
  return ev;
}
const draw = (pts, from) => (S, i) => {
  const a = noInput();
  if (i >= from && i < from + pts.length) { a.pen = true; a.pts = [pts[i - from]]; }
  return [a, noInput()];
};

test('молния попадает, её руна остаётся у жертвы', () => {
  const S = createMatch('spark', 'smith');
  fight(S, () => [noInput(), noInput()], 100);
  const ev = fight(S, draw(shapePoints('bolt', 400, 520, 1, 1), 0), 130);
  assert.ok(ev.some((e) => e.k === 'steal' && e.t === 1 && e.rune === 'bolt'));
  assert.deepEqual(S.f[1].runes, ['bolt']);
});

test('руна вплетается в следующее заклинание и тратится', () => {
  const S = createMatch('spark', 'smith');
  fight(S, () => [noInput(), noInput()], 100);
  S.f[0].runes = ['line', 'bolt'];
  step(S, [{ ...noInput(), rune: true }, noInput()]);
  fight(S, draw(shapePoints('bolt', 400, 520, 1, 1), 0), 35);
  assert.equal(S.obj.filter((o) => o.k === 'bolt').length, 3);
  assert.deepEqual(S.f[0].runes, ['bolt']);
});

test('чужой рисунок можно перечеркнуть', () => {
  const S = createMatch('spark', 'spark');
  fight(S, () => [noInput(), noInput()], 100);
  const ev = fight(S, (_, i) => {
    const a = noInput(), b = noInput();
    a.pen = i < 40; if (a.pen) a.pts = [[560 + i * 4, 400]];
    if (i >= 20 && i < 30) { b.pen = true; b.pts = [[600, 340 + (i - 20) * 14]]; }
    return [a, b];
  }, 50);
  assert.ok(ev.some((e) => e.k === 'break' && e.crossed && e.o === 0));
  assert.ok(!ev.some((e) => e.k === 'cast' && e.o === 0));
});

test('матчи ботов заканчиваются, никто не вылетает с арены', () => {
  const wins = { spark: 0, smith: 0 }; const casts = {}; let time = 0;
  for (let n = 0; n < 40; n++) {
    const r = rng(n + 1), swap = n % 2;
    const S = createMatch(...(swap ? ['smith', 'spark'] : ['spark', 'smith']));
    const b0 = createBot('normal', r), b1 = createBot('normal', r);
    let i = 0;
    for (; i < 60 * 400 && S.phase !== 'over'; i++) {
      step(S, [b0(S, 0), b1(S, 1)]);
      for (const e of S.ev.splice(0)) if (e.k === 'cast') casts[e.shape] = (casts[e.shape] || 0) + 1;
      for (const f of S.f) assert.ok(Number.isFinite(f.x + f.y + f.vx + f.vy) && f.x >= 0 && f.x <= W && f.y <= GROUND);
    }
    assert.equal(S.phase, 'over');
    time += i / 60 / S.round;
    wins[S.heroes[S.winner]]++;
  }
  console.log(wins, casts, 'секунд на раунд', (time / 40).toFixed(1));
  assert.ok(Math.min(wins.spark, wins.smith) >= 10, 'герои слишком неравны');
});
