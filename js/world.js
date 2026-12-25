/* The world around the unit: terrain, fields, trees, sky and the sea.
   Everything is generated here. There are no image files. */
(function (root) {
'use strict';
const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), cl = (a, b, c) => Math.min(c, Math.max(b, a)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const hs = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const no = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (hs(i, j) * (1 - f) + hs(i + 1, j) * f) * (1 - g) + (hs(i, j + 1) * (1 - f) + hs(i + 1, j + 1) * f) * g; };
const fbm = (x, y) => no(x, y) * 0.55 + no(x * 2.1, y * 2.1) * 0.28 + no(x * 4.3, y * 4.3) * 0.17;
/* the land is made in its own frame, sea towards +z, then turned so that the bay lies on the boiler side of the plant */
const CX = -150, SHORE = 185, OFF = -45, toLocal = (x, z) => [z, OFF - x];

/* ground height: level around the plant and along the coast, hills inland and to the sides */
function height(x, z) {
  const dx = Math.max(0, Math.abs(x - CX) - 530), dz = Math.max(0, -z - 400), d = Math.hypot(dx * 0.75, dz), inland = ss(140, -60, z);
  let y = ss(20, 460, d) * inland * (10 + Math.pow(fbm(x * 0.0052 + 9, z * 0.0052), 1.5) * 190);
  return y - 0.02;
}

const FIELD = ['#6f8a3c', '#7d9444', '#8f9c4a', '#a39d55', '#5e7f3a', '#87a04c', '#6c8f49', '#7f9a86'];
function groundMap(W, D, z0) { // 2048 px over the whole terrain
  const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'), sx = 2048 / W, sz = 2048 / D, X = a => (a + W / 2 - 20) * sx, Z = a => (a - z0) * sz;
  x.fillStyle = '#5f7a3b'; x.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 1500; i++) { const a = rnd() * 2048, b = rnd() * 2048, r = 8 + rnd() * 50; x.fillStyle = `rgba(${rnd() < 0.5 ? '70,98,46' : '118,128,66'},${0.05 + rnd() * 0.09})`; x.beginPath(); x.ellipse(a, b, r, r * 0.6, rnd() * 3, 0, 7); x.fill(); }
  /* rice fields: rows of plots with raised edges */
  x.save(); for (const [ax, az, nx, nz, ang] of [[-1150, -420, 11, 14, 0.05], [-760, -900, 24, 14, 0.03], [230, -640, 13, 11, -0.06], [420, -250, 11, 9, -0.05], [-1000, 20, 7, 4, 0.02]]) {
    x.save(); x.translate(X(ax), Z(az)); x.scale(sx, sz); x.rotate(ang); let oz = 0;
    for (let j = 0; j < nz; j++) { const hh = 20 + rnd() * 14; let ox = 0; for (let i = 0; i < nx; i++) { const ww = 26 + rnd() * 22; x.fillStyle = FIELD[rnd() * FIELD.length | 0]; x.fillRect(ox, oz, ww - 2.2, hh - 2.2); ox += ww; } oz += hh; } x.restore(); } x.restore();
  /* graded gravel around the fence, sand along the coast */
  const g = (a, b, w, h, col, blur) => { x.save(); x.filter = `blur(${blur}px)`; x.fillStyle = col; x.fillRect(X(a), Z(b), w * sx, h * sz); x.restore(); };
  g(-356, -200, 432, 382, '#85847a', 3); g(44, -352, 168, 150, '#7d7b71', 3); g(-262, -368, 150, 158, '#85847a', 3); g(-612, 84, 106, 74, '#85847a', 3); g(268, 84, 104, 84, '#85847a', 3); g(-470, 96, 104, 84, '#9a8d6f', 6); g(66, -78, 1100, 9, '#6b6b68', 1); g(-1500, -196, 1144, 9, '#6b6b68', 1); g(150, -205, 9, 130, '#6b6b68', 1); g(-1600, 172, 3300, 20, '#c0ae84', 3);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function terrain(v, S) {
  const W = 3200, z0 = -1115, D = SHORE - 1 - z0, nx = v.mob ? 90 : 150, nz = v.mob ? 60 : 100, g = new T.PlaneGeometry(W, D, nx, nz); g.rotateX(-Math.PI / 2); g.translate(20, 0, z0 + D / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ map: groundMap(W, D, z0), roughness: 1, metalness: 0, envMapIntensity: 0.25 });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;float gh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}').replace('#include <map_fragment>', '#include <map_fragment>\n{float d=distance(cameraPosition,vWp),k=1.-smoothstep(60.,260.,d);float q=gn(vWp.xz*.11)*.5+gn(vWp.xz*.43)*.3;q+=mix(.1,gn(vWp.xz*2.3)*.2,k);diffuseColor.rgb*=.72+q*.56;float up=smoothstep(8.,40.,vWp.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.105,.035)*(.6+q*.9),up*.8);}'); };
  const k = new T.Mesh(g, m); k.receiveShadow = true; S.add(k);
}

