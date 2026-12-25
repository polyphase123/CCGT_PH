/* Physics of one single-shaft combined-cycle unit of the Siemens GUD 1S.84.3A type, as built at Santa Rita.
   Gas turbine, three-pressure reheat HRSG, steam turbine with clutch, condenser, seawater cooling, generator, grid,
   controls, protection, start sequencer, faults and market. SI units; pressures in bar, temperatures in degC, flows in kg/s, power in MW.
   A training model: lumped, tuned to published figures, not a design tool. */
(function (root) {
'use strict';
const cl = (x, a, b) => x < a ? a : x > b ? b : x, lag = (x, t, tau, dt) => x + (t - x) * (1 - Math.exp(-dt / tau)), K0 = 273.15;
const mv = (x, t, r) => x < t ? Math.min(t, x + r) : Math.max(t, x - r);

/* ---------- steam: IAPWS-IF97 saturation line, fitted enthalpies ---------- */
const N4 = [0, 1167.0521452767, -724213.16703206, -17.073846940092, 12020.82470247, -3232555.0322333, 14.91510861353, -4823.2657361591, 405113.40542057, -0.23855557567849, 650.17534844798];
const psat = t => { const T = cl(t, 1, 373) + K0, v = T + N4[9] / (T - N4[10]), A = v * v + N4[1] * v + N4[2], B = N4[3] * v * v + N4[4] * v + N4[5], C = N4[6] * v * v + N4[7] * v + N4[8]; return Math.pow(2 * C / (-B + Math.sqrt(B * B - 4 * A * C)), 4) * 10; };
const tsat = p => { const b = Math.pow(cl(p, 0.007, 219) / 10, 0.25), E = b * b + N4[3] * b + N4[6], F = N4[1] * b * b + N4[4] * b + N4[7], G = N4[2] * b * b + N4[5] * b + N4[8], D = 2 * G / (-F - Math.sqrt(F * F - 4 * E * G)); return (N4[10] + D - Math.sqrt((N4[10] + D) ** 2 - 4 * (N4[9] + N4[10] * D))) / 2 - K0; };
const hf = t => { t = cl(t, 0, 365); return 4.19 * t + 0.00000245 * Math.pow(Math.max(0, t - 60), 3.25); };
const hs = (p, t) => { const r = 858 / (t + K0); return 2480.5 + 1.93 * t + 0.00019 * t * t - p * 0.85 * Math.pow(r, 2.8) * (1 + p / 160 * (Math.pow(r, 4) - 1) * 0.21); };
const wetBulb = (t, rh) => t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh) - Math.atan(rh - 1.676331) + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) - 4.686035;

/* ---------- constants ---------- */
/* F: size of this unit against the first version of the model, a 400 MW class unit. Flows, heat contents and valve sizes scale with it */
const F0 = 0.8, KH = 0.488 * F0 * 1.05;
const K = { rpm: 3600, W0: 536, PR0: 16.6, LHV: 49000, TAT0: 567, Pgt: 196, etaC: 0.9, etaT: 0.9025, J1: 21500, J2: 6800, Th0: 540, S: 345, kV: 16.5, grid: 230, Xd: 1.75, Xt: 0.14, SFC: 9, purge: 780, ign: 800, sfcOff: 2350, minLoad: 0.5, Tret: 25 };
const T30 = 1512, W30 = 526; // reference turbine inlet state

/* ---------- protection: every trip with its channel, limit and delay ---------- */
const PF = {
  gtOver: { name: 'GT overspeed', act: 'GT', u: 'rpm', v: p => p.s.n, hi: 3960, d: 0 },
  flame: { name: 'Flame lost', act: 'GT', u: '', v: p => p.s.fuelOn && !p.s.flame ? 1 : 0, hi: 0.5, d: 1.5 },
  tat: { name: 'Exhaust temperature high', act: 'GT', u: '°C', v: p => p.s.TAT, hi: 605, d: 0.5 },
  spread: { name: 'Exhaust temperature spread', act: 'GT', u: 'K', v: p => p.o.spread, hi: 70, d: 3 },
  vib: { name: 'GT bearing vibration', act: 'GT', u: 'mm/s', v: p => p.s.vib, hi: 14.7, d: 1 },
  brg: { name: 'Bearing metal temperature', act: 'GT', u: '°C', v: p => p.s.brg, hi: 120, d: 2 },
  lube: { name: 'Lube oil pressure low', act: 'GT', u: 'bar', v: p => p.s.lube, lo: 1.1, d: 1, when: p => p.s.n > 200 },
  gas: { name: 'Fuel gas pressure low', act: 'GT', u: 'bar', v: p => p.s.pGas, lo: 25, d: 2, when: p => p.s.fuelOn },
  surge: { name: 'Compressor surge', act: 'GT', u: '%', v: p => p.o.surgeM, lo: 2, d: 0.6, when: p => p.s.n > 3000 && p.s.fuelOn },
  hum: { name: 'Combustion dynamics', act: 'GT', u: 'mbar', v: p => p.s.hum, hi: 60, d: 4 },
  fire: { name: 'Fire or gas in the enclosure', act: 'GT', u: '', v: p => p.s.fireDet, hi: 0.5, d: 1 },
  hpInv: { name: 'HP evaporator water low', act: 'GT', u: '%', v: p => p.s.lHP, lo: 12, d: 8, when: p => p.s.fuelOn },
  ipLo: { name: 'IP drum level low', act: 'GT', u: '%', v: p => p.s.lIP, lo: 12, d: 6, when: p => p.s.fuelOn },
  lpLo: { name: 'LP drum level low', act: 'GT', u: '%', v: p => p.s.lLP, lo: 12, d: 6, when: p => p.s.fuelOn },
  hpP: { name: 'HP steam pressure high', act: 'GT', u: 'bar', v: p => p.s.pHP, hi: 150, d: 1 },
  condGT: { name: 'Condenser lost, bypass blocked', act: 'GT', u: 'bar', v: p => p.s.pC, hi: 0.6, d: 10, when: p => p.s.fuelOn && p.s.pHP > 60 },
  stOver: { name: 'ST overspeed', act: 'ST', u: 'rpm', v: p => p.s.ns, hi: 3960, d: 0 },
  vac: { name: 'Condenser pressure high', act: 'ST', u: 'bar', v: p => p.s.pC, hi: 0.3, d: 1, when: p => p.s.stOn },
  hpT: { name: 'HP steam temperature high', act: 'ST', u: '°C', v: p => p.s.Ths, hi: 568, d: 10, when: p => p.s.stOn },
  wet: { name: 'Steam too cold for the rotor', act: 'ST', u: 'K', v: p => p.s.Ths - tsat(p.s.pHP), lo: 12, d: 10, when: p => p.s.stOn },
  drHi: { name: 'Drum level high, water risk', act: 'ST', u: '%', v: p => Math.max(p.s.lIP, p.s.lLP), hi: 90, d: 5, when: p => p.s.stOn },
  axial: { name: 'ST rotor stress', act: 'ST', u: '%', v: p => Math.abs(p.o.stress), hi: 140, d: 20, when: p => p.s.stOn },
  gDiff: { name: 'Generator differential', act: 'GEN', u: 'A', v: p => p.faults.stator ? 900 : 0, hi: 300, d: 0 },
  gRev: { name: 'Reverse power', act: 'BRK', u: 'MW', v: p => p.s.brk ? p.o.Pe : 0, lo: -3, d: 4, when: p => p.s.brk },
  gField: { name: 'Loss of field', act: 'GEN', u: 'Mvar', v: p => p.s.brk ? p.s.Q : 0, lo: -150, d: 1.5, when: p => p.s.brk },
  gUf: { name: 'Underfrequency', act: 'BRK', u: 'Hz', v: p => p.s.n / 60, lo: 57.6, d: 5, when: p => p.s.brk },
  gOf: { name: 'Overfrequency', act: 'BRK', u: 'Hz', v: p => p.s.n / 60, hi: 62.4, d: 5, when: p => p.s.brk },
  gH2: { name: 'Hydrogen pressure low', act: 'GEN', u: 'bar', v: p => p.s.h2, lo: 2.5, d: 5, when: p => p.s.brk },
  gTemp: { name: 'Stator winding temperature', act: 'GEN', u: '°C', v: p => p.s.Tst, hi: 140, d: 10 },
  slip: { name: 'Pole slip', act: 'BRK', u: '°', v: p => p.s.brk ? p.s.delta : 0, hi: 125, d: 0.3 }
};
/* ---------- alarms ---------- */
const ALARMS = [
  ['gtt', 1, 'Gas turbine trip', p => p.p.gt], ['stt', 1, 'Steam turbine trip', p => p.p.st], ['gent', 1, 'Generator trip', p => p.p.gen],
  ['tatH', 1, 'Exhaust temperature high', p => p.s.TAT > 588], ['spr', 2, 'Exhaust temperature spread high', p => p.o.spread > 40], ['vibH', 2, 'GT vibration high', p => p.s.vib > 9.3], ['brgH', 2, 'Bearing temperature high', p => p.s.brg > 105],
  ['lubeL', 1, 'Lube oil pressure low', p => p.s.lube < 1.6 && p.s.n > 200], ['gasL', 1, 'Fuel gas pressure low', p => p.s.pGas < 29], ['supM', 1, 'Malampaya supply lost', p => p.faults.mala], ['supF', 1, 'LNG supply lost', p => p.faults.fsru], ['humH', 2, 'Combustion dynamics high', p => p.s.hum > 35], ['srg', 1, 'Surge margin low', p => p.o.surgeM < 7 && p.s.n > 3000 && p.s.fuelOn],
  ['filt', 3, 'Inlet filter pressure drop high', p => p.s.dpF > 14], ['igvF', 2, 'Guide vanes do not follow', p => p.faults.igv], ['lubeB', 2, 'Main lube oil pump off, standby running', p => p.faults.lubep], ['cwpF', 1, 'Cooling water pump tripped', p => p.faults.cwp], ['fanF', 2, 'Seawater intake screens blocked', p => p.faults.fans], ['airF', 2, 'Air in the condenser high', p => p.s.air > 0.3 && p.s.cwOn], ['foul', 3, 'Compressor fouled, wash advised', p => p.s.foul > 0.35], ['nox', 2, 'NOx above permit', p => p.o.NOx > 25 && p.s.brk && p.o.gtLoad > 0.5 && p.s.fuelOn], ['co', 3, 'CO high at low load', p => p.s.fuelOn && p.s.brk && p.o.CO > 100],
  ['hpL', 1, 'HP evaporator water low', p => p.s.lHP < 25], ['ipL', 1, 'IP drum level low', p => p.s.lIP < 28], ['ipH', 2, 'IP drum level high', p => p.s.lIP > 74], ['lpL', 1, 'LP drum level low', p => p.s.lLP < 28], ['lpH', 2, 'LP drum level high', p => p.s.lLP > 74],
  ['hpTh', 2, 'HP steam temperature high', p => p.s.Ths > 596], ['byp', 3, 'HP bypass open', p => p.s.bHP > 0.05], ['strs', 2, 'ST rotor stress high', p => Math.abs(p.o.stress) > 100 && p.s.stOn], ['clu', 3, 'ST clutch disengaged on load', p => p.s.brk && !p.s.clutch && p.o.gtLoad > 0.6],
  ['vacL', 2, 'Condenser pressure high', p => p.s.pC > 0.16 && p.s.cwOn], ['cw', 1, 'Cooling water flow low', p => p.o.Wcw < 3000 && p.s.fuelOn], ['fwp', 2, 'Feed pump tripped', p => p.faults.fwp], ['tube', 2, 'HRSG water loss, tube leak suspected', p => p.s.leak > 1], ['dem', 3, 'Demineralised water tank low', p => p.s.demi < 30], ['hot', 3, 'Hotwell level low', p => p.s.lHW < 30],
  ['h2p', 2, 'Hydrogen pressure low', p => p.s.h2 < 4.2], ['stat', 2, 'Stator temperature high', p => p.s.Tst > 120], ['volt', 2, 'Generator voltage out of range', p => p.s.brk && Math.abs(p.s.Vt - 1) > 0.05], ['und', 2, 'Under-excited, near the limit', p => p.s.brk && p.s.Q < -130],
  ['fLo', 2, 'Grid frequency low', p => p.s.f < 59.7], ['fHi', 2, 'Grid frequency high', p => p.s.f > 60.3], ['ufls', 1, 'Grid is shedding load', p => p.s.ufls > 0], ['isl', 1, 'Island operation', p => p.s.brk && !p.s.tie], ['tx', 2, 'Transformer oil temperature high', p => p.s.Ttx > 95],
  ['det', 1, 'Fire or gas detected', p => p.s.fireDet > 0.5], ['bat', 2, 'Station on emergency power', p => !p.s.ac]
].map(a => ({ id: a[0], pr: a[1], msg: a[2], f: a[3] }));

