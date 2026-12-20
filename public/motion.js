/* The DoorStep Market motion graphics.
   Smooth by design: compositor-only animation (transform and opacity), work started when the browser is idle,
   a lighter mode on low-end devices, and everything off for visitors who prefer reduced motion. */
(function(){
if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
var D=document,B,fine=matchMedia('(hover:hover) and (pointer:fine)').matches,mob=innerWidth<700,N_=navigator,
lite=!!(N_.connection&&N_.connection.saveData)||(N_.deviceMemory&&N_.deviceMemory<=4)||(N_.hardwareConcurrency&&N_.hardwareConcurrency<=4);
function el(t,c,p){var e=D.createElement(t);e.className=c;(p||D.body).appendChild(e);return e}
function whenIdle(f){var go=function(){(window.requestIdleCallback||function(c){setTimeout(c,200)})(f,{timeout:1500})};D.readyState==='complete'?go():addEventListener('load',go,{once:true})}
function init(){B=D.body;if(lite)D.documentElement.classList.add('mo-lite');
/* scroll progress bar (one write per frame) */
var bar=el('div','mo-bar'),sb=0,lastScroll=0;
function sc(){sb=0;var h=D.documentElement;bar.style.transform='scaleX('+(h.scrollTop/(h.scrollHeight-h.clientHeight||1))+')'}
addEventListener('scroll',function(){lastScroll=performance.now();if(!sb)sb=requestAnimationFrame(sc)},{passive:true});sc();
/* marquee (added straight away so the layout does not jump later) */
var pb=D.querySelector('.promo-bar');
if(pb){var m=D.createElement('div');m.className='mo-marquee';var t='FLASH SALE LIVE NOW \u2022 DISCOUNTS ON EVERY PRODUCT \u2022 PHONES \u2022 TVs \u2022 APPLIANCES \u2022 FASHION \u2022 GROCERIES \u2022 SECURE M-PESA CHECKOUT \u2022 NEW DEALS DAILY \u2022 ';m.innerHTML='<div><span>'+t+'</span><span>'+t+'</span><span>'+t+'</span><span>'+t+'</span></div>';pb.parentNode.insertBefore(m,pb.nextSibling)}
/* reveal on scroll: only newly added nodes are examined */
var io='IntersectionObserver' in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12,rootMargin:'0px 0px -6% 0px'}):null;
var SEL='.hs,.hs-h,.cat-tile,.brand-tile,.perks>div,.card,.nl,.hero,h2,h3.brand-h,.sub';
function markEl(n){if(n.__mo)return;n.__mo=1;
var sib=n.parentNode?Array.prototype.indexOf.call(n.parentNode.children,n):0;n.style.transitionDelay=Math.min(sib%8,5)*40+'ms';
n.classList.add('mo-rv');if(!lite&&n.matches('.card,.cat-tile,.brand-tile,.hero'))n.classList.add('mo-t');
n.addEventListener('transitionend',function f(e){if(e.propertyName=='opacity'){n.style.transitionDelay='';n.removeEventListener('transitionend',f)}});
if(io)io.observe(n);else n.classList.add('in')}
function mark(root){if(root.nodeType===1&&root.matches(SEL))markEl(root);if(root.querySelectorAll)root.querySelectorAll(SEL).forEach(markEl)}
mark(D);var pend=[],q=0;
new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1)pend.push(n)})});
if(!pend.length||q)return;q=requestAnimationFrame(function(){q=0;var l=pend;pend=[];l.forEach(function(n){if(n.isConnected)mark(n)})})}).observe(B,{childList:true,subtree:true});
/* 3D tilt: only touched cards get a compositor layer */
if(fine&&!lite){var cur=null,raf=0,ev;
D.addEventListener('pointermove',function(e){ev=e;var t=e.target.closest&&e.target.closest('.mo-t');if(cur&&cur!==t){cur.style.transform='';cur.classList.remove('mo-tilting')}cur=t;if(!t||raf)return;
raf=requestAnimationFrame(function(){raf=0;if(!cur)return;var r=cur.getBoundingClientRect(),px=(ev.clientX-r.left)/r.width,py=(ev.clientY-r.top)/r.height;
cur.classList.add('mo-tilting');cur.style.setProperty('--gx',px*100+'%');cur.style.setProperty('--gy',py*100+'%');
cur.style.transform='perspective(800px) rotateX('+((.5-py)*5)+'deg) rotateY('+((px-.5)*6)+'deg) translateZ(0)'})},{passive:true});
D.documentElement.addEventListener('pointerleave',function(){if(cur){cur.style.transform='';cur.classList.remove('mo-tilting');cur=null}});
/* hero parallax */
var hi=D.getElementById('hi'),pr=0,px_,py_;
if(hi)addEventListener('pointermove',function(e){px_=e.clientX;py_=e.clientY;if(pr)return;pr=requestAnimationFrame(function(){pr=0;hi.style.transform='translate('+((px_/innerWidth-.5)*-18)+'px,'+((py_/innerHeight-.5)*-12)+'px)'})},{passive:true})}
/* decorative layers start once the page is interactive */
whenIdle(function(){
var au=el('div','mo-aurora');for(var i=0;i<(lite?2:4);i++)au.appendChild(D.createElement('i'));
if(fine&&!lite){var sp=el('div','mo-spot'),sr=0,sx,sy;
addEventListener('pointermove',function(e){sx=e.clientX;sy=e.clientY;if(sr)return;sr=requestAnimationFrame(function(){sr=0;sp.classList.add('on');sp.style.transform='translate('+sx+'px,'+sy+'px)'})},{passive:true})}
if(!lite){var cv=el('canvas','mo-cv'),x=cv.getContext('2d'),W,H,N=mob?10:26,ps=[],last=0;
function rs(){W=cv.width=innerWidth;H=cv.height=innerHeight}rs();addEventListener('resize',rs);
for(var i=0;i<N;i++)ps.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.6,vy:(Math.random()-.5)*.6,r:Math.random()*1.8+.6});
(function tick(t){requestAnimationFrame(tick);
/* 30 frames a second, and paused while the page is hidden or being scrolled */
if(D.hidden||t-last<33||performance.now()-lastScroll<150)return;last=t;
x.clearRect(0,0,W,H);for(var i=0;i<N;i++){var p=ps[i];p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;
x.fillStyle='rgba(95,122,40,.45)';x.beginPath();x.arc(p.x,p.y,p.r,0,6.3);x.fill();
for(var j=i+1;j<N;j++){var o=ps[j],dx=p.x-o.x,dy=p.y-o.y,d=dx*dx+dy*dy;if(d<17000){x.strokeStyle='rgba(85,107,47,'+(.22*(1-d/17000))+')';x.beginPath();x.moveTo(p.x,p.y);x.lineTo(o.x,o.y);x.stroke()}}}})(0)}
});
/* ripple + confetti */
D.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.btn');
if(b){var r=b.getBoundingClientRect(),s=Math.max(r.width,r.height)*2,rp=D.createElement('span');rp.className='mo-rip';rp.style.cssText='width:'+s+'px;height:'+s+'px;left:'+(e.clientX-r.left-s/2)+'px;top:'+(e.clientY-r.top-s/2)+'px';b.appendChild(rp);setTimeout(function(){rp.remove()},650)}
var a=e.target.closest&&e.target.closest('button[onclick^="add("]');if(a&&!lite)burst(e.clientX,e.clientY)});
function burst(cx,cy){var c=el('canvas','mo-conf'),g=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;var cols=['#556b2f','#5f7a28','#3f5023','#95a771','#b7c3a0','#d2dac2'],pp=[];
for(var i=0;i<40;i++){var an=Math.random()*6.28,sp=Math.random()*7+3;pp.push({x:cx,y:cy,vx:Math.cos(an)*sp,vy:Math.sin(an)*sp-4,w:Math.random()*7+4,h:Math.random()*4+3,r:Math.random()*6,vr:Math.random()*.4-.2,c:cols[i%6],l:1})}
(function f(){g.clearRect(0,0,c.width,c.height);var alive=0;pp.forEach(function(p){p.vy+=.22;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;p.l-=.014;if(p.l>0){alive++;g.save();g.globalAlpha=p.l;g.translate(p.x,p.y);g.rotate(p.r);g.fillStyle=p.c;g.fillRect(-p.w/2,-p.h/2,p.w,p.h);g.restore()}});alive?requestAnimationFrame(f):c.remove()})()}
}
if(D.body)init();else D.addEventListener('DOMContentLoaded',init);
})();
