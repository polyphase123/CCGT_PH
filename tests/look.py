"""Cutaways, live control room, hand switches and the job camera. Needs playwright."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from sh import *
F=[0]
def ok(n,c,x=''):
    print('ok  ' if c else 'BAD ',n,x); F[0]+=0 if c else 1
with sync_playwright() as pw:
    b,pg,e=open_(pw,1000,640,stub=False); pg.evaluate("document.querySelector('#begin').hidden=true;SIM.v3.r.setPixelRatio(.3);SIM.v3.r.shadowMap.enabled=false")
    r=pg.evaluate("()=>{const o=[];for(const k in Inside.L){SIM.act('in:'+k);if(SIM.v3.ins!==k)o.push(k);const q=Inside.L[k];if(!DATA.EQ[q.eq]||!q.p.length||!q.n)o.push('data '+k)}return [Object.keys(Inside.L).length,o]}"); ok('every cutaway opens',r[0]==15 and not r[1],str(r))
    pg.evaluate("SIM.act('view:room')"); time.sleep(3); a=pg.evaluate("SIM.v3.scr.map(s=>s.n||0)"); 
    for v in ('room','screens','desk','panel','epanel'): pg.evaluate("v=>SIM.act('view:'+v)",v); time.sleep(5)
    c=pg.evaluate("SIM.v3.scr.map(s=>[s.kind,s.n||0])"); ok('every screen in the room repaints',all(y[1]-x>=2 for x,y in zip(a,c)),str([(y[0],y[1]-x) for x,y in zip(a,c)]))
    r=pg.evaluate("()=>{const o=[],g=()=>JSON.stringify([SIM.p.c,SIM.p.s.brk,SIM.p.s.field,SIM.p.p]);for(const q of Room.SW){const k=q[0]||q.id||q;SIM.act('ic:part');SIM.step(50);const a=g();SIM.act('sw:'+k);const y=document.querySelector('#ask');if(!y.hidden)document.querySelector('#ask .go,#ask [data-ok],#ask button').click();SIM.step(5);if(g()===a)o.push(k)}return [Room.SW.length,o]}"); ok('every hand switch does something',r[0]==8 and not r[1],str(r))
    pg.evaluate("SIM.act('ic:base');SIM.act('f:fwp');SIM.act('send:fwp');SIM.rate=5"); q=None
    for _ in range(80):
        time.sleep(1); q=pg.evaluate("(()=>{const m=SIM.crew.L.find(q=>q.job);return m&&!m.path.length&&m.job.t>14?[SIM.v3.sph.r,!!SIM.v3.fol,!document.querySelector('#jobcap').hidden]:null})()")
        if q: break
    ok('the camera moves in on the job',q and q[0]<10 and q[1] and q[2],str(q)); pg.evaluate("SIM.act('nofol')"); ok('Stop watching lets go',pg.evaluate("!SIM.v3.fol"))
    print(e[:5]); F[0]+=len(e); b.close(); print('FAILED %d'%F[0] if F[0] else 'ALL PASSED')