/* ---------- faults the instructor can start ---------- */
const FAULTS = {
  mala: ['Malampaya gas stops', 'Gas supply'], fsru: ['FSRU stops sending gas', 'Gas supply'],
  gasP: ['Gas supply pressure falls', 'Gas turbine'], flame: ['Flame out', 'Gas turbine'], filter: ['Inlet filters clog', 'Gas turbine'], fouling: ['Compressor fouling', 'Gas turbine'], igv: ['Inlet guide vanes stick', 'Gas turbine'], burner: ['Burner nozzle blocks', 'Gas turbine'], humm: ['Combustor humming', 'Gas turbine'], bearing: ['Bearing overheats', 'Gas turbine'], unbal: ['Rotor vibration', 'Gas turbine'], lubep: ['Main lube oil pump trips', 'Gas turbine'],
  fwp: ['Running feed pump trips', 'HRSG'], ipv: ['IP drum valve fails shut', 'HRSG'], lpv: ['LP drum valve fails open', 'HRSG'], leak: ['HRSG tube leak', 'HRSG'], spray: ['HP attemperator fails', 'HRSG'],
  hpbp: ['HP bypass sticks open', 'Steam turbine'], stv: ['ST control valve closes', 'Steam turbine'], cwp: ['One cooling water pump trips', 'Cooling'], vacuum: ['Air leaks into the condenser', 'Cooling'], fans: ['Seaweed blocks the intake screens', 'Cooling'],
  h2leak: ['Hydrogen leak', 'Electrical'], avr: ['AVR fails, field drops', 'Electrical'], stator: ['Stator earth fault', 'Electrical'], line: ['230 kV line trips', 'Electrical'], unitloss: ['Large Luzon plant trips', 'Electrical'], loadloss: ['Large Luzon load drops off', 'Electrical']
};
/* ---------- site emergencies ---------- */
const HAZ = {
  eq: { name: 'Earthquake', d: 70, lim: 'Gas turbine trips above 0.20 g' },
  ty: { name: 'Typhoon', d: 360, lim: 'Lines can flash over above 200 km/h' },
  gl: { name: 'Gas leak', d: 240, lim: 'Gas detection closes the emergency valve' },
  fi: { name: 'Transformer fire', d: 260, lim: 'Unit trips, deluge starts' },
  bo: { name: 'Luzon grid collapse', d: 300, lim: 'Unit must drop to its own load' }
};
/* synthetic day price, PhP per MWh */
const PRICE = [2900, 2700, 2600, 2550, 2600, 2900, 3400, 4200, 5200, 6100, 6900, 7300, 7000, 7400, 7900, 7600, 6900, 6500, 7600, 8300, 7400, 6000, 4600, 3500];
const priceAt = h => { h = ((h % 24) + 24) % 24; const i = Math.floor(h), f = h - i; return PRICE[i] * (1 - f) + PRICE[(i + 1) % 24] * f; };

class Plant {
  constructor(ic) { this.Ta = 30; this.RH = 78; this.Tsea = 29; this.pa = 1.009; this.load(ic || 'base'); }

  blank() {
    this.faults = {}; this.alarms = []; this.log = []; this.hist = []; this.histT = -99; this.first = null; this.hz = null; this.tim = {}; this.det = {};
    this.p = { gt: false, st: false, gen: false, why: '' };
    this.c = { unit: true, loadSet: 264, ramp: 12, droop: true, igvMan: null, stAuto: true, avr: true, vset: 1, qset: 0, autoSync: false, cwp: [true, true], vacp: [true, false], fwp: [true, false], fans: 4, tod: 14, sprayAuto: true, bypMan: null, gasPrice: 640, mix: 25, pMal: 600, pLng: 760, seqStop: false, purgeCredit: false, washing: 0, eva: false };
    this.s = { t: 0, n: 0, ns: 0, clutch: false, sfc: false, fuelOn: false, flame: false, mf: 0, igv: 0, PR: 1, TAT: this.Ta, T3: this.Ta, uL: 0, uT: 1, uN: 0, sp: 0, purge: 0, purged: false, gtState: 'off',
      vib: 0.5, brg: 45, lube: 2.4, pGas: 34, hum: 8, foul: 0.08, dpF: 6, fireDet: 0, esv: false, tcBias: 0,
      TsHP: 60, TsIP: 60, TsLP: 60, pHP: 1, pIP: 1, pLP: 1, lHP: 50, lIP: 50, lLP: 50, mIP: 50, mLP: 50, swIP: 0, Ths: 60, Trh: 60, TsLPs: 60, WfHP: 0, WfIP: 0, WfLP: 0, leak: 0, bHP: 0, bIP: 0, bLP: 0, fgT: 60, iIP: 0, iLP: 0, iHP: 0,
      stOn: false, stRoll: false, y: 0, Trot: 50, Tsurf: 50, Pst: 0, ssc: 0,
      cwOn: true, Tcw: 29.4, pC: 1, vacOn: false, air: 0, lHW: 55, demi: 90, gland: false,
      brk: false, field: false, Ef: 0, Vt: 0, Q: 0, delta: 0, ph: 0, h2: 5, Tst: 45, Ttx: 50, tie: true, ac: true, island: 14,
      f: 60, dist: 0, Rg: 0, PeF: 0, ufls: 0, E: 0, rev: 0, cost: 0, co2: 0, starts: 0, eoh: 12480, prod: 0 };
    this.o = { Pgt: 0, Pst: 0, Pe: 0, aux: 3, net: 0, W: 0, Wg: 0, eta: 0, etaGT: 0, spread: 4, surgeM: 30, NOx: 0, CO: 0, CO2: 0, gtLoad: 0, WHP: 0, WIP: 0, WLP: 0, WRH: 0, Wcw: 0, stress: 0, Qrej: 0, Tstack: this.Ta, Tg: [0, 0, 0, 0, 0], Pmax: 196, Pch: 0, Pih: 0, Pl: 0, price: 0, Thot: 35, Tfw: 60, Tcond: 40, WfHPs: 0, wL: 0, Wd: 0, WRHt: 0, WLPt0: 0, WHPt: 0, hCR: 3000, pX: 0.1, TxI: 60, Tm: 60, twb: 27, Pshaft: 0, fuelMW: 0, HR: 0, I: 0, premix: false, droopMW: 0, lim: 567, Ti: this.Ta, spH: 70, ThsSp: 540, spray: 0, supHP: 0, fw: 0, revH: 0, costH: 0, gkwh: 0, Q: [0, 0, 0, 0, 0, 0, 0] };
    this.seq = { on: false, dir: 1, i: 0, t: 0, hold: false }; this.quiet = false;
  }
  load(ic) {
    this.tied = false; this.seqCap = null;
    const T = [this.Ta, this.RH]; this.blank(); [this.Ta, this.RH] = T; const s = this.s, c = this.c, mk = (h, i, l, rot) => { s.TsHP = h; s.TsIP = i; s.TsLP = l; s.Ths = s.Trh = Math.max(h + 15, rot - 25); s.Trot = s.Tsurf = rot; };
    this.ic = ic; s.Vt = 0; s.mfT = 0;
    if (ic === 'cold') { mk(70, 62, 60, 60); c.cwp = [false, false]; c.vacp = [false, false]; c.fwp = [false, false]; s.pC = 1; c.loadSet = 264; }
    else if (ic === 'warm') { mk(tsat(12), tsat(4), tsat(1.6), 330); c.cwp = [false, false]; c.vacp = [false, false]; c.fwp = [false, false]; s.pC = 0.9; }
    else if (ic === 'hot') { mk(tsat(68), tsat(16), tsat(3.4), 475); s.vacOn = s.gland = true; s.pC = 0.09; }
    else { mk(tsat(105), tsat(26), tsat(4.3), 530); this.quiet = true; Object.assign(s, { n: 3600, ns: 3600, clutch: true, fuelOn: true, flame: true, esv: true, mf: 9, igv: 90, PR: 15, TAT: 565, Ths: 535, Trh: 535, stOn: true, y: 1, pC: 0.09, vacOn: true, gland: true, brk: true, field: true, Vt: 1, Ef: 1.9, gtState: 'run', uL: 0.85, Tst: 85, Ttx: 70, brg: 78, purged: true }); c.loadSet = ic === 'part' ? 165 : 300; c.loadSet = 300; s.sp = 300; for (let i = 0; i < 20000; i++) this.step(0.25); if (ic === 'part') { c.loadSet = 165; for (let i = 0; i < 20000; i++) this.step(0.25); } s.sp = Math.min(c.loadSet, this.o.Pe); }
    if (ic === 'base' || ic === 'part' || !ic) { c.loadSet = ic === 'part' ? 165 : 300; }
    this.quiet = false; s.t = 0; s.f = 60; s.dist = s.Rg = 0; s.PeF = this.o.Pe; this.log = []; this.alarms = []; this.hist = []; this.histT = -99; s.rev = s.cost = s.co2 = s.prod = 0; this.tim = {}; this.det = {}; this.first = null;
    if (!s.brk) { for (let i = 0; i < 40; i++) { this.quiet = true; this.step(0.05); } this.quiet = false; s.t = 0; this.log = []; this.alarms = []; this.hist = []; this.histT = -99; s.rev = s.cost = 0; }
    this.evt('Loaded: ' + ({ base: 'base load', part: 'minimum load, 165 MW', hot: 'stopped overnight, hot', warm: 'stopped over a weekend, warm', cold: 'stopped for a week, cold' }[ic] || ic)); return this;
  }
  snap() { return JSON.stringify({ s: this.s, c: this.c, p: this.p, f: this.faults, a: [this.Ta, this.RH, this.Tsea], q: this.seq, o: this.o }); }
  restore(j) { const d = JSON.parse(j), u = v => v === undefined ? undefined : v; this.blank(); Object.assign(this.s, d.s); Object.assign(this.c, d.c); Object.assign(this.p, d.p); Object.assign(this.o, d.o); this.faults = d.f; [this.Ta, this.RH] = d.a; this.Tsea = d.a[2] || 29; Object.assign(this.seq, d.q); this.histT = this.s.t - 99; this.tied = this.s.brk && this.live(); this.evt('Snapshot restored'); return u(this); }

