/* Mid-merit natural gas auction: prices, caps and settlement, driven by the running plant.
   Sources: ERC Resolution No. 38 (rules) and No. 40 (GAT prices), series of 2026, published with DOE NGA Advisory No. 5;
   fuel cost caps from the draft in ERC Case No. 2026-025 RM, posted for comment on 11 December 2026. */
(function (root) {
'use strict';
const cl = (x, a, b) => x < a ? a : x > b ? b : x;
const LOT = { // GAT price in PhP/kWh without fuel; crf + om = gat
  l1: { n: 'Lot 1, existing CCGT', mw: 1400, gat: 6.7451, crf: 4.9793, om: 1.7658, cap: 7018, yr: 5, capex: '1,164.72', off: 1 }, l2: { n: 'Lot 2, existing CCGT', mw: 500, gat: 6.1977, crf: 4.5073, om: 1.6905, cap: 7018, yr: 15, capex: '1,729.43' }, nb: { n: 'New-build CCGT, Luzon', mw: 1000, gat: 7.1354, crf: 5.6981, om: 1.4373, cap: 6806, yr: 15, capex: '' } };
const GAT = [['Lot 1, existing CCGT', 'Luzon 1,400', 4.9793, 1.7658, 6.7451], ['Lot 2, existing CCGT', 'Luzon 500', 4.5073, 1.6905, 6.1977], ['New CCGT', 'Luzon 1,000', 5.6981, 1.4373, 7.1354], ['New CCGT', 'Visayas 440', 5.8017, 1.4373, 7.2390], ['New CCGT', 'Visayas 500', 5.7797, 1.4373, 7.2171], ['New OCGT', 'Luzon 1,000', 3.3821, 1.1971, 4.5792], ['New OCGT', 'Visayas 440', 3.4801, 1.1971, 4.6772], ['New OCGT', 'Visayas 500', 3.4592, 1.1971, 4.6562], ['New engine', 'Luzon 1,000', 4.8618, 1.7355, 6.5973], ['New engine', 'Visayas 440', 4.9541, 1.7355, 6.6896], ['New engine', 'Visayas 500', 4.9346, 1.7355, 6.6701]];
const CAP = { regas: 1.0, pipe: 0.25, stor: 0.3 }, FX = 63.5007, VAT = 0.12, HL = 1.109, BTU = 0.947817, GJ = 1.055056;
const ASM = [['Net capacity factor', '55.24 %', '14 hours a day, less outages and derating'], ['Recovery period', '5 years', 'Lot 2: 15 years'], ['Project cost', 'US$1,164.72 per kW', 'Lot 2: US$1,729.43 per kW'], ['Fixed O&M', 'US$69.00 per kW-year', ''], ['Variable O&M', 'PhP 0.5100 per kWh', 'Without fuel'], ['G&A', '6 % of O&M', ''], ['O&M escalation', '3 % a year', 'From 2028 prices'], ['Output degradation', '0.5 % a year', ''], ['Salvage value', '5 % of project cost', ''], ['Debt to equity', '50 : 50', ''], ['Cost of debt', '9.40 %', ''], ['Debt repayment', '4 years', 'Lot 2: 14 years'], ['Required equity return', '14.64 %', 'Nominal'], ['WACC after tax', '10.85 %', 'For checking only'], ['Exchange rate', 'PhP 63.5007 per US$', 'Fixed for the first round'], ['Income tax', '25 %', 'No tax holiday']];
const SENS = [['Project cost', '±10 %', '±0.48'], ['O&M cost', '±20 %', '±0.38'], ['Exchange rate', '±5 %', '±0.34'], ['G&A at 15 % of O&M', 'from 6 %', '+0.16'], ['Equity return', '±1 point', '±0.10'], ['Cost of debt', '±1 point', '±0.06']];
/* heat rate curves of this model at full and part load, and by air temperature, as ratios. The rule asks each winner to file its own */
const FL = [[0.4, 1.21], [0.5, 1.145], [0.6, 1.101], [0.68, 1.073], [0.7, 1.067], [0.8, 1.04], [0.9, 1.018], [1, 1]], GT = [[20, 0.9986], [24, 0.9993], [28, 1], [32, 1.0006], [36, 1.0013]];
const ip = (T, x) => { x = cl(x, T[0][0], T[T.length - 1][0]); for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 1; };
const usd = g => g / FX * GJ / HL; // PhP per GJ (LHV) to US$ per MMBtu (HHV)
const st = p => p.s.mm || (p.s.mm = { lot: 'l1', bid: 6.7451, jkm: 13, regas: 1.4, pipe: 0.25, stor: 0.3, n: 0, e: 0, eo: 0, due: 0, eta: 0, dis: 0, h: 0 });
const peak = h => h >= 15 || h < 5;
function calc(p) {
  const m = st(p), L = LOT[m.lot], x = p.c.mix / 100, net = Math.max(0, p.o.net), on = p.s.brk && p.live() && net > 5 && p.o.HR > 0, cap0 = 276 * (1 - 0.0068 * (p.Ta - 28)), ld = cl(net / cap0, 0.4, 1);
  const cap1 = L.cap * ip(FL, ld) / ip(FL, 0.68) * ip(GT, p.Ta) / ip(GT, 28), hr = on ? cap1 * (m.hrx || 100) / 100 : 0, cap = cap1 * (1 + 0.005 * Math.min(5, m.n)), h = Math.min(hr, cap) / 1e6, lng = usd(p.c.pLng), mal = usd(p.c.pMal), lngA = Math.min(lng, m.jkm), malA = Math.min(mal, m.jkm);
  const rgp = lngA * x + malA * (1 - x), act = lng * x + mal * (1 - x), aoc = x * (Math.min(m.regas, CAP.regas) + Math.min(m.stor, CAP.stor)) + Math.min(m.pipe, CAP.pipe), aocA = x * (m.regas + m.stor) + m.pipe, vat = VAT * x;
  const fcc = rgp * h * FX * (1 + vat), cllc = aoc * h * FX * (1 + VAT), fc = fcc + cllc, paid = (act * (1 + vat) + aocA * (1 + VAT)) * hr / 1e6 * FX, pk = peak(p.c.tod), gap = Math.min(m.bid, L.gat);
  const rate = pk ? gap + fc : L.off ? fc : 0, wesm = p.o.price / 1000, diff = rate - wesm; return { m, L, on, net, hr, cap, over: hr > cap + 0.5, ld, lng, mal, rgp, aoc, aocA, fcc, cllc, fc, loss: on ? Math.max(0, paid - fc) : 0, gap, pk, rate, wesm, diff };
}
/* energy, amounts due and market income build up while the plant runs */
function tick(p, dt) { const q = calc(p), m = q.m; if (!q.on) return; const e = q.net * dt / 3600; m.h += dt / 3600; if (q.pk) m.e += e; else m.eo += e; if (!q.rate) return; m.due += e * q.rate / 1000; m.eta += e * q.wesm / 1000; m.dis += e * q.loss / 1000; }
function reset(p) { Object.assign(st(p), { e: 0, eo: 0, due: 0, eta: 0, dis: 0, h: 0 }); }
root.MM = { LOT, GAT, CAP, ASM, SENS, FX, calc, tick, reset, st, peak, usd };
if (typeof module !== 'undefined') module.exports = root.MM;
})(typeof self !== 'undefined' ? self : globalThis);
