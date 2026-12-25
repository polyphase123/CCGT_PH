/* What Santa Rita did, month by month, from Meralco's monthly filings to the ERC (Uniform Reportorial Requirements, URR)
   and from the generation charge tables on Meralco's website. Money is without VAT. Energy content is higher heating value (HHV). */
(function (root) {
'use strict';
const GJ = 1.055056;
/* month, first day, last day, hours, plant kWh, gas GJ, liquid fuel MMBtu, fuel split Malampaya / LNG / liquid in GJ, contract and filed heat rate, units assumed,
   Meralco kWh, basic cost, other cost, then capital, fixed O&M, variable O&M, fuel */
const M = [
  ['Oct 2025', '26 September', '25 October', 720, 376807530, 2952134.37, 0, [2891898, 60236, 0], 7106, 6936, 3, 355937440, 3122468375, -6957941.74],
  ['Nov 2025', '26 October', '25 November', 744, 380555615, 2945758.28, 84981.42, [2647503, 298255, 89660], 7006, 7008, 3, 365465179, null, null],
  ['Dec 2025', '26 November', '25 December', 720, 365703840, 2938907.34, 0, [2856188, 82719, 0], 6914, 7070, 3, 355222841, 3165632557.2, 766936321.34, [612760768, 251525141, 65275292, 2295275621]],
  ['Jan 2026', '26 December', '25 January', 744, 503949740, 3975899.79, 0, [3906612, 69288, 0], 6899, 7091, 4, 471191821, 4135091567.96, 33819675.25, [777851320, 319251284, 90046166, 2954845453]],
  ['Feb 2026', '26 January', '25 February', 744, 467885624, 3709140.81, 0, [3507724, 201417, 0], 6947, 7081, 4, 451607390, 3863643581.19, -39699011.42, [748230885, 307763657, 82095599, 2690526811]],
  ['Mar 2026', '26 February', '25 March', 672, 455879114, 3588758.81, 0, [3506575, 82184, 0], 6948, 7028, 4, 419526734, 3862257828.27, 130978013.65, [807187485, 330208611, 83776087, 2768128063]],
  ['Apr 2026', '26 March', '25 April', 744, 539045711, 4190865.07, 20010.68, [3849353, 341512, 21112], 6943, 6972, 4, 465351634, 4829194351.92, -33311488.57, [816980354, 339987879, 101997329, 3547902308]],
  ['May 2026', '26 April', '25 May', 720, 576416108, 4433144.16, 0, [3531983, 901161, 0], 6930, 6936, 4, 463672998, 5107853017.14, 16058527.24, [818375538, 340508808, 109234296, 3969076316]],
  ['Jun 2026', '26 May', '25 June', 744, 566377175, 4392629.12, 0, [2243349, 2149280, 0], 6947, 7023, 4, 474982370, 5377773225.52, -66202048.96, [815319419, 339367726, 106974995, 4392286075]],
  ['Jul 2026', '26 June', '25 July', 720, 503885885, 3373552.97, 542621.12, [1072955, 2300598, 572496], 6999, 7107, 4, 437716815, 4701470495.09, 13070738.77, [813724922, 338772379, 95006250, 4472556389]],
  ['Aug 2026', '26 July', '25 August', 744, 474959281, 3756349.50, 0, [3674918, 81431, 0], 6956, 7094, 4, 424589770, 2950893394.85, -1195009.25, [807090322, 335585355, 90541090, 3665595567]],
  ['Sep 2026', '26 August', '25 September', 744, 0, 0, 0, null, 0, 0, 4, 468596896, 5326882862.25, 21737425.42, [814187751, 338536441, 99281966, 4486049291]],
  ['Oct 2026', '26 September', '25 October', 720, 0, 0, 0, null, 0, 0, 4, 439606131, 6335636613, 486090444],
  ['Nov 2026', '26 October', '25 November', 744, 0, 0, 0, null, 0, 0, 4, 465770355, 6561560691, -9999374]
].map(a => {
  const [n, from, to, h, kwh, gas, liq, mix, chr, ahr, un, mk, basic, oth, parts] = a, q = { n, from, to, h, chr, ahr, un, mk: mk / 1e6, mkMW: mk / h / 1000 };
  if (kwh) { const t = mix[0] + mix[1] + mix[2]; q.gwh = kwh / 1e6; q.mw = kwh / h / 1000; q.hr = (gas / GJ + liq) * 1e6 / kwh; q.mix = mix.map(v => v / t * 100); q.lng = mix[1] / (mix[0] + mix[1]) * 100; }
  if (basic !== null) { q.cost = (basic + oth) / 1e6; q.php = (basic + oth) / mk; if (parts) { q.parts = parts.map(v => v / 1e6); q.rest = q.cost - q.parts.reduce((x, y) => x + y, 0); } } return q;
});
/* this model at 29 °C: net MW of one unit against heat rate, Btu/kWh HHV */
const CURVE = [[139.8, 7677], [149.7, 7563], [159.7, 7460], [169.6, 7366], [179.6, 7280], [189.5, 7201], [199.5, 7128], [209.5, 7061], [219.4, 6999], [229.4, 6941], [239.3, 6888], [249.3, 6839], [259.3, 6795], [269.2, 6754]];
const at = x => { for (let i = 1; i < CURVE.length; i++) if (x <= CURVE[i][0] || i === CURVE.length - 1) { const a = CURVE[i - 1], b = CURVE[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 0; };
const NOTE = {
  'Nov 2025': 'Liquid fuel gave about 3 % of the energy this month. No cost was found in the December 2025 workbook.',
  'Dec 2025': 'The adjustment includes PhP 748 M of fixed charges withheld from September to November 2025.',
  'May 2026': 'Meralco took 644 MW on average, which is the full contract capacity. That is 161 MW a unit, about the minimum load.',
  'Jun 2026': 'The Malampaya shutdown began in this month. About half of the fuel was LNG.',
  'Jul 2026': 'Malampaya was down for most of this month. LNG gave 58 % of the energy, Malampaya 27 % and liquid fuel 15 %. The adjustment lowers the cost by about PhP 1 billion.',
  'Aug 2026': 'The low average cost is not cheap gas. The four charges add up to 11.54 PhP/kWh. The filing reports a total PhP 1.9 billion lower and does not say why in the workbook. Meralco reported PhP 4.2 billion of savings from new contract terms, starting with the September bills. That may be the reason.',
  'Sep 2026': 'The bill for this month is a scan that could not be read, so plant output and fuel are missing.',
  'Oct 2026': 'From the table for November 2026 bills. The cost includes PhP 486 M of other adjustments.',
  'Nov 2026': 'From the table for December 2026 bills.'
};
root.REC = { NOTE, M, CURVE, at, CAP: 644, sel: 10, hhv: hr => hr * 0.947817 * 1.109 };
if (typeof module !== 'undefined') module.exports = root.REC;
})(typeof self !== 'undefined' ? self : globalThis);
