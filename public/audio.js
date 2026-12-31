// Звуки синтезируются на лету, файлов нет.
let ac, out, noise, spray;
export let muted = false;
export function unlock() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : .35; out.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(); spray = ac.createGain();
  src.buffer = noise; src.loop = true; f.type = 'highpass'; f.frequency.value = 3800; spray.gain.value = 0;
  src.connect(f).connect(spray).connect(out); src.start();
}
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : .35; }
export function spraying(on) { if (ac) spray.gain.setTargetAtTime(on ? .22 : 0, ac.currentTime, .02); }
function tone(type, a, b, len, v = .4, at = 0) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function burst(freq, len, v = .5) {
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .5, len);
}
export function sound(e) {
  if (!ac || muted) return;
  switch (e.k) {
    case 'swing': burst(900, .08, .2); break;
    case 'hit': burst(e.dmg > 10 ? 1400 : 2200, .16, .9); tone('sine', e.dmg > 10 ? 150 : 220, 45, .18, .7); break;
    case 'steal': tone('triangle', 520, 1040, .12, .3, .08); tone('triangle', 780, 1560, .14, .3, .18); break;
    case 'cast': if (e.shape === 'bolt') tone('sawtooth', 200, 1500, .28, .16); else tone('triangle', 300, 620, .2, .3); break;
    case 'block': tone('square', 900, 420, .12, .18); break;
    case 'break': burst(5000, .2, .5); tone('sawtooth', 600, 90, .22, .2); break;
    case 'fizzle': tone('triangle', 260, 120, .18, .25); break;
    case 'arm': tone('triangle', 660, 880, .09, .3); break;
    case 'dash': burst(2600, .14, .3); break;
    case 'jump': tone('sine', 240, 460, .11, .2); break;
    case 'geyser': case 'slam': burst(700, .35, .9); tone('sine', 110, 40, .3, .7); break;
    case 'snap': tone('square', 1300, 200, .1, .25); break;
    case 'go': tone('square', 523, 523, .12, .16); tone('square', 784, 784, .25, .16, .13); break;
    case 'ko': burst(500, .7, 1); tone('sawtooth', 220, 40, .8, .35); break;
  }
}