  evt(m, k) { if (this.quiet) return; this.log.push({ t: this.s.t, m, k: k || 'info' }); if (this.log.length > 600) this.log.shift(); }
  act(m) { this.evt(m, 'op'); if (this.onact) this.onact(m); }

  /* ---------- operator commands. They return a reason when they refuse ---------- */
  startSeq() { const s = this.s; if (this.seq.on && this.seq.dir > 0) return 'The start sequence is already running.'; if (s.brk) return 'The unit is already on the grid.'; if (this.p.gt || this.p.gen) return 'Reset the trips first.'; if (s.n > 400 && !s.fuelOn) return 'Wait until the shaft slows below 400 rpm.'; this.seq = { on: true, dir: 1, i: 0, t: 0, hold: false }; this.c.seqStop = false; this.act('Automatic start selected'); return ''; }
  stopSeq() { const s = this.s; if (!s.fuelOn && !s.brk) return 'The unit is already stopped.'; this.seq = { on: true, dir: -1, i: 0, t: 0, hold: false }; this.act('Automatic stop selected'); return ''; }
  crank() { const s = this.s; if (this.p.gt) return 'Reset the gas turbine trip first.'; if (s.fuelOn) return 'The gas turbine is already fired.'; if (!s.ac) return 'No station power for the starter.'; if (s.lube < 1.5) return 'Lube oil pressure is too low.'; if (this.hz && this.hz.k === 'gl' && !this.hz.over) return 'Gas detected. Start blocked.'; s.sfc = true; s.gtState = 'crank'; s.purge = 0; s.purged = false; this.act('Static starter on, rolling to purge speed'); return ''; }
  ignite() { const s = this.s; if (s.fuelOn) return 'The flames are already lit.'; if (this.p.gt) return 'Reset the gas turbine trip first.'; if (!s.purged) return 'Purge is not complete. Gas could be trapped in the HRSG.'; if (s.n < 700) return 'Shaft speed is below 700 rpm.'; if (s.pGas < 27) return 'Fuel gas pressure is too low.'; if (s.lIP < 20 || s.lLP < 20 || s.lHP < 20) return 'Fill the HRSG first.'; s.esv = s.fuelOn = s.flame = true; s.gtState = 'accel'; s.mf = 0.25; s.uN = 0.02; s.uT = 0.05; this.nPrev = s.n; this.dnF = 0; s.starts++; this.act('Ignition, gas emergency stop valve open'); return ''; }
  excite(on) { const s = this.s; if (on && s.n < 3420) return 'Shaft speed is below 95 percent.'; if (on && (this.p.gen || this.faults.avr)) return 'Excitation is blocked.'; s.field = on; this.act('Excitation ' + (on ? 'on' : 'off')); return ''; }
  closeBrk(force) { const s = this.s; if (s.brk) return 'The breaker is already closed.'; if (this.p.gen) return 'Reset the generator lockout first.'; if (!s.field || s.Vt < 0.9) return 'Generator voltage is not ready.'; const df = s.n / 60 - this.fBus(), dv = s.Vt - this.vBus(), a = Math.abs(((s.ph + 180) % 360 + 360) % 360 - 180); if (!this.live()) { s.brk = true; this.act('Breaker closed on a dead bus'); return ''; } if (Math.abs(df) > 0.2 || Math.abs(dv) > 0.06 || a > 12) { if (!force) return `Sync check blocked: slip ${df.toFixed(2)} Hz, angle ${a.toFixed(0)}°, volts ${(dv * 100).toFixed(1)} %.`; s.vib += a / 8; } s.brk = true; s.sp = this.o.Pe = Math.max(8, this.o.Pshaft || 8); s.delta = 0; s.PeF = 0; this.act(`Breaker 52-G closed at ${a.toFixed(0)}°`); return ''; }
  openBrk() { const s = this.s; if (!s.brk) return 'The breaker is already open.'; s.brk = false; s.ph = 0; this.act('Breaker 52-G opened'); return ''; }
  rollST() { const s = this.s, r = this.stReady(); if (s.stOn) return 'The steam turbine is already running.'; if (this.p.st) return 'Reset the steam turbine trip first.'; if (r) return r; s.stOn = s.stRoll = true; this.act('Steam turbine rolling'); return ''; }
  stReady() { const s = this.s; if (!s.brk) return 'Put the gas turbine on the grid first.'; if (s.pC > 0.18) return 'Condenser vacuum is not ready.'; if (!s.gland) return 'Gland steam is off.'; if (s.pHP < 30) return `HP steam pressure is ${s.pHP.toFixed(0)} bar, needs 30.`; if (this.o.WHP < 13) return `HP steam flow is ${this.o.WHP.toFixed(0)} kg/s, needs 15.`; if (s.Ths < tsat(s.pHP) + 40) return 'HP steam needs 40 K of superheat.'; if (s.Ths < s.Trot - 60) return 'HP steam is colder than the rotor.'; return ''; }
  tripGT(why) { const s = this.s; if (this.p.gt) return; this.p.gt = true; if (!this.first) this.first = { t: s.t, why }; this.p.why = why; s.fuelOn = s.flame = s.esv = s.sfc = false; s.mf = 0; s.gtState = 'trip'; this.evt('Gas turbine trip: ' + why, 'trip'); this.seq.on = false; if (s.stOn && !this.p.st) this.tripST('Gas turbine trip'); }
  tripST(why) { const s = this.s; if (this.p.st) return; this.p.st = true; if (!this.first) this.first = { t: s.t, why }; s.stOn = s.stRoll = false; s.y = 0; if (s.clutch) { s.clutch = false; } this.evt('Steam turbine trip: ' + why, 'trip'); if (this.seq.on && this.seq.dir > 0) this.seq.hold = true; }
  tripGen(why) { const s = this.s; if (this.p.gen) return; this.p.gen = true; if (!this.first) this.first = { t: s.t, why }; s.brk = false; s.field = false; this.evt('Generator lockout: ' + why, 'trip'); this.tripGT('Generator lockout'); }
  reset() { const s = this.s, bad = Object.keys(PF).filter(k => this.hot(k) && !['lube', 'flame'].includes(k)); if (!this.p.gt && !this.p.st && !this.p.gen) return 'Nothing to reset.'; if (bad.length) return 'Still active: ' + PF[bad[0]].name.toLowerCase() + '.'; if (this.p.gen && this.faults.stator) return 'The stator fault must be repaired first.'; this.p.gt = this.p.st = this.p.gen = false; this.first = null; this.tim = {}; this.seq.hold = false; if (!s.fuelOn) s.gtState = s.n > 150 ? 'coast' : 'off'; this.act('Trips reset'); return ''; }
  wash() { const s = this.s; if (this.c.washing > 0) return 'A wash is already running.'; if (s.demi < 25) return 'Not enough demineralised water.'; this.c.washing = 600; this.act('Online compressor wash started'); return ''; }
  ackAll() { this.alarms.forEach(a => { a.ack = true; }); this.act('Alarms acknowledged'); }
  setFault(k, on) { if (!FAULTS[k]) return; if (on) this.faults[k] = this.s.t || 0.001; else delete this.faults[k]; this.evt((on ? 'Fault started: ' : 'Fault cleared: ') + FAULTS[k][0], 'fault'); if (on && k === 'unitloss') this.s.dist = -1100; if (on && k === 'loadloss') this.s.dist = 900; if (!on && (k === 'unitloss' || k === 'loadloss')) this.s.dist = 0; if (on && k === 'line') this.s.tie = false; if (!on && k === 'line') this.s.tie = true; if (on && k === 'fwp') { const i = this.c.fwp.indexOf(true); if (i >= 0) { this.c.fwp[i] = false; this.s.fwpBad = i; } } if (!on && k === 'fwp') this.s.fwpBad = null; if (on && k === 'cwp') { const i = this.c.cwp.indexOf(true); if (i >= 0) { this.c.cwp[i] = false; this.s.cwpBad = i; } else this.s.cwpBad = 0; } if (!on && k === 'cwp' && this.s.cwpBad >= 0) { this.c.cwp[this.s.cwpBad] = true; this.s.cwpBad = -1; } }
  clearFaults() { Object.keys(this.faults).forEach(k => this.setFault(k, false)); }
  startHaz(k, x) { if (this.hz && !this.hz.over) return 'A drill is already running.'; this.hz = { k, x, t: 0, over: false, ok: null, esd: false, log: [] }; this.evt(HAZ[k].name + ' drill started', 'fault'); return ''; }
  esd() { const s = this.s; s.esv = false; if (this.hz) this.hz.esd = true; this.act('Emergency gas shutdown'); if (s.fuelOn) this.tripGT('Emergency gas shutdown'); return ''; }

