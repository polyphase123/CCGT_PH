"""Adversarial interface test: every control is explained, every button can be pressed, nothing overflows. Needs playwright."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from sh import *
AUD="""()=>{const o=[];for(const e of document.querySelectorAll('button,input,a,[tabindex]')){if(e.closest('#ask')||e.closest('.lb')||e.classList.contains('lb')||e.tagName==='CANVAS'&&e.closest('#stage'))continue;const i=e.closest('[data-i]');if(!i||!Info.text(i.dataset.i))o.push((e.id||e.dataset.a||e.textContent).slice(0,40))}for(const e of document.querySelectorAll('[data-i]'))if(!Info.text(e.dataset.i))o.push('no text '+e.dataset.i);return o}"""
OVER="""()=>{const o=[],W=innerWidth;if(document.documentElement.scrollWidth>W+1)o.push('page '+document.documentElement.scrollWidth);for(const e of document.querySelectorAll('#pb *,#top *,#ph *')){const r=e.getBoundingClientRect();if(!r.width||e.closest('[hidden]'))continue;const p=document.querySelector('#pb').getBoundingClientRect();if(e.closest('#pb')&&r.right>p.right+1)o.push('right '+e.className+' '+e.textContent.slice(0,24));if(e.closest('#top')&&(r.right>W+1||r.left<-1))o.push('top '+(e.id||e.className)+' '+Math.round(r.right));if(e.scrollWidth>e.clientWidth+2&&e.children.length===0&&getComputedStyle(e).display!=='inline'&&!['INPUT','CANVAS'].includes(e.tagName))o.push('clip '+e.textContent.slice(0,30))}const h=document.querySelector('#top').getBoundingClientRect();if(h.height>110)o.push('header '+h.height);return [...new Set(o)].slice(0,8)}"""
with sync_playwright() as pw:
    bad=0
    b,pg,e=open_(pw); pg.evaluate("document.querySelector('#begin').hidden=true"); ids=pg.evaluate("Object.keys(SIM.PG)")
    for i in ids:
        pg.evaluate("i=>SIM.open(i)",i); m=pg.evaluate(AUD)
        if m: bad+=1; print('NOT EXPLAINED',i,m)
    pg.evaluate("Object.keys(DATA.EQ).forEach(k=>{SIM.card(k,true)})"); print('cards ok',len(e))
    # press everything on every page, twice
    n=0
    for rep in range(2):
        for i in ids:
            n+=pg.evaluate("""i=>{SIM.open(i);const k=[...document.querySelectorAll('#pb [data-a],#views [data-a],#tog [data-a]')].map(q=>q.dataset.a);let c=0;for(const a of k){SIM.act(a);c++;const y=document.querySelector('#ask');if(!y.hidden)document.querySelector(c%2?'#askY':'#askN').click();SIM.step(20);if(SIM.page!==i)SIM.open(i)}for(const r of document.querySelectorAll('#pb [data-r]')){for(const v of [r.min,r.max]){r.value=v;r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}));SIM.step(10)}}for(const r of document.querySelectorAll('#pb [data-s]')){r.click();SIM.step(5);r.click()}return c}""",i)
            txt=pg.evaluate("document.body.innerText"); 
            for w in('NaN','undefined','Infinity','[object'):
                if w in txt: bad+=1; print('TEXT',w,i,txt[max(0,txt.find(w)-60):txt.find(w)+20].replace('\n',' '))
    print('pressed',n,'errors',e[:5]); bad+=len(e); b.close()
    for (w,h,t) in [(1440,820,0),(1280,720,0),(1100,800,0),(1920,1080,0),(390,844,1),(360,740,1),(320,568,1),(430,932,1),(820,1180,1),(1180,820,1),(844,390,1),(667,375,1)]:
        b,pg,e=open_(pw,w,h,bool(t)); r=[]
        q=pg.evaluate("()=>{const b=document.querySelector('#begin'),r=b.getBoundingClientRect();return [Math.round(r.top),Math.round(innerHeight-r.bottom),b.scrollHeight>b.clientHeight+1]}")
        if q[0]<0 or q[1]<0: r.append(('begin',q))
        pg.evaluate("document.querySelector('#begin').hidden=true"); pg.evaluate("SIM.p.tripGT('x');SIM.p.tripST('x');SIM.step(20)")
        for i in ids+['eq:SFC']:
            pg.evaluate("i=>i.startsWith('eq:')?SIM.card(i.slice(3)):SIM.open(i,true)",i); o=pg.evaluate(OVER)
            if o: r.append((i,o))
        print(w,h,'start card',q,'OK' if not r else r); bad+=len(r)+len(e); b.close()
    print('FAILED %d'%bad if bad else 'ALL PASSED')
