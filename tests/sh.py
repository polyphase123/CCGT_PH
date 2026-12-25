import sys,time
from playwright.sync_api import sync_playwright
STUB="""(()=>{let C;Object.defineProperty(window,'Plant3D',{configurable:true,get(){return C},set(v){C=v;const u=v.prototype.update;window.DRAW=2;v.prototype.update=function(p,ms,r){this.__q=(this.__q||0)+ms;if(window.DRAW>0){window.DRAW--;u.call(this,p,Math.min(900,this.__q),r);this.__q=0}}}})})()"""
def open_(pw,w=1440,h=820,touch=False,url='file://'+__import__('os').path.abspath(__file__+'/../../index.html'),stub=True,dpr=1):
    b=pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    c=b.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=dpr); pg=c.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('PE '+str(e)+(e.stack or '')[:500])); pg.on('console',lambda m:errs.append('C '+m.text[:500]) if m.type in('error','warning') and 'GPU stall' not in m.text else None)
    if stub: pg.add_init_script(STUB)
    pg.goto(url); pg.wait_for_function("window.SIM&&SIM.v3!==undefined&&!document.querySelector('#load')",timeout=120000); return b,pg,errs
def shot(pg,name,js='',n=3):
    if js: pg.evaluate("()=>{%s}"%js)
    pg.evaluate("n=>{SIM.v3.r.setPixelRatio(1);SIM.v3.resize();if(SIM.v3.goal){const g=SIM.v3.goal;SIM.v3.tgt.copy(g.t);Object.assign(SIM.v3.sph,{r:g.r,th:g.th,ph:g.ph});SIM.v3.goal=null}SIM.v3.r.shadowMap.needsUpdate=true;window.DRAW=n}",n); pg.wait_for_function("window.DRAW<=0",timeout=120000); time.sleep(.5); pg.screenshot(path=name+'.png',timeout=90000)