  live() { return this.s.tie && !(this.hz && this.hz.k === 'bo' && this.hz.dead); }
  fBus() { return this.live() ? this.s.f : 0; }
  vBus() { return this.live() ? 1 + Math.sin(this.s.t / 170) * 0.006 : 0; }
  hot(k) { const q = PF[k]; if (q.when && !q.when(this)) return false; const v = q.v(this); return q.hi !== undefined ? v > q.hi : v < q.lo; }

  /* ---------- one time step ---------- */
  step(dt) {
    const s = this.s, c = this.c, o = this.o, F = this.faults; s.t += dt; c.tod = (c.tod + dt / 3600) % 24;
    this.hazard(dt); this.grid(dt); if (this.seq.on && !this.quiet) this.sequence(dt);
    s.ac = this.live() || s.brk; const Tk = this.Ta + K0;
    /* ----- gas turbine ----- */
    const gs = o.supply = (F.mala ? 0 : 1 - c.mix / 100) + (F.fsru ? 0 : c.mix / 100), shortG = gs < 0.97 && s.mf > 0.2; s.pGas = lag(s.pGas, F.gasP || shortG ? 23 - (shortG ? 4 : 0) : 34, F.gasP ? 170 : shortG ? 420 / Math.max(0.25, 1 - gs) : 30, dt); const dirty = F.filter ? 26 : 6; s.dpF = lag(s.dpF, dirty * (0.35 + 0.65 * o.W / 490), 90, dt); s.foul = cl(s.foul + dt * (F.fouling ? 1 / 700 : 1 / 2.6e6), 0, F.fouling ? 0.9 : 0.6); if (c.washing > 0) { c.washing -= dt; s.foul = Math.max(0.04, s.foul - dt / 900); s.demi -= dt * 0.012; if (c.washing <= 0) this.evt('Compressor wash finished'); }
    const eva = c.eva && s.fuelOn ? (this.Ta - wetBulb(this.Ta, this.RH)) * 0.85 : 0, Ti = Tk - eva; o.Ti = Ti - K0; if (eva) s.demi -= dt * 0.0006 * eva;
    const x = s.n / K.rpm, G = 0.56 + 0.44 * Math.pow(s.igv / 100, 0.9), W = o.W = Math.max(0.01, K.W0 * (this.pa / 1.013) * (1 - s.dpF / 1000) * Math.pow(288.15 / Ti, 1.12) * G * Math.pow(x, 1.12) * (1 - 0.07 * s.foul)), Wg = o.Wg = W + s.mf;
    const T2 = Ti * (1 + (Math.pow(s.PR, 0.2857) - 1) / (K.etaC * (1 - 0.035 * s.foul))), Qf = s.flame ? s.mf * K.LHV * 0.985 : 0, T3 = T2 + Qf / (Wg * 1.2), phi = Wg * Math.sqrt(T3) / (W30 * Math.sqrt(T30)) * (1.013 / this.pa); s.PR = lag(s.PR, Math.sqrt(1 + (K.PR0 * K.PR0 - 1) * phi * phi), 0.4, dt); s.T3 = T3 - K0;
    const eT = K.etaT * (1 - 0.10 * Math.pow(cl(1 - s.PR / 15.8, 0, 1), 1.6)), T4 = T3 * (1 - eT * (1 - Math.pow(Math.max(1, s.PR * 0.945), -0.2425))), Pt = Wg * 1.2 * (T3 - T4) / 1000, Pc = W * 1.03 * (T2 - Ti) / 1000, Pl = (4.2 * x * x + 0.35 * x) * F0; const Pn = o.Pgtn = Pt - Pc - Pl;
    s.TAT = lag(s.TAT, s.n > 60 ? T4 - K0 + (s.flame ? 0 : 25 * Math.exp(-W / 32)) : this.Ta + 15, s.flame ? 1.6 : 12, dt); o.surgeM = cl(26 - Math.max(0, (s.PR / K.PR0) / (W / K.W0 * 1.0 + 0.001) - 0.98) * 60 - s.foul * 14 - s.dpF * 0.22, -5, 40);
    /* speed: starter, fuel, grid */
    s.sfc = s.sfc && s.n < K.sfcOff && s.ac; let Ps = 0; if (s.sfc) { const lim = s.gtState === 'crank' ? K.purge : K.sfcOff; Ps = cl((lim + 25 - s.n) / 40, 0, 1) * K.SFC * cl(0.06 + s.n / 2200, 0, 1); }
    if (s.gtState === 'crank') { if (s.n > K.purge - 30) { s.purge = Math.min(1, s.purge + dt / (c.purgeCredit ? 20 : 240)); if (s.purge >= 1 && !s.purged) { s.purged = true; this.evt('HRSG purge complete'); } } }
    /* fuel control: the lowest of start, load and temperature demand wins */
    const lim = K.TAT0 + 0.22 * (this.Ta - 15); o.lim = lim; if (F.flame && s.flame && s.t - F.flame > 1) { s.flame = false; }
    const Psp = this.setpoint(dt), Pnow = o.Pe; let mf = 0; const mx = 13.6;
    if (s.fuelOn) {
      const Tl = s.brk ? lim : 520; s.uT = cl(s.uT + (Tl - s.TAT) * 0.0016 * dt * 6, 0, 1.05); const uT = cl(s.uT + (Tl - s.TAT) * 0.004, 0, 1.05);
      let want; if (s.brk) { const e = cl((Psp - Pnow) / 240, -0.25, 0.25); s.uL = cl(s.uL + e * 0.10 * dt, 0.13, 1.05); want = s.uL + e * 0.28; if (!this.live()) { const en = (3600 - s.n) / 3600; s.uL = cl(s.uL + en * 1.2 * dt, 0.03, 1.05); want = s.uL + en * 5; } }
      else { const tgt = s.gtState === 'accel' ? 3600 : 3600 + (c.autoSync && s.field ? cl(this.syncTrim(), -14, 14) : 4), rate = s.gtState === 'accel' ? 11 + 7 * cl((s.n - 1200) / 1500, 0, 1) : 6, ew = cl((tgt - s.n) * 0.25, -rate, rate), dn = (s.n - (this.nPrev ?? s.n)) / dt; this.dnF = lag(this.dnF || 0, dn, 0.5, dt); s.uN = cl(s.uN + (ew - this.dnF) * 0.0011 * dt, 0.015, 0.42); want = s.uN + (ew - this.dnF) * 0.0022; s.uL = want; if (s.n > 3570 && s.gtState === 'accel') { s.gtState = 'fsnl'; this.evt('Full speed, no load'); } }
      const u = Math.min(want, uT); if (s.brk && uT < want) s.uL = Math.min(s.uL, uT + 0.01); if (want < uT) s.uT = Math.min(s.uT, want + 0.06); o.byTemp = s.brk && uT <= want + 1e-6; mf = cl(u * mx, (0.3 + 0.7 * x) * F0, mx) * cl((s.pGas - 18) / 9, 0, 1);
    } this.nPrev = s.n; s.mf = s.fuelOn ? lag(s.mf, mf, 0.35, dt) : 0; if (s.fuelOn && !s.flame && s.mf > 0) s.mf = Math.max(0, s.mf - dt * 3);
    /* guide vanes hold exhaust temperature at part load */
    if (!F.igv) { let t = s.igv; if (c.igvMan !== null && s.brk) t = c.igvMan; else if (s.brk && s.flame) t = s.igv + cl((s.TAT - (lim - 5)) * 0.7, -6, 6); else t = 0; s.igv = cl(mv(s.igv, t, (s.brk ? 3.2 : 8) * dt), 0, 100); }
    /* ----- HRSG, steam, condenser, generator ----- */
    this.hrsg(dt, Wg, T4 - K0); this.steam(dt); this.condenser(dt); this.electric(dt, Pn, Ps);
    /* ----- machine health ----- */
    const crit = 5.5 * Math.exp(-Math.pow((s.n - 1450) / 130, 2)) + 3.2 * Math.exp(-Math.pow((s.n - 2750) / 150, 2)); s.vib = lag(s.vib, 0.4 + 1.9 * x + crit * (s.n > 100 ? 1 : 0) + (F.unbal ? cl((s.t - F.unbal) / 14, 0, 16) * x : 0) + (F.humm ? 1.5 : 0), 2.5, dt); s.brg = lag(s.brg, 44 + 36 * x * x + (F.bearing ? cl((s.t - F.bearing) * 0.32, 0, 75) * x : 0) + (s.lube < 1.4 ? 60 * x : 0), 26, dt); s.lube = lag(s.lube, F.lubep ? (s.t - F.lubep < 5 ? 1.45 : 2.1) : 2.4, 1.2, dt); if (!s.ac) s.lube = lag(s.lube, 1.9, 2, dt);
    s.hum = lag(s.hum, (s.flame ? 9 + 10 * cl(o.gtLoad, 0, 1.1) : 0) + (F.humm ? cl((s.t - F.humm) / 4.2, 0, 62) * cl(o.gtLoad * 1.2, 0, 1) : 0), 3, dt); s.tcBias = lag(s.tcBias, F.burner ? 88 : 0, F.burner ? 190 : 50, dt); o.spread = (s.flame ? 9 + 9 * (1 - cl(o.gtLoad, 0, 1)) : 2) + s.tcBias * cl(o.gtLoad, 0.2, 1);
    this.balance(dt); this.protect(dt); if (s.t - this.histT >= 2) { this.histT = s.t; this.record(); }
  }