/* plants: a few shapes, drawn many times */
function merge(L) { // [geometry, colour, colour at the top]
  const P = [], N = [], C = [], a = new T.Color(), b = new T.Color(), c = new T.Color();
  for (const [g0, lo, hi] of L) { const g = g0.index ? g0.toNonIndexed() : g0; g.computeBoundingBox(); const p = g.attributes.position, n = g.attributes.normal, y0 = g.boundingBox.min.y, h = g.boundingBox.max.y - y0 || 1; a.setHex(lo); b.setHex(hi); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); c.copy(a).lerp(b, (p.getY(i) - y0) / h); C.push(c.r, c.g, c.b); } }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return o;
}
function crown(r, x, y, z, d) { const g = new T.IcosahedronGeometry(r, d), p = g.attributes.position, n = g.attributes.normal, q = V(); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 0.82 + hs(Math.round(q.x * 9), Math.round(q.y * 9 + q.z * 5)) * 0.36; q.multiplyScalar(k); n.setXYZ(i, q.x / r, q.y / r + 0.25, q.z / r); p.setXYZ(i, q.x + x, q.y * 0.8 + y, q.z + z); } return g; }
const broad = () => merge([[new T.CylinderGeometry(0.22, 0.38, 3.4, 5).translate(0, 1.7, 0), 0x4a3b2a, 0x5b4a36], [crown(2.7, 0, 5, 0, 1), 0x1f3a17, 0x557d2e], [crown(1.9, 1.7, 4.2, 0.7, 1), 0x1c3515, 0x4a7029], [crown(1.8, -1.4, 4.4, -1, 1), 0x1c3515, 0x4a7029]]);
function palm() {
  const L = [], H = 9; for (let i = 0; i < 5; i++) { const g = new T.CylinderGeometry(0.17 - i * 0.012, 0.19 - i * 0.012, H / 5 + 0.05, 5); g.translate(i * i * 0.05, H / 5 * (i + 0.5), 0); L.push([g, 0x6d5f4b, 0x7c6e58]); }
  const P = []; for (let i = 0; i < 11; i++) { const a = i * 2.39996, l = 3.3 + (i % 3) * 0.5, up = i % 2 ? 0.9 : 0.25, c = Math.cos(a), s = Math.sin(a), pt = (t, w) => { const r = l * t, y = up * t * 2.2 - t * t * (2.1 + up); return [0.8 + c * r - s * w, H + y - Math.abs(w) * 0.35, s * r + c * w]; }, wd = [0.12, 0.55, 0.5, 0.05];
    for (let k = 0; k < 3; k++) { const t0 = k / 3, t1 = (k + 1) / 3; for (const e of [-1, 1]) { const A = pt(t0, 0), B = pt(t1, 0), C1 = pt(t0, e * wd[k]), D1 = pt(t1, e * wd[k + 1]); P.push(...(e > 0 ? [...A, ...C1, ...B, ...B, ...C1, ...D1] : [...A, ...B, ...C1, ...B, ...D1, ...C1])); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 0.9, n.getZ(i) * 0.3); L.push([g, 0x6f9a3c, 0xa9c05a]); return merge(L);
}
function sway(v, m) { const U = v.windU = v.windU || { uWt: { value: 0 }, uWs: { value: 1 } }; m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWt,uWs;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.07+instanceMatrix[3].z*.05,hh=max(0.,position.y-1.);transformed.x+=(sin(uWt*1.3+ph)+.4*sin(uWt*3.1+ph*3.+position.y))*hh*.022*uWs;transformed.z+=cos(uWt*1.1+ph*1.7)*hh*.014*uWs;\n#endif'); }; return m; }
function trees(v, S) {
  const busy = (lx, lz) => { const x = OFF - lz, z = lx; return (x > -232 && x < 152 && z > -356 && z < 78) || (x > 150 && x < 312 && z > 40 && z < 214) || (x > 150 && x < 324 && z > -266 && z < -108) || (x < -120 && z > -616 && z < -504) || (x < -120 && z > 266 && z < 376) || (x < -130 && z > -476 && z < -364) || (Math.abs(x - 28) < 9 && z > 0) || (Math.abs(x - 155) < 8 && z < -340) || (x > 140 && x < 760 && z > -46 && z < 20) || (Math.abs(x - 155) < 10 && z > -360 && z < 60); };
  const put = (g, n, pick, s0, s1, side, any) => { const m = new T.InstancedMesh(g, sway(v, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: side ? 0.35 : 0.75, side: side || T.FrontSide })), n), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), c = new T.Color(), at = []; let i = 0; for (let t = 0; t < n * 40 && i < n; t++) { const [x, z] = pick(); if (!any && busy(x, z)) continue; const k = s0 + rnd() * (s1 - s0); E.set((rnd() - 0.5) * 0.12, rnd() * 6.28, (rnd() - 0.5) * 0.12); M.compose(V(x, height(x, z) - 0.1, z), Q.setFromEuler(E), V(k, k * (0.9 + rnd() * 0.25), k)); m.setMatrixAt(i, M); const b = 0.8 + rnd() * 0.4; m.setColorAt(i, c.setRGB(b, b * (0.95 + rnd() * 0.1), b * 0.92)); at.push([x, z, k]); i++; } m.count = i; m.frustumCulled = false; S.add(m); return at; };
  const q = v.mob ? 0.45 : 1, at = [];
  at.push(...put(broad(), Math.round(1500 * q), () => { for (let i = 0; i < 12; i++) { const x = CX + (rnd() - 0.5) * 1500, z = 150 - rnd() * 1000; if (fbm(x * 0.011 + 3, z * 0.011) > 0.5 - ss(10, 60, height(x, z)) * 0.16) return [x, z]; } return [900, -500]; }, 0.9, 1.9));
  at.push(...put(palm(), Math.round(230 * q), () => rnd() < 0.62 ? [CX + (rnd() - 0.5) * 1300, 112 + rnd() * 62] : [CX + (rnd() < 0.5 ? -205 : 235) + (rnd() - 0.5) * 30, 170 - rnd() * 330], 0.85, 1.35, T.DoubleSide));
  /* planted rows inside the fence: the gap between the two plants, the road verges, the lawn by the gate */
  { const P = []; for (let i = 0; i < 12; i++) P.push([-66 + i * 9.4, -212]); for (let i = 0; i < 22; i++) P.push([-95, -66 - i * 12]); for (let i = 0; i < 10; i++) P.push([-170 - (i % 4) * 10, -262 - Math.floor(i / 4) * 18 - i], [-182 + (i % 3) * 9, 34 + (i % 4) * 5]); for (let i = 0; i < 7; i++) P.push([-60 + i * 9.6, 62], [62 + i * 10, 62]); const f = P.map(a => toLocal(a[0], a[1])); let n = 0; const G = (g, k, L, s0, s1, sd) => { n = 0; at.push(...put(g, L.length, () => L[n++ % L.length], s0, s1, sd, 1)); }; G(broad(), 1, f.filter((_, i) => i % 3), 0.55, 0.85); G(palm(), 1, f.filter((_, i) => i % 3 === 0), 0.7, 0.95, T.DoubleSide); }
  /* soft ground shade under every plant */
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(12,20,8,.62)'); g.addColorStop(0.55, 'rgba(12,20,8,.36)'); g.addColorStop(1, 'rgba(12,20,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const low = at.filter(a => height(a[0], a[1]) < 2), sh = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }), low.length), M = new T.Matrix4(); low.forEach((a, i) => { M.makeScale(8.5 * a[2], 1, 7 * a[2]); M.setPosition(a[0] - 1.5 * a[2], height(a[0], a[1]) + 0.12, a[1] - 1.8 * a[2]); sh.setMatrixAt(i, M); }); sh.frustumCulled = false; S.add(sh);
}

