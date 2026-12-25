/* A shift against the clock: follow dispatch, fix faults, earn margin. Also runs the guided exercises. */
(function (root) {
'use strict';
const D = DATA, cl = CC.cl; const LEN = 3 * 3600;
const POOL = ['cwp', 'fwp', 'filter', 'humm', 'burner', 'fans', 'vacuum', 'gasP', 'hpbp', 'bearing', 'ipv', 'h2leak', 'spray'];
class Game {
  constructor(p, rnd) { this.p = p; this.rnd = rnd || Math.random; this.on = true; this.t = 0; this.dev = 0; this.pen = 0; this.fix = 0; this.trips = 0; this.orders = []; let t = 0, last = 0; const L = [300, 340, 380, 320, 260, 240, 360, 280]; while (t < LEN) { let v; do v = L[Math.floor(this.rnd() * L.length)]; while (v === last); this.orders.push([t, v]); last = v; t += 1500 + this.rnd() * 900; } this.orders[0][1] = 280; const P = POOL.slice(); this.ev = [900, 3000, 5400, 7800, 9300].map(a => [a + this.rnd() * 700, P.splice(Math.floor(this.rnd() * P.length), 1)[0]]); this.m0 = p.s.rev - p.s.cost; this.was = false; this.i = -1; this.say = []; }
  order() { let v = this.orders[0]; for (const o of this.orders) if (o[0] <= this.t) v = o; return v; }
  next() { return this.orders.find(o => o[0] > this.t); }
  /* returns messages */
  tick(dt) { const p = this.p, out = []; if (!this.on) return out; this.t += dt; const o = this.order(), i = this.orders.indexOf(o); if (i !== this.i) { this.i = i; this.since = this.t; out.push(['order', `Dispatch: ${o[1]} MW`]); } const left = this.t - (this.since || 0), prev = this.orders[i - 1], from = prev ? prev[1] : 240, need = Math.abs(o[1] - from) / 14 * 60 + 60, e = Math.abs(p.o.net - o[1]); this.grace = Math.max(0, need - left); if (left > need && e > o[1] * 0.03) { this.pen += (e - o[1] * 0.03) * dt / 3600 * p.o.price * 0.6; this.dev += dt; } if (p.o.NOx > 25 && p.s.brk && p.o.gtLoad > 0.5) this.pen += 40 * dt; if (p.o.CO > 100 && p.s.brk) this.pen += 25 * dt;
    const tr = p.p.gt || p.p.st || p.p.gen; if (tr && !this.was) { this.trips++; this.pen += p.p.gt ? 900000 : 300000; out.push(['trip', 'Trip. The grid operator fines you.']); } this.was = tr; while (this.ev.length && this.ev[0][0] < this.t) { const k = this.ev.shift()[1]; if (p.s.brk && !p.faults[k]) { p.setFault(k, true); out.push(['fault', CC.FAULTS[k][0]]); } } if (this.t >= LEN) { this.on = false; out.push(['end', '']); } return out; }
  margin() { return this.p.s.rev - this.p.s.cost - this.m0; }
  score() { return this.margin() - this.pen + this.fix * 40000; }
  result() { const s = this.score() / 1e6, h = cl(this.t / LEN, 0.05, 1), g = s / h; const r = this.trips === 0 && g > 1.5 ? 'A' : g > 1.0 ? 'B' : g > 0.4 ? 'C' : g > -0.5 ? 'D' : 'E'; return { s, r, bonus: { A: 40, B: 25, C: 10, D: 0, E: 0 }[r] }; }
}
class Coach { constructor(p, x) { this.p = p; this.x = x; this.i = 0; this.done = false; this.t0 = p.s.t; } step() { return this.x.st[this.i]; } next() { this.i++; if (this.i >= this.x.st.length) this.done = true; } tick() { if (this.done) return false; const s = this.step(); if (s.ok && s.ok(this.p)) { this.next(); return true; } return false; } }
/* ready-made state: full speed, not excited */
function fsnl(p) { p.load('hot'); p.quiet = false; p.startSeq(); let n = 0; while (p.s.gtState !== 'fsnl' && n++ < 24000) p.step(0.1); p.seq.on = false; p.seqCap = null; p.excite(false); p.c.autoSync = false; p.c.loadSet = 60; p.log = []; p.alarms = []; p.evt('Loaded: full speed, no load'); return p; }
root.Game = Game; root.Coach = Coach; root.fsnl = fsnl; root.SHIFT = LEN;
if (typeof module !== 'undefined') module.exports = { Game, Coach, fsnl, LEN };
})(typeof self !== 'undefined' ? self : globalThis);