  /* MW target after ramp, droop and island control */
  setpoint(dt) {
    const s = this.s, c = this.c, o = this.o; if (!s.brk) return 0; const seqCap = this.seqCap === undefined || this.seqCap === null ? 1e9 : this.seqCap, want = Math.min(c.loadSet, seqCap); const r = c.ramp / 60 * dt; if (s.sp > o.Pe + 25) s.sp = Math.max(o.Pe + 25, s.sp - r * 4); s.sp = mv(s.sp, want, r); let d = 0; if (c.droop) { const e = s.n / 60 - 60, b = Math.abs(e) < 0.03 ? 0 : e - Math.sign(e) * 0.03; d = -b / 60 / 0.04 * 264; } o.droopMW = d; return Math.max(0, s.sp + d);
  }
  syncTrim() { const s = this.s, a = ((s.ph + 180) % 360 + 360) % 360 - 180, fb = this.fBus(); if (!fb) return 0; return (fb * 60 - 3600) + (Math.abs(a) < 8 ? 0.8 : 5); }

  hrsg(dt, Wg, Tex) {
    const s = this.s, o = this.o, F = this.faults, c = this.c, Cg = Wg * 1.105; // kW/K
    const pHP = s.pHP = Math.max(0.1, psat(Math.min(365, s.TsHP))), pIP = s.pIP = psat(s.TsIP), pLP = s.pLP = psat(s.TsLP), Tw = o.Tfw = lag(o.Tfw || 60, Math.min(s.TsLP - 5, o.Tcond + 105 * cl(Wg / 490, 0, 1)), 60, dt);
    /* superheater and reheater */
    const eHS = 0.955 - 0.03 * cl(o.WHP / 64, 0, 1.2), Tr = s.TsHP + eHS * (Tex - s.TsHP), rot = s.stOn ? Math.max(tsat(pHP) + 60, s.Trot + 105) : K.Th0; o.ThsSp = Math.min(K.Th0, s.stOn || !s.brk ? rot : Math.max(tsat(pHP) + 60, Math.min(K.Th0, s.Trot + 55))); const flow = cl(o.WHP / 6.4, 0, 1), Tt = F.spray ? Tr : Math.min(Tr, o.ThsSp); o.spray = Tr > Tt + 1 ? cl((Tr - Tt) / 90, 0, 1) : 0; if (flow > 0.05) { s.Ths = lag(s.Ths, Math.max(s.TsHP, Tt), 55 / flow, dt); s.Trh = lag(s.Trh, Math.max(s.TsIP, Math.min(Tr + 4, o.ThsSp + 1)), 55 / flow, dt); } else { s.Ths = lag(s.Ths, s.TsHP, 60000, dt); s.Trh = lag(s.Trh, s.TsIP, 60000, dt); } s.Ths = Math.max(s.Ths, s.TsHP);
    const hHP = hs(pHP, s.Ths), hgHP = hs(pHP, s.TsHP + 1), Qsh = o.WHP * Math.max(0, hHP - hgHP), hRc = o.hCR || 3000, Qrh = o.WRH * Math.max(0, hs(pIP, s.Trh) - hRc), Cgs = Math.max(Cg, 0.5); let Tg = Tex; const T0 = Tg; Tg = Math.max(s.TsHP - 40, Tg - (Qsh + Qrh) / Cgs); const T1 = Tg;
    const ev = (Ts, NT) => { const q = Cgs * (1 - Math.exp(-NT * Math.pow(526 / Math.max(Wg, 32), 0.2))) * (Tg - Ts); Tg -= q / Cgs; return Wg < 2 ? 0 : q; };
    const wetH = cl(s.lHP / 18, 0, 1), QHP = ev(s.TsHP, 2.6 * wetH), T2 = Tg, Qe2 = Math.min(o.WfHPs * Math.max(0, hf(s.TsHP - 12) - hf(s.TsIP)), 0.8 * Cgs * Math.max(0, Tg - s.TsIP)); Tg -= Qe2 / Cgs; const QIP = ev(s.TsIP, 1.0 * cl(s.lIP / 18, 0, 1)); const T3 = Tg, Qe1 = Math.min((o.WfHPs + s.WfIP) * Math.max(0, hf(s.TsIP - 6) - hf(s.TsLP)), 0.75 * Cgs * Math.max(0, Tg - s.TsLP)); Tg -= Qe1 / Cgs; const QLP = ev(s.TsLP, 1.1 * cl(s.lLP / 18, 0, 1)), T4 = Tg, Wc = s.WfHP + s.WfIP + s.WfLP, Qph = Math.min(Wc * 4.2 * Math.max(0, Tw - o.Tcond), 0.8 * Cgs * Math.max(0, Tg - o.Tcond)); Tg -= Qph / Cgs; o.Tstack = lag(o.Tstack, Math.max(this.Ta, Tg), 12, dt); o.Tg = [T0, T1, T2, T3, T4, Tg]; o.Q = [Qsh + Qrh, QHP, Qe2, QIP, Qe1, QLP, Qph].map(q => q / 1000);
    /* steam leaves through the turbine and the bypasses; pressure follows from the energy balance */
    const kT = 1.555, ht = Math.sqrt((s.Ths + K0) / 858), out = (p, kv, b, ps) => (p > ps ? p * (kv + b) : 0); const pIPd = pIP; let WHP = out(pHP, KH * Math.min(1, s.y), KH * 1.23 * s.bHP, pIPd + 1) / ht; if (pHP < 3) WHP *= cl((pHP - 1) / 2, 0, 1); WHP = Math.min(WHP, 104); o.WHPt = s.y > 0 ? WHP * 0.488 * s.y / (0.488 * s.y + 0.6 * s.bHP + 1e-9) : 0; o.WHP = WHP;
    const hrF = Math.sqrt((s.Trh + K0) / 858); const WRH = Math.min(136, F0 * out(pIP, 2.87 * Math.min(1, s.y * 1.3), 4.2 * s.bIP, 1.2) / hrF); o.WRH = WRH; o.WRHt = WRH * (2.87 * Math.min(1, s.y * 1.3)) / (2.87 * Math.min(1, s.y * 1.3) + 4.2 * s.bIP + 1e-9); const WLd = Math.min(40, out(pLP, 0, 0, 0)); o.WIPg = Math.max(0, QIP / 1750);
    const pX = o.pX = Math.max(s.pC, (o.WRHt + o.WLPt0) * 0.0433 / F0); o.WLP = o.WLPt0 + s.bLP * pLP * 5 * F0; o.WLPt0 = lag(o.WLPt0, s.stOn && s.clutch ? cl((pLP - pX) * 26 * F0, 0, 24) : 0, 6, dt);
    /* IP node: hot reheat takes cold reheat steam plus IP drum steam */
    const net = WHP - WRH, hLv = 2000; const dIP = (QIP - (Math.max(0, WRH - WHP)) * (2803 - hf(s.TsIP - 6)) + Math.max(0, net) * 900 - s.WfIP * 25) / (95000 * F0); s.TsIP = cl(s.TsIP + dIP * dt, 25, 285); o.WIP = Math.max(0, WRH - WHP);
    const hE = hf(s.TsHP - 12); s.TsHP = cl(s.TsHP + (QHP - WHP * (hgHP - hE)) / (260000 * F0) * dt, 25, 366); s.TsLP = cl(s.TsLP + (QLP - o.WLP * (2745 - hf(s.TsLP)) - s.WfLP * 20) / (110000 * F0) * dt, 25, 200);
    if (Wg < 60) { const q = dt / 3600; s.TsHP -= (s.TsHP - this.Ta) * 0.011 * q; s.TsIP -= (s.TsIP - this.Ta) * 0.012 * q; s.TsLP -= (s.TsLP - this.Ta) * 0.014 * q; }
    /* safety valves */
    if (pHP > 144) { s.TsHP -= dt * 0.15; o.srv = 1; } else o.srv = 0; if (pIP > 46) s.TsIP -= dt * 0.3; if (pLP > 9) s.TsLP -= dt * 0.2;
    /* feedwater */
    if (F.fwp) { const j = 1 - this.s.fwpBad; if (this.s.fwpBad !== null && !c.fwp[j] && s.t - F.fwp > 4 && !this.noStandby) { c.fwp[j] = true; this.evt('Standby feed pump started'); } } const fw = (c.fwp[0] || c.fwp[1]) && s.ac && s.lHW > 6 ? 1 : 0; o.fw = fw; s.leak = lag(s.leak, F.leak ? 7.2 : 0, 40, dt);
    const lc = (l, i, Wst, kp) => { s[i] = cl(s[i] + (50 - s[l]) * 0.0032 * dt, -9.6, 9.6); return Math.max(0, Wst + (50 - s[l]) * kp + s[i]); };
    let a = lc('lHP', 'iHP', WHP, 0.44), b = lc('lIP', 'iIP', o.WIP, 0.28), d = lc('lLP', 'iLP', o.WLP, 0.28); if (F.ipv) b = 0; if (F.lpv) d = 21; s.WfHP = lag(s.WfHP, cl(a, 0, 96) * fw, 3, dt); s.WfIP = lag(s.WfIP, cl(b, 0, 26) * fw, 3, dt); s.WfLP = lag(s.WfLP, cl(d, 0, 28) * (s.ac ? 1 : 0), 3, dt); o.WfHPs = s.WfHP;
    s.lHP = cl(s.lHP + (s.WfHP - WHP - s.leak) / (260 * F0) * dt + 0, 0, 100); s.mIP = cl(s.mIP + (s.WfIP - o.WIP) / (110 * F0) * dt, -20, 120); s.swIP = lag(s.swIP, cl(-dIP * 28, -14, 14), 7, dt); s.lIP = cl(s.mIP + s.swIP, 0, 100); s.mLP = cl(s.mLP + (s.WfLP - o.WLP) / (150 * F0) * dt, -20, 120); s.lLP = cl(s.mLP, 0, 100); s.demi = cl(s.demi - (s.leak + 0.35) / 9000 * dt * 1 + (s.demi < 90 && s.ac ? 0.0007 * dt : 0), 0, 100);
    o.supHP = s.lHP < 48 ? (48 - s.lHP) * 1.6 : 0;
  }

