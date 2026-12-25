/* Picture finishing for fast devices: contact shadows from depth, a little glow, soft contrast. Phones skip it. */
(function (root) {
'use strict';
const T = THREE, VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
class Post {
  constructor(r) {
    this.r = r; this.on = true; const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }; this.rt = new T.WebGLRenderTarget(4, 4, Object.assign({ samples: 4 }, o)); this.rt.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType); const p = Object.assign({ depthBuffer: false }, o); this.ao = new T.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); this.b1 = new T.WebGLRenderTarget(4, 4, p); this.b2 = new T.WebGLRenderTarget(4, 4, p);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new T.Scene(); this.sc.add(this.q); const M = (u, f, t) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: !!t }), V2 = () => ({ value: new T.Vector2() });
    this.mA = M({ d: { value: this.rt.depthTexture }, pi: { value: new T.Matrix4() }, pr: { value: new T.Matrix4() }, px: V2() }, `uniform highp sampler2D d;uniform mat4 pi,pr;uniform vec2 px;varying vec2 vUv;
vec3 P(vec2 u){vec4 q=pi*vec4(u*2.-1.,texture2D(d,u).r*2.-1.,1.);return q.xyz/q.w;}
void main(){float z=texture2D(d,vUv).r;if(z>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=P(vUv);
vec3 a=P(vUv+vec2(px.x,0.))-p,b=p-P(vUv-vec2(px.x,0.)),c=P(vUv+vec2(0.,px.y))-p,e=p-P(vUv-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
float ds=-p.z,R=clamp(ds*.03,.35,6.),s=R*pr[1][1]*.5/ds,rn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831,o=0.;
for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,g=rn+float(i)*2.39996;vec2 u=vUv+vec2(cos(g)*px.x/px.y,sin(g))*s*sqrt(f);vec3 v=P(u)-p;float l=length(v);o+=max(0.,dot(n,v)/(l+.001)-.06)*smoothstep(R*1.6,R*.2,l);}
float k=clamp(1.-o/12.*2.1,0.,1.);gl_FragColor=vec4(vec3(mix(1.,k,smoothstep(900.,260.,ds))),1.);}`);
    this.mB = M({ t: { value: this.rt.texture }, px: V2() }, 'uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.);c+=min(texture2D(t,vUv+o*px).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.05,2.4,l),1.);}');
    this.mG = M({ t: { value: null }, px: V2() }, 'uniform sampler2D t;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*.2;for(int i=1;i<6;i++){float f=float(i)*1.7,w=exp(-f*f/34.)*.16;c+=(texture2D(t,vUv+px*f).rgb+texture2D(t,vUv-px*f).rgb)*w;}gl_FragColor=vec4(c,1.);}');
    this.mC = M({ t: { value: this.rt.texture }, a: { value: this.ao.texture }, g: { value: this.b1.texture }, px: V2() }, `uniform sampler2D t,a,g;uniform vec2 px;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb;float o=0.;for(int x=0;x<4;x++)for(int y=0;y<4;y++)o+=texture2D(a,vUv+(vec2(float(x),float(y))-1.5)*px).r;o/=16.;
c*=mix(vec3(o),vec3(1.),vec3(.04,.05,.09)+.12*o);c+=texture2D(g,vUv).rgb*.55;float l=dot(c,vec3(.3,.59,.11));c=max(vec3(0.),mix(vec3(l),c,1.1));vec2 q=vUv-.5;c*=1.-dot(q,q)*.34;gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}`, 1);
  }
  size(w, h) { if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.rt.setSize(w, h); const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1), c = Math.max(2, w >> 2), d = Math.max(2, h >> 2); this.ao.setSize(a, b); this.b1.setSize(c, d); this.b2.setSize(c, d); this.mA.uniforms.px.value.set(1 / a, 1 / b); this.mB.uniforms.px.value.set(1 / w, 1 / h); this.mC.uniforms.px.value.set(1 / a, 1 / b); this.c = [1 / c, 1 / d]; }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(s, c) {
    const r = this.r, z = r.getDrawingBufferSize(this.v || (this.v = new T.Vector2())), sh = r.shadowMap.needsUpdate; this.size(z.x, z.y); r.setRenderTarget(this.rt); r.render(s, c); r.shadowMap.needsUpdate = false; const n = r.info.render.calls;
    this.mA.uniforms.pi.value.copy(c.projectionMatrixInverse); this.mA.uniforms.pr.value.copy(c.projectionMatrix); this.pass(this.mA, this.ao); this.pass(this.mB, this.b1); const g = this.mG.uniforms; g.t.value = this.b1.texture; g.px.value.set(this.c[0], 0); this.pass(this.mG, this.b2); g.t.value = this.b2.texture; g.px.value.set(0, this.c[1]); this.pass(this.mG, this.b1); this.pass(this.mC, null); this.calls = n;
  }
  drop() { this.on = false; for (const k of ['rt', 'ao', 'b1', 'b2']) this[k].dispose(); }
}
root.Post = Post;
})(self);
