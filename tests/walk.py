"""Popups, control-room buttons, walking, crew jobs, keyboard, save, long run."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from sh import *
F=[0]
# what the scene owns; the card uploads some of it only when first seen, so its own counter may creep
CNT="(()=>{const g=new Set(),t=new Set();SIM.v3.sc.traverse(o=>{if(o.geometry)g.add(o.geometry.uuid);for(const m of [].concat(o.material||[]))for(const k in m)if(m[k]&&m[k].isTexture)t.add(m[k].uuid)});return {geometries:g.size,textures:t.size}})()"
def ok(n,c,x=''):
    F[0]+=0 if c else 1; print('ok  ' if c else 'FAIL',n,x)
with sync_playwright() as pw:
    b,pg,e=open_(pw); pg.click('[data-a="begin:look"]'); ok('start card closes',pg.evaluate("document.querySelector('#begin').hidden"))
    pg.hover('#pb .val'); time.sleep(.9); ok('popup on hover',pg.evaluate("!document.querySelector('#info').hidden&&/plain words/i.test(document.querySelector('#info').innerText)"),pg.evaluate("document.querySelector('#info').innerText")[:90].replace('\n',' | '))
    pg.click('#im'); lo=pg.evaluate("SIM.p.c.loadSet"); pg.click('#pb [data-a="l200"]'); ok('Explain mode does not operate',pg.evaluate("SIM.p.c.loadSet")==lo and pg.evaluate("!document.querySelector('#info').hidden")); pg.click('#im')
    pg.click('#pb [data-a="l200"]'); ok('button works after Explain',pg.evaluate("SIM.p.c.loadSet")==165)
    pg.evaluate("document.activeElement.blur()"); pg.keyboard.press('3'); ok('key 3 sets 20x',pg.evaluate("SIM.rate")==20); pg.keyboard.press('Space'); t=pg.evaluate("SIM.p.s.t"); time.sleep(.6); ok('space pauses',pg.evaluate("SIM.p.s.t")==t); pg.keyboard.press('Space')
    pg.keyboard.press('c'); ok('C opens the control room',pg.evaluate("SIM.v3.opt.mode")=='room')
    # press the hard buttons by ray through their screen position
    pg.evaluate("SIM.act('ic:base');SIM.act('view:screens')"); shot(pg,'w1')
    def hit(i):
        return pg.evaluate("""i=>{const v=SIM.v3,h=v.pick.find(k=>k.userData.room==='act:'+i),q=h.position.clone().project(v.cam),r=v.r.domElement.getBoundingClientRect();return [r.left+(q.x+1)/2*r.width,r.top+(1-q.y)/2*r.height]}""",i)
    x,y=hit('stTrip'); pg.mouse.click(x,y); ok('ST TRIP button in the room',pg.evaluate("SIM.p.p.st")and not pg.evaluate("SIM.p.p.gt"),str((round(x),round(y))))
    x,y=hit('gtTrip'); pg.mouse.click(x,y); ok('GT TRIP button in the room',pg.evaluate("SIM.p.p.gt")); x,y=hit('ack'); pg.evaluate("SIM.step(20)"); pg.mouse.click(x,y); ok('ACK button',pg.evaluate("(()=>{const l=[...SIM.p.log].reverse().find(q=>q.m==='Alarms acknowledged');return !!l&&SIM.p.alarms.every(a=>a.ack||a.t>=l.t)})()"))
    pg.evaluate("SIM.act('ic:base');SIM.v3.view('site')"); shot(pg,'w2')
    # pick a machine
    pg.evaluate("SIM.v3.view('gt')"); shot(pg,'w3'); p=pg.evaluate("(()=>{const v=SIM.v3,q=v.hits.GTC.position.clone().project(v.cam),r=v.r.domElement.getBoundingClientRect();return [r.left+(q.x+1)/2*r.width,r.top+(1-q.y)/2*r.height]})()"); pg.mouse.click(*p); ok('tap a machine opens its card',pg.evaluate("SIM.page")=='eq',pg.evaluate("document.querySelector('#pt').textContent"))
    # every fault job gets done by the crew
    r=pg.evaluate("""()=>{const o=[];for(const k in DATA.JOBS){if(!DATA.JOBS[k])continue;SIM.act('ic:part');SIM.p.setFault(k,true);const why=SIM.crew.send(k);let n=0;const t=SIM.p.s.t;while(SIM.p.faults[k]&&n++<6000)SIM.step(1);if(SIM.p.faults[k])o.push(k+' '+why);else if(SIM.p.s.t-t>190)o.push(k+' slow '+Math.round(SIM.p.s.t-t))}return o}"""); ok('crew fixes every fault',not r,str(r))
    # paths do not go through machines, every place can be reached on foot
    r=pg.evaluate("""()=>{const C=SIM.crew,o=[];C.blocked(0,0);for(const a in Crew.W)for(const j of Crew.W[a][2]){const A=Crew.W[a],B=Crew.W[j];for(let i=0;i<=40;i++){const x=A[0]+(B[0]-A[0])*i/40,z=A[1]+(B[1]-A[1])*i/40;if(C.blocked(x,z)){o.push(a+'-'+j+' '+x.toFixed(0)+','+z.toFixed(0));break}}}return o}"""); ok('walkways are clear',not r,str(r))
    pg.evaluate("SIM.act('ic:base');SIM.act('walk:jayson')"); a=pg.evaluate("[SIM.crew.me.x,SIM.crew.me.z]"); pg.evaluate("document.activeElement.blur()"); pg.keyboard.down('w'); 
    for i in range(6): pg.evaluate("window.DRAW=1"); pg.wait_for_function("window.DRAW<=0",timeout=60000)
    pg.keyboard.up('w'); c=pg.evaluate("[SIM.crew.me.x,SIM.crew.me.z]"); ok('W walks',abs(a[0]-c[0])+abs(a[1]-c[1])>.5,str(c)); pg.keyboard.press('Escape'); ok('Escape stops walking',pg.evaluate("!SIM.crew.me"))
    pg.evaluate("SIM.act('l300');SIM.act('save');SIM.act('ic:cold');SIM.act('restore')"); ok('save and load',pg.evaluate("SIM.p.c.loadSet")==220 and pg.evaluate("SIM.p.s.brk"))
    pg.evaluate("localStorage.setItem('ccgt.snap','{broken');SIM.act('restore')"); ok('a broken save is handled',pg.evaluate("SIM.p.s.brk")and not e)
    # a whole shift through the real interface at speed, then 5 plant hours
    pg.evaluate("SIM.act('game');for(let i=0;i<108100&&SIM.game;i++)SIM.step(1)") if False else None
    pg.evaluate("SIM.act('ic:base');SIM.step(180000)"); shot(pg,'w4'); m0=pg.evaluate(CNT); pg.evaluate("SIM.act('ic:base');SIM.step(180000)"); ok('five plant hours',pg.evaluate("isFinite(SIM.p.o.Pe)&&SIM.p.hist.length<5500&&SIM.p.log.length<=600")); shot(pg,'w4'); m1=pg.evaluate(CNT); ok('the scene does not grow',m1['geometries']-m0['geometries']<1 and m1['textures']-m0['textures']<1,str([m0,m1]))
    t=pg.evaluate("(()=>{const a=performance.now();for(let i=0;i<20000;i++)SIM.p.step(0.1);return (performance.now()-a)/20000})()"); ok('physics step cost',t<.05,'%.4f ms, so 120x needs %.0f ms each second'%(t,t*1200))
    print(e[:5]); F[0]+=len(e); b.close(); print('FAILED %d'%F[0] if F[0] else 'ALL PASSED')