  steam(dt) {
    const s = this.s, o = this.o, c = this.c, F = this.faults, h1 = hs(s.pHP, s.Ths);
    /* valve positions: roll, then open as fast as rotor stress allows */
    const run = s.stOn && !this.p.st; if (run && s.stRoll) { const r = s.Trot > 400 ? 22 : s.Trot > 200 ? 12 : 7, near = s.ns > 1500 && s.ns < 1900 ? 1.6 : 1; s.ns = Math.min(s.n, s.ns + r * near * dt); s.y = 0.03; if (s.ns >= s.n - 2) { s.stRoll = false; s.clutch = true; this.evt('Clutch engaged, steam turbine on the shaft'); } }
    else if (run) { if (F.stv) s.y = Math.max(0.12, s.y - dt / 6); else { const k = cl((92 - Math.abs(o.stress)) / 30, 0, 1); const floor = s.pHP < 36 ? 0 : 1; if (!s.stopping) s.y = Math.min(1, s.y + dt * k * floor / 420); } }
    if (s.stopping && s.clutch) { s.y = Math.max(0.02, s.y - dt / 200); if (s.y <= 0.021) { s.stOn = false; s.clutch = false; s.y = 0; s.stopping = false; this.evt('Steam turbine off the shaft'); } }
    if (!run && !s.stopping) s.y = 0; if (s.clutch) s.ns = s.n; else if (!run) s.ns = Math.max(s.ns > 12 ? 0 : 6, s.ns - (1.6 + s.ns / 520) * dt); if (!run && s.ns < 6) s.ns = 6;
    const ex = (T, r, e) => 2.0 * (T + K0) * (1 - Math.pow(cl(r, 1e-4, 1), 0.2308)) * e, wH = o.WHPt || 0, wR = o.WRHt || 0, pX = o.pX || 0.1; const thr = 0.35 + 0.65 * s.y, dH = wH > 0.5 ? ex(s.Ths, (s.pIP * 1.07) / (s.pHP * thr), 0.875) : 0, dI = wR > 0.5 ? ex(s.Trh, pX / Math.max(pX, s.pIP * 0.95 * thr), 0.905) : 0, TxI = Math.max(60, s.Trh - dI / 2.08), wL = wR + (o.WLPt0 || 0), Tm = wL > 0.5 ? (TxI * wR + s.TsLP * 1.55 * (o.WLPt0 || 0)) / wL : 60, dL = wL > 1 ? ex(Tm, s.pC / Math.max(s.pC, pX), 0.915) : 0;
    o.TcrT = Math.max(s.TsIP, s.Ths - dH / 2.15); o.hCR = wH > 1 || s.bHP > 0.02 ? hs(s.pIP, s.bHP > s.y ? 350 : o.TcrT) : 3000; o.Pih = s.clutch ? Math.max(0, wR * dI / 1000) : 0; o.Pch = s.clutch ? Math.max(0, wH * dH / 1000) : 0; o.Pl = s.clutch ? Math.max(0, wL * dL / 1000) : 0; o.wL = wL; o.TxI = TxI; o.Tm = Tm;
    s.Pst = s.clutch ? (o.Pch + o.Pih + o.Pl) * 0.985 - 0.8 : 0; o.Pst = s.Pst;
    const wn = cl(wH / 59, 0, 1.2), Bi = wn / (wn + 0.42), Tm1 = s.stOn ? s.Ths - dH / 2.15 * 0.25 : s.Trot; s.Tsurf = lag(s.Tsurf, s.Trot + (Tm1 - s.Trot) * Bi, 40, dt); if (s.stOn && wn > 0) s.Trot += (s.Tsurf - s.Trot) * dt / 1500; else s.Trot -= (s.Trot - this.Ta) * dt / (3600 * 85); o.stress = (s.Tsurf - s.Trot) / 82 * 100;
    /* bypass stations hold pressure when the turbine cannot take the steam */
    const bl = s.pC > 0.45 || !s.cwOn, vm = c.bypMan; let spH = s.stOn && s.y > 0.6 ? 134 : s.brk ? cl(o.gtLoad * 104 + 24, 56, 120)   : 58; if (this.p.st || (this.seq.on && this.seq.dir < 0)) spH = Math.max(72, Math.min(132, s.spHold || 132)); o.spH = spH; let b = cl((s.pHP - spH) / 9, 0, 1); if (vm !== null) b = vm / 100; if (F.hpbp) b = 0.45; if (bl) b = 0; if (!s.fuelOn && s.pHP < 72) b = F.hpbp && !bl ? 0.45 : 0; s.bHP = mv(s.bHP, b, dt / 2.5);
    s.bIP = mv(s.bIP, bl ? 0 : cl((s.pIP - (s.y > 0.6 ? 37 : 15 + 10 * cl(o.gtLoad, 0, 1))) / 5, 0, 1), dt / 2.5); s.bLP = mv(s.bLP, bl ? 0 : cl((s.pLP - (s.clutch ? 6.2 : 4.6)) / 1.2, 0, 1), dt / 3);
  }

  condenser(dt) {
    const s = this.s, o = this.o, c = this.c, F = this.faults, _ = F.cwp && s.cwpBad >= 0 && (c.cwp[s.cwpBad] = false), np = c.cwp.filter(Boolean).length * (s.ac ? 1 : 0), W = o.Wcw = lag(o.Wcw, (np === 2 ? 4870 : np ? 3110 : 0) * Math.pow(cl(F.fans ? 0.55 : Math.min(4, c.fans), 0.4, 4) / 4, 0.45), 6, dt); s.cwOn = W > 1200;
    const wd = o.WHP * (s.bHP > 0.02 && !s.stOn ? 0 : 0), Wd = o.wL + Math.max(0, o.WRH - o.WRHt) * 1.25 + s.bLP * s.pLP * 5 * F0 + wd, hx = o.wL ? 2330 : 2550, Q = o.Qrej = (o.wL * 2150 + (Wd - o.wL) * hx) / 1000; o.Wd = Wd; const dT = W > 100 ? Q * 1000 / (W * 4.18) : 0; o.twb = this.Tsea; s.Tcw = lag(s.Tcw, this.Tsea + 0.4, 210, dt); o.Thot = s.Tcw + dT;
    s.vacOn = (c.vacp[0] || c.vacp[1]) && s.ac; if (!s.gland && s.vacOn) s.gland = s.pLP > 1.3 || s.vacOn; s.air = lag(s.air, F.vacuum ? (c.vacp[0] && c.vacp[1] ? 0.09 : 0.27) : c.vacp[1] && c.vacp[0] ? 0 : 0.004, F.vacuum ? 160 : 60, dt); const Tc = s.Tcw + dT + 3.2 + 0.0075 * Q; let tgt = s.cwOn ? psat(Tc) + s.air : Q > 3 ? 1.2 : 0.35; if (!s.vacOn) tgt = Math.max(tgt, 1.0); s.pC = lag(s.pC, tgt, s.pC > tgt ? (s.pC > 0.2 ? 95 : 25) : s.cwOn ? (s.vacOn ? 14 : 700) : 9, dt); o.Tcond = tsat(s.pC > 0.3 ? 0.08 : s.pC); s.lHW = cl(s.lHW + ((o.Wd - s.WfHP - s.WfIP - s.WfLP) / (900 * F0) + (s.demi > 5 ? (55 - s.lHW) * 0.02 : 0)) * dt, 0, 100);
  }

