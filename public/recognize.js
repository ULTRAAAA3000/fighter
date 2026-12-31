// Распознаёт нарисованную фигуру. Возвращает bolt | shield | trap | up | line | null.

export function pathLength(p) {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return l;
}

export function resample(p, n) {
  const total = pathLength(p);
  if (p.length < 2 || total === 0) return p.map((q) => [...q]);
  const step = total / (n - 1);
  const out = [[...p[0]]];
  let walked = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i];
    const d = Math.hypot(bx - ax, by - ay);
    while (d > 0 && out.length < n && walked + d >= step * out.length - 1e-6) {
      const k = (step * out.length - walked) / d;
      out.push([ax + (bx - ax) * k, ay + (by - ay) * k]);
    }
    walked += d;
  }
  return out;
}

// Рамер-Дуглас-Пекер: оставляет только настоящие изломы, дрожание руки пропадает.
function simplify(p, eps) {
  if (p.length < 3) return p;
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1];
  const len = Math.hypot(bx - ax, by - ay);
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i];
    const d = len < 1e-6 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len;
    if (d > far) { far = d; at = i; }
  }
  if (far <= eps) return [p[0], p[p.length - 1]];
  return [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)];
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function recognize(raw) {
  const len = pathLength(raw);
  if (raw.length < 3 || len < 70) return null;
  const p = resample(raw, 48);
  const a = p[0], b = p[p.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const chord = Math.hypot(dx, dy);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));

  const s = simplify(p, diag * 0.075);
  let turn = 0, flips = 0, last = 0;
  for (let i = 1; i < s.length - 1; i++) {
    const t = wrap(
      Math.atan2(s[i + 1][1] - s[i][1], s[i + 1][0] - s[i][0]) -
      Math.atan2(s[i][1] - s[i - 1][1], s[i][0] - s[i - 1][0]));
    turn += t;
    if (Math.abs(t) > 0.6) {
      if (last && Math.sign(t) !== last) flips++;
      last = Math.sign(t);
    }
  }
  if (flips >= 1 && Math.abs(turn) < 3.4) return 'bolt';
  if (chord / len > 0.93) return Math.abs(dy) > Math.abs(dx) * 1.2 ? 'up' : 'line';
  if (chord < len * 0.27 && Math.abs(turn) > 2.8) return 'trap';
  return flips >= 2 ? 'bolt' : 'shield';
}