const NOISE = 'float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
function water(v, S, grade) {
  const U = v.seaU = { uT: { value: 0 }, uY: { value: -grade }, uC: { value: 900 }, uB: { value: 0 }, uF: { value: SHORE }, uW: { value: 0.35 }, uIn: { value: 0 }, uFog: { value: new T.Color() }, uSky: { value: new T.Color() }, uFn: { value: 330 }, uFf: { value: 1000 }, uL: { value: 1 } }, g = new T.PlaneGeometry(1500, 1150, 110, 190); g.rotateX(-Math.PI / 2);
  { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + 230; p.setX(i, x * (1 + 1.4 * Math.pow(Math.abs(x) / 750, 3))); if (z > 380) { const u = (z - 380) / 425; p.setZ(i, 380 + (z - 380) * (1 + 1.6 * u * u) - 230); } } }
  const vs = `uniform float uT,uY,uF,uW,uC,uB;varying vec3 vP;varying float vD,vC,vS;void main(){vec3 p=position+vec3(20.,0.,230.);float o=smoothstep(uF-14.,uF+12.,p.z);float y=mix(-13.,uY,o);
float w=uW*(sin(p.x*.045+uT*.9)*.6+sin(p.z*.09+uT*1.4+p.x*.02)*.9+sin(p.x*.13-p.z*.11+uT*2.1)*.35);
vC=exp(-pow((p.z-uF-9.)/11.,2.))*step(uF,184.);float cr=uB*exp(-pow((p.z-uC)/(p.z<uC?9.:26.),2.));vC=max(vC,smoothstep(.45,1.,cr/max(uB,.01))*step(.05,uB));
y+=w*o*mix(1.,.3,smoothstep(200.,170.,p.z))+vC*1.2*step(p.z,184.)+cr;vS=smoothstep(uF+70.,uF,p.z)*step(uF,184.);vP=vec3(p.x,y,p.z);vec4 mv=modelViewMatrix*vec4(p.x,y,p.z,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`;
  const fs = `uniform float uT,uIn,uFn,uFf,uL,uW;uniform vec3 uFog,uSky;varying vec3 vP;varying float vD,vC,vS;${NOISE}
float H(vec2 p){return n(p*.16+vec2(uT*.10,-uT*.34))*1.5+n(p*.47+vec2(-uT*.35,-uT*.5))*.55+n(p*1.25+vec2(uT*.6,-uT*.9))*.2;}
void main(){vec2 q=vP.xz;float land=uIn*smoothstep(205.,180.,q.y),silt=uIn*smoothstep(420.,150.,q.y+n(q*.02+uT*.015)*70.),calm=1.-smoothstep(120.,620.,vD);
float e=.35,h0=H(q);vec3 N=normalize(vec3((h0-H(q+vec2(e,0.)))/e*(.16+.3*calm)*(1.-land*.35),1.,(h0-H(q+vec2(0.,e)))/e*(.16+.3*calm)*(1.-land*.35)));
vec3 cL=vec3(cameraPosition.z,cameraPosition.y,-45.-cameraPosition.x);vec3 E=normalize(cL-vP),R=reflect(-E,N);R.y=abs(R.y);float f=.03+.72*pow(1.-max(dot(N,E),0.),4.);
vec3 sea=mix(vec3(.012,.085,.135),vec3(.03,.21,.225),smoothstep(330.,188.,q.y)*.8);sea*=.86+h0*.14;
vec3 mud=mix(vec3(.105,.118,.085),vec3(.175,.172,.115),n(q*.035+uT*.02));vec3 c=mix(sea,mud,silt*.86);
c=mix(c,mix(uFog,uSky,clamp(R.y*1.7,0.,1.)),f);
vec3 L=normalize(vec3(70.,90.,-45.));c+=vec3(1.,.93,.78)*pow(max(dot(R,L),0.),220.)*1.6*calm*uL;
float a=n(q*.55+vec2(uT*.3,-uT*.8)),b=n(q*1.9-vec2(uT*.5,uT*.7)),fm=a*.62+b*.38;
float foam=vC*smoothstep(.62-vC*.5,.8,fm+vC*.22);
foam=max(foam,smoothstep(204.,187.,q.y)*step(184.,q.y)*smoothstep(.5,.72,fm+.1*sin(q.y*.9+uT*1.2)));
foam=max(foam,smoothstep(.74,.86,n(q*vec2(.42,.055)+vec2(0.,uT*.12))*.7+b*.3)*land*.42);
foam=max(foam,vS*smoothstep(.6,.8,fm)*.7);foam=max(foam,smoothstep(.76,.9,fm)*smoothstep(.6,1.5,uW)*.6*calm);
c=mix(c,vec3(.80,.85,.85),clamp(foam,0.,1.)*.9);c*=uL;c=mix(c,uFog,smoothstep(uFn,uFf,vD));gl_FragColor=vec4(c,mix(.98,.9,land));${OUT}`;
  const m = v.sea3 = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, transparent: true, side: T.DoubleSide, vertexShader: vs, fragmentShader: fs })); m.frustumCulled = false; S.add(m);
}
function sky(v) {
  const K = v.skyU = { a: { value: new T.Color() }, b: { value: new T.Color() }, c: { value: 0 }, t: { value: 0 } };
  const m = v.sky = new T.Mesh(new T.SphereGeometry(1150, 32, 20), new T.ShaderMaterial({ uniforms: K, side: T.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b;uniform float c,t;varying vec3 d;${NOISE}void main(){vec3 r=normalize(d);float y=r.y;vec3 k=mix(b,a,pow(clamp(y*1.7,0.,1.),.55));float g=max(dot(r,normalize(vec3(45.,90.,70.))),0.);k+=vec3(1.,.86,.6)*(pow(g,14.)*.16+pow(g,900.)*2.)*(1.-c);
if(y>.015){vec2 p=r.xz/(y+.16)*2.2+vec2(t*.012,t*.004);float f=n(p)*.5+n(p*2.1+7.)*.27+n(p*4.3)*.15+n(p*8.7)*.08;float q=smoothstep(.52-c*.35,.78-c*.2,f)*smoothstep(.015,.14,y);k=mix(k,mix(vec3(.93,.95,.96),b*.75,c)*(.86+.2*f),q*.88);}gl_FragColor=vec4(k,1.);${OUT}` }));
  m.renderOrder = -10; m.frustumCulled = false; m.userData.site = m.userData.keep = true; v.sc.add(m);
  return v.skyW = [new T.Color(0x3d78b0), new T.Color(0x465157), new T.Color(0xb4cad6), new T.Color(0x76838a)]; // clear zenith, storm zenith, clear horizon, storm horizon
}
root.World = { height: (x, z) => height(...toLocal(x, z)), build(v, S, grade) { seed = 11; const G = new T.Group(); G.rotation.y = -Math.PI / 2; G.position.x = OFF; S.add(G); terrain(v, G); trees(v, G); water(v, G, grade); sky(v); } };
})(self);