  /* sudden loss of the grid: fuel falls to no-load flow, steam goes to the bypass, the clutch lets the steam turbine go */
  reject() { const s = this.s; if (this.p.gt || !s.fuelOn) return; s.mf *= 0.55; s.uN = 0.13; s.uL = s.brk ? 0.17 : 0.13; s.uT = 0.3; this.nPrev = s.n; this.dnF = 0; s.gtState = 'fsnl'; if (s.stOn) { s.stOn = s.stRoll = s.clutch = false; s.y = 0; } s.sp = 0; this.evt('Load rejection, gas turbine held at full speed', 'trip'); if (this.seq.on) { this.seq.on = false; this.seqCap = null; } }
  electric(dt, Pn, Ps) {
    const tied = this.s.brk && this.live(); if (this.tied && !tied && this.o.Pe > 40 && !this.quiet) this.reject(); this.tied = tied;
    const s = this.s, o = this.o, c = this.c, F = this.faults, w = s.n * Math.PI / 30, run = s.n > 3300; const Ptot = Pn + (s.clutch ? s.Pst : 0); o.Pgt = Math.max(0, s.fuelOn ? Pn : 0); o.Pshaft = Ptot;
    if (s.field && F.avr) s.Ef = lag(s.Ef, 0.35, 4, dt); else if (s.field) { const V = s.Vt; if (s.brk && s.tie) { const e = c.vset - V; s.Ef = cl(s.Ef + e * 9 * dt, 0.3, 3.3); } else s.Ef = lag(s.Ef, c.vset * (s.brk ? 1.05 : 1), 1.2, dt); } else s.Ef = lag(s.Ef, 0, 1.5, dt);
    if (s.brk) {
      if (this.live()) { /* tied to the grid: speed follows frequency, power goes out */
        const n2 = lag(s.n, s.f * 60, 0.25, dt), acc = (n2 - s.n) / dt * Math.PI / 30; s.n = n2; o.Pe = Ptot * 0.989 - (K.J1 + (s.clutch ? K.J2 : 0)) * w * acc / 1e6; const V = this.vBus(), X = K.Xd + K.Xt, P = o.Pe / K.S, E = Math.max(0.05, s.Ef), sn = P * X / (E * V); if (sn > 1) s.delta = Math.min(180, s.delta + dt * 220); else s.delta = lag(s.delta, Math.asin(cl(sn, -1, 1)) * 57.296, 0.15, dt); const Qg = (E * V * Math.cos(s.delta / 57.296) - V * V) / X; s.Q = lag(s.Q, Qg * K.S, 0.2, dt); s.Vt = lag(s.Vt, V + s.Q / K.S * K.Xt, 0.15, dt); }
      else { const L = o.island = 9 + 5; const pe = Math.min(L, L * Math.pow(cl(s.n / 3600, 0, 1.2), 2)); o.Pe = pe; s.n = Math.max(0, s.n + (Ptot * 0.989 - pe) * 1e6 / ((K.J1 + (s.clutch ? K.J2 : 0)) * Math.max(w, 6)) * 30 / Math.PI * dt); s.Q = 4; s.delta = 3; s.Vt = lag(s.Vt, s.Ef / 1.05, 0.5, dt); }
    } else {
      o.Pe = 0; s.Q = 0; s.delta = 0; const drag = s.n > 3 && !s.fuelOn ? 0.012 * (s.n / 3600) + 0.002 : 0, P = Ptot + Ps - drag; const J = K.J1 + (s.clutch ? K.J2 : 0); s.n = Math.max(0, s.n + P * 1e6 / (J * Math.max(w, 9)) * 30 / Math.PI * dt); if (s.n < 125 && !s.sfc) s.n = lag(s.n, s.ac ? 120 : 0, 25, dt); s.Vt = lag(s.Vt, run ? s.Ef : s.Ef * s.n / 3600, 0.4, dt);
      const fb = this.fBus(); s.ph = fb ? ((s.ph + (s.n / 60 - fb) * 360 * dt) % 360 + 360) % 360 : 0; if (c.autoSync && s.field && !this.p.gen && fb && s.n > 3560) { const a = (s.ph + 180) % 360 - 180, df = s.n / 60 - fb; if (Math.abs(a) < 5 && Math.abs(df) < 0.12 && df > -0.02 && Math.abs(s.Vt - this.vBus()) < 0.03) this.closeBrk(); }
    }
    const I = Math.hypot(o.Pe, s.Q) / K.S; s.h2 = F.h2leak ? Math.max(0.5, s.h2 - dt / 110) : lag(s.h2, 5, 200, dt); s.Tst = lag(s.Tst, 42 + 58 * I * I * (5 / Math.max(1.2, s.h2)) ** 0.6 + (this.Ta - 30) * 0.5, 110, dt); s.Ttx = lag(s.Ttx, this.Ta + 14 + 34 * I * I, 500, dt); o.I = I * K.S / (Math.sqrt(3) * K.kV);
  }

  /* Luzon grid seen from the unit: one frequency, reserve, and load shedding */
  grid(dt) {
    const s = this.s, o = this.o, z = this.hz; if (z && z.k === 'bo' && z.dead) { s.f = 0; return; } if (s.f < 1) s.f = 60; const S = 12000, ours = this.live() && s.brk ? o.Pe : 0; s.PeF = lag(s.PeF, ours, 240, dt); const nz = 60 * Math.sin(s.t / 41) + 45 * Math.sin(s.t / 17.3 + 1) + 25 * Math.sin(s.t / 6.1 + 2), df = s.f - 60; s.dist = lag(s.dist, 0, 420, dt); s.Rg = lag(s.Rg, cl(-df * 1500, -900, 900), 7, dt); if (s.f < 59.2 && s.ufls < 1) { s.ufls = 1; this.evt('Grid shed load, stage 1', 'trip'); } if (s.f < 58.9 && s.ufls < 2) { s.ufls = 2; this.evt('Grid shed load, stage 2', 'trip'); } if (s.ufls && s.f > 59.9 && Math.abs(s.dist) < 250) { s.ufls = 0; this.evt('Grid load restored'); }
    const imb = (this.quiet ? 0 : nz) + s.dist + (ours - s.PeF) + s.Rg - df * 180 + s.ufls * 550; s.f = cl(s.f + imb / (2 * 4.6 * S / 60) * dt, 55, 63);
  }

  balance(dt) {
    const s = this.s, o = this.o, c = this.c, on = s.fuelOn ? 1 : 0; o.aux = !s.ac ? 0 : 0.95 + 0.85 * c.cwp.filter(Boolean).length + (this.faults.fans ? 0 : 0.18 * Math.min(4, c.fans)) + (o.fw ? 0.5 + 1.5 * Math.pow(o.WHP / 60, 1.3) : 0) + 0.3 * c.vacp.filter(Boolean).length + (s.sfc ? 7 : 0) + 0.4 * on; o.net = o.Pe - o.aux; o.fuelMW = s.mf * K.LHV / 1000; o.eta = o.fuelMW > 28 && o.net > 0 ? o.net / o.fuelMW * 100 : 0; o.etaGT = o.fuelMW > 28 ? o.Pgt / o.fuelMW * 100 : 0; o.HR = o.eta ? 360000 / o.eta : 0;
    const Tm = this.Ta - 15; o.Pmax = K.Pgt * (1 - 0.0062 * Tm); o.gtLoad = s.fuelOn ? o.Pgt / o.Pmax : 0; const g = o.gtLoad, pre = g > 0.45; o.premix = on && pre; o.NOx = on ? (pre ? 13 + 9 * Math.pow(g, 3) + (this.faults.burner ? 9 : 0) : 32 + 55 * Math.max(0, 0.45 - g)) : 0; o.CO = on ? (g > 0.5 ? 4 : 4 + 900 * Math.pow(Math.max(0, 0.5 - g), 1.6)) : 0; o.CO2 = s.mf * 2.69; o.gkwh = o.net > 5 ? o.CO2 * 3600 / o.net : 0;
    o.price = priceAt(c.tod) * (s.ufls ? 1.6 : 1) * (this.faults.unitloss ? 1.5 : 1); const hr = dt / 3600; o.revH = o.net * o.price; o.costH = s.mf * K.LHV / 1e6 * 3600 * c.gasPrice; if (!this.quiet) { s.prod += Math.max(0, o.Pe) * hr; s.rev += o.revH * hr; s.cost += o.costH * hr; s.co2 += o.CO2 * dt / 1000; if (on) s.eoh += hr; }
  }

  protect(dt) {
    const s = this.s; if (this.quiet) return; for (const k in PF) { const q = PF[k], h = this.hot(k); this.det[k] = h; if (h) { this.tim[k] = (this.tim[k] || 0) + dt; if (this.tim[k] > q.d) { if (q.act === 'GT') this.tripGT(q.name); else if (q.act === 'ST') { if (s.stOn) this.tripST(q.name); } else if (q.act === 'GEN') { if (!this.p.gen) this.tripGen(q.name); } else if (q.act === 'BRK' && s.brk) { s.brk = false; if (!this.first) this.first = { t: s.t, why: q.name }; this.evt('Breaker 52-G tripped: ' + q.name, 'trip'); s.sp = 0; } } } else this.tim[k] = 0; }
    if (this.p.gt && s.brk && !this.quiet && this.o.Pe < 1) { s.brk = false; this.evt('Breaker 52-G opened after trip'); } if (!s.fuelOn && (s.gtState === 'trip' || s.gtState === 'coast') && s.n < 150) s.gtState = this.p.gt ? 'trip' : 'off'; if (!s.fuelOn && s.n < 3000 && s.field) s.field = false;
    for (const a of ALARMS) { let on = false; try { on = !!a.f(this); } catch (_) {} const q = this.alarms.find(z => z.id === a.id); if (on && !q) { this.alarms.unshift({ id: a.id, pr: a.pr, msg: a.msg, t: s.t, on: true, ack: false }); this.evt(a.msg, 'alarm'); } else if (q) { if (on && !q.on) { q.on = true; q.ack = false; q.t = s.t; } else if (!on && q.on) { q.on = false; q.off = s.t; } } } this.alarms = this.alarms.filter(a => a.on || !a.ack && s.t - a.off < 900);
  }

  /* ---------- automatic start and stop ---------- */
  sequence(dt) {
    const s = this.s, c = this.c, q = this.seq, o = this.o; q.t += dt; if (q.hold) return; const L = q.dir > 0 ? START : STOP, st = L[q.i]; if (!st) { q.on = false; this.seqCap = null; this.evt(q.dir > 0 ? 'Start sequence complete' : 'Stop sequence complete'); return; } if (!st.run) { this.seqCap = null; } const r = st.go(this, q); q.msg = typeof r === 'string' ? r : ''; if (r === true) { this.evt((q.dir > 0 ? 'Start' : 'Stop') + ' step done: ' + st.n); q.i++; q.t = 0; q.did = false; }
  }

  /* ---------- drills ---------- */
  hazard(dt) {
    const z = this.hz, s = this.s; if (!z || z.over) return; z.t += dt; const say = m => { if (!z.log.includes(m)) { z.log.push(m); this.evt(m, 'fault'); } }; z.shake = 0; z.wind = 0; z.fire = 0; z.gas = 0;
    if (z.k === 'eq') { const e = Math.exp(-Math.pow((z.t - 14) / 9, 2)); z.shake = e * z.x; if (z.shake > 0.2 && !this.p.gt && s.n > 200) this.tripGT('Seismic switch, ' + z.shake.toFixed(2) + ' g'); s.vib += e * z.x * 20 * dt; if (z.x > 0.35 && z.t > 14) { s.tie = false; say('230 kV line lost in the shaking'); } }
    if (z.k === 'ty') { z.wind = z.x * Math.sin(cl(z.t / 360, 0, 1) * Math.PI) ** 0.7; if (z.wind > 200 && z.t > 90) { if (s.tie) say('230 kV line flashed over'); s.tie = false; } if (z.wind > 120) s.dpF = Math.max(s.dpF, 6 + (z.wind - 120) * 0.12); }
    if (z.k === 'gl') { z.gas = z.esd ? Math.max(0, (z.g0 || 0) * Math.exp(-(z.t - z.te) / 30)) : Math.min(60, z.t * z.x / 25); if (z.esd && !z.te) { z.te = z.t; z.g0 = z.gas; } if (!z.esd) { z.g0 = z.gas; if (z.gas > 20) { say('Gas detectors above 20 % LEL'); s.fireDet = 1; } if (z.gas > 40) { say('Emergency valve closed by gas detection'); this.esd(); } } }
    if (z.k === 'fi') { z.fire = cl(z.t / 12, 0, 1) * cl((230 - z.t) / 120, 0, 1); if (z.t > 6 && !this.p.gen) this.tripGen('Transformer fire, Buchholz relay'); if (z.t > 14) say('Deluge water running'); }
    if (z.k === 'bo') { if (z.t < 4) s.dist = -3600 * z.t / 4; else if (!z.dead && z.t < 240) { z.dead = true; s.dist = 0; say('Grid collapsed. Unit on its own load'); if (s.brk) { s.sp = 14; } } else if (z.dead && z.t > 240) { z.dead = false; s.f = 60; say('Grid voltage is back'); if (s.brk) { s.brk = false; this.evt('Breaker opened for resynchronising'); } } if (z.dead && s.brk) z.held = (z.held || 0) + dt; }
    if (z.t > HAZ[z.k].d) { z.over = true; s.fireDet = 0; s.tie = !this.faults.line; z.shake = z.wind = z.fire = z.gas = 0; if (z.k === 'bo') z.ok = (z.held || 0) > 150; this.evt(HAZ[z.k].name + ' drill ended'); }
  }
  record() { const s = this.s, o = this.o; this.hist.push({ t: s.t, mw: o.Pe, gt: o.Pgt, st: o.Pst, tat: s.TAT, igv: s.igv, mf: s.mf, n: s.n, ns: s.ns, hp: s.pHP, ip: s.pIP, lp: s.pLP, ths: s.Ths, rot: s.Trot, strs: o.stress, pc: s.pC * 1000, f: s.f, eta: o.eta, nox: o.NOx, co: o.CO, lh: s.lHP, li: s.lIP, ll: s.lLP, q: s.Q, vib: s.vib, stk: o.Tstack, sp: s.sp, pr: o.price, hr: o.HR }); if (this.hist.length > 5400) this.hist = this.hist.filter((_, i) => i % 2 === 0 || i > 3600); }
}

/* sequencer steps. go() returns true when done, a text while waiting */
const once = (q, f) => { if (!q.did) { q.did = true; f(); } };
/* a cold rotor holds the load back: it rises only while rotor stress is low */
const warmCap = (p, q) => { const d = cl(p.s.t - (q.tl || p.s.t), 0, 1); q.tl = p.s.t; q.cap = q.cap || (p.s.Trot > 200 ? 110 : 72); if (Math.abs(p.o.stress) < 78 && p.o.Pe > q.cap - 15) q.cap += 0.085 * d; p.seqCap = p.s.Trot > 400 ? 1e9 : q.cap; return ''; };
const START = [
  { n: 'Check permissives', go: p => p.p.gt || p.p.st || p.p.gen ? 'Reset the trips' : p.s.lube < 1.5 ? 'Waiting for lube oil' : p.s.pGas < 27 ? 'Waiting for gas pressure' : true },
  { n: 'Cooling water and vacuum', go: (p, q) => { once(q, () => { p.c.cwp = [true, true]; p.c.vacp = [true, true]; p.c.fans = 4; }); return p.s.pC < 0.16 ? true : 'Condenser pressure ' + p.s.pC.toFixed(2) + ' bar'; } },
  { n: 'Feedwater to the HRSG', go: (p, q) => { once(q, () => { if (!p.c.fwp.some(Boolean)) p.c.fwp = [true, false]; }); return q.t > 8 && p.s.lIP > 35 && p.s.lLP > 35 && p.s.lHP > 35 ? true : 'Filling the drums'; } },
  { n: 'Roll to purge speed', go: (p, q) => { if (!q.did) { const r = p.crank(); if (r) return r; q.did = true; } return p.s.n > K.purge - 30 ? true : p.s.n.toFixed(0) + ' rpm'; } },
  { n: 'Purge the HRSG', go: p => p.s.purged ? true : Math.round(p.s.purge * 100) + ' percent' },
  { n: 'Ignite and run up', go: (p, q) => { if (!q.did) { const r = p.ignite(); if (r) return r; p.s.sfc = true; q.did = true; } return p.s.gtState === 'fsnl' && Math.abs(p.s.n - 3600) < 20 ? true : p.s.n.toFixed(0) + ' rpm'; } },
  { n: 'Excite and synchronise', go: (p, q) => { once(q, () => { p.excite(true); p.c.autoSync = true; }); return p.s.brk ? true : 'Matching the grid'; } },
  { n: 'Raise steam at hold load', run: 1, go: (p, q) => { once(q, () => { p.c.autoSync = false; }); p.seqCap = p.s.Trot > 400 ? 110 : p.s.Trot > 200 ? 72 : 44; const r = p.stReady(); return r ? r : true; } },
  { n: 'Roll the steam turbine', run: 1, go: (p, q) => { if (!q.did) { const r = p.rollST(); if (r) return r; q.did = true; } return p.s.clutch ? true : p.s.ns.toFixed(0) + ' rpm'; } },
  { n: 'Load the steam turbine', run: 1, go: (p, q) => { warmCap(p, q); return p.s.y > 0.98 ? true : 'Valves ' + Math.round(p.s.y * 100) + ' %, rotor stress ' + Math.round(p.o.stress) + ' %'; } },
  { n: 'Rise to the load target', run: 1, go: (p, q) => warmCap(p, q) || p.o.Pe > Math.min(p.c.loadSet, (p.o.byTemp ? p.o.Pe : 1e9)) - 6 ? true : p.o.Pe.toFixed(0) + ' MW' }
];
const STOP = [
  { n: 'Lower the load', run: 1, go: p => { p.seqCap = 125; return p.o.Pe < 137 ? true : p.o.Pe.toFixed(0) + ' MW'; } },
  { n: 'Unload the steam turbine', run: 1, go: p => { p.seqCap = 110; if (p.s.stOn) p.s.stopping = true; p.s.spHold = Math.max(72, Math.min(132, p.s.spHold || p.s.pHP + 2)); return !p.s.stOn ? true : 'Valves ' + Math.round(p.s.y * 100) + ' %'; } },
  { n: 'Unload the gas turbine', run: 1, go: p => { p.seqCap = 12; return p.o.Pe < 20 ? true : p.o.Pe.toFixed(0) + ' MW'; } },
  { n: 'Open the generator breaker', go: p => { p.openBrk(); return true; } },
  { n: 'Shut off fuel and coast down', go: p => { const s = p.s; if (s.fuelOn) { s.fuelOn = s.flame = s.esv = false; s.mf = 0; s.gtState = 'coast'; s.field = false; p.act('Fuel off, shaft coasting down'); } return s.n < 150 ? true : s.n.toFixed(0) + ' rpm'; } },
  { n: 'Turning gear', go: p => { p.s.gtState = 'off'; p.s.spHold = null; p.seqCap = null; return true; } }
];
root.CC = { Plant, K, PF, ALARMS, FAULTS, HAZ, START, STOP, PRICE, priceAt, psat, tsat, hs, hf, wetBulb, cl };
if (typeof module !== 'undefined') module.exports = root.CC;
})(typeof self !== 'undefined' ? self : globalThis);
