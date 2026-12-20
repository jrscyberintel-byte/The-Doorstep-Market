/* The DoorStep Market: retail / wholesale buying mode.
   Stores the visitor's choice on their own device (key: dsm_mode) and prices every line accordingly.
   Pages use:  DSM.unit(p,qty)  DSM.rate(p,qty)  DSM.max()  DSM.mode()  DSM.choose()  */
(function(){
var K='dsm_mode',MIN=20000,MAXQ_W=999,MAXQ_R=99,
TIERS=[[50,15],[25,12],[10,8],[5,5]],MAXOFF=50;
function read(){try{var m=localStorage.getItem(K);return m==='wholesale'||m==='retail'?m:null}catch(e){return null}}
function write(m){try{localStorage.setItem(K,m)}catch(e){}}
var mode=read();
var fm=function(n){return Number(n).toLocaleString('en-KE',{maximumFractionDigits:0})};
function ok(p){var c=String(p[2]||'');return !(c==='Cars'||c==='Motorcycles'||/jewel/i.test(c))}
function base(p){return p[5]?Math.round(p[4]*(1-p[5]/100)):p[4]}
function rate(p,q){if(mode!=='wholesale'||!ok(p))return 0;q=q||1;for(var i=0;i<TIERS.length;i++)if(q>=TIERS[i][0])return TIERS[i][1];return 0}
function unit(p,q){var r=rate(p,q);if(!r)return base(p);return Math.max(Math.round(base(p)*(1-r/100)),Math.round(p[4]*(100-MAXOFF)/100))}
function hint(p){if(mode!=='wholesale')return'';return ok(p)?'<small class="ws-hint">Wholesale: 5+ units save 5%, 50+ save 15%</small>':'<small class="ws-hint">Retail price only (not sold at wholesale)</small>'}
function tiers(){return TIERS.slice().reverse()}
var css='.dsm-ov{position:fixed;inset:0;z-index:100001;background:rgba(32,36,25,.55);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto}'
+'.dsm-box{background:#fff;border:1px solid rgba(85,107,47,.25);border-radius:22px;max-width:760px;width:100%;padding:26px;box-shadow:0 24px 60px rgba(32,36,25,.35);color:#202419}'
+'.dsm-box h2{margin:0 0 6px;font-size:26px}.dsm-box p{margin:0 0 16px;color:#4a5238}'
+'.dsm-opts{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:640px){.dsm-opts{grid-template-columns:1fr}}'
+'.dsm-opt{text-align:left;cursor:pointer;border:2px solid rgba(85,107,47,.25);background:#f7f8f4;border-radius:18px;padding:18px;font:inherit;color:inherit}'
+'.dsm-opt:hover,.dsm-opt:focus-visible{border-color:#556b2f;background:#eef2e4;outline:none}.dsm-opt[aria-pressed=true]{border-color:#556b2f;background:#e6edd5}'
+'.dsm-opt b{display:block;font-size:19px;margin-bottom:6px}.dsm-opt ul{margin:8px 0 0;padding-left:18px;font-size:14px;color:#3b4230}.dsm-opt span.t{display:inline-block;background:#556b2f;color:#fff;border-radius:999px;padding:2px 10px;font-size:12px;margin-bottom:8px}'
+'.dsm-note{font-size:12.5px;color:#5b6347;margin-top:14px}.dsm-note a{color:#556b2f}'
+'.dsm-pill{cursor:pointer;border:1px solid rgba(85,107,47,.35);background:#eef2e4;color:#3f5023;border-radius:999px;padding:7px 14px;font:600 13px/1 inherit;white-space:nowrap}.dsm-pill:hover{background:#dfe8c8}'
+'.dsm-banner{margin:10px 0;padding:10px 16px;border-radius:14px;background:#eef2e4;border:1px solid rgba(85,107,47,.3);color:#33401f;font-size:14px}.dsm-banner a{color:#33401f;font-weight:700;cursor:pointer;text-decoration:underline}'
+'.ws-hint{display:block;color:#556b2f;font-weight:600;margin-top:2px}.dsm-tiers{width:100%;border-collapse:collapse;margin:8px 0;font-size:14px}.dsm-tiers td,.dsm-tiers th{padding:6px 8px;border-bottom:1px solid rgba(85,107,47,.18);text-align:left}'
+'.qi{width:62px;padding:4px 6px;border:1px solid rgba(85,107,47,.3);border-radius:8px;text-align:center;font:inherit}';
function style(){if(document.getElementById('dsm-css'))return;var s=document.createElement('style');s.id='dsm-css';s.textContent=css;document.head.appendChild(s)}
function choose(first){
 style();var prev=document.activeElement;
 var ov=document.createElement('div');ov.className='dsm-ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','dsm-t');
 ov.innerHTML='<div class="dsm-box"><h2 id="dsm-t">Welcome to The DoorStep Market\u2122</h2><p>How would you like to shop today?</p><div class="dsm-opts">'
 +'<button type="button" class="dsm-opt" data-m="retail" aria-pressed="'+(mode==='retail')+'"><span class="t">Retail</span><b>I am buying for myself or my home</b><ul><li>Buy one or a few items</li><li>Our everyday prices and deals</li><li>Order on WhatsApp, pay by M-Pesa</li></ul></button>'
 +'<button type="button" class="dsm-opt" data-m="wholesale" aria-pressed="'+(mode==='wholesale')+'"><span class="t">Wholesale</span><b>I am buying in bulk for a business or resale</b><ul><li>Volume discounts: 5% off from 5 units, up to 15% off from 50 units</li><li>Minimum order KSh '+fm(MIN)+'</li><li>Business invoice with your KRA PIN</li></ul></button></div>'
 +'<p class="dsm-note">You can switch at any time using the button at the top of the page. Wholesale terms are in our <a href="wholesale-terms-and-volume-discounts.html">Wholesale Terms</a>.</p></div>';
 document.body.appendChild(ov);document.documentElement.style.overflow='hidden';
 var btns=ov.querySelectorAll('.dsm-opt');btns[mode==='wholesale'?1:0].focus();
 function done(m){var changed=m!==mode;write(m);mode=m;document.documentElement.style.overflow='';ov.remove();if(prev&&prev.focus&&!first)try{prev.focus()}catch(e){}
  if(changed||first)location.reload()}
 btns.forEach(function(b){b.onclick=function(){done(b.dataset.m)}});
 ov.addEventListener('keydown',function(e){if(e.key==='Tab'){var f=[btns[0],btns[1]];var i=f.indexOf(document.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+2)%2].focus()}if(e.key==='Escape'&&!first&&mode){document.documentElement.style.overflow='';ov.remove()}});
}
function chrome(){
 style();var nav=document.querySelector('nav');
 if(nav&&!nav.querySelector('.dsm-pill')){var b=document.createElement('button');b.type='button';b.className='dsm-pill';b.setAttribute('aria-label','Switch between retail and wholesale shopping');b.textContent=(mode==='wholesale'?'Wholesale':'Retail')+' \u25be';b.onclick=function(){choose(false)};
  var ref=nav.querySelector('#cb,.cartlink');ref?nav.insertBefore(b,ref):nav.appendChild(b)}
 if(mode==='wholesale'){var host=document.querySelector('.w')||document.querySelector('main');
  if(host&&!document.querySelector('.dsm-banner')){var d=document.createElement('div');d.className='dsm-banner';d.innerHTML='<b>Wholesale pricing is on.</b> 5+ units save 5%, 10+ save 8%, 25+ save 12%, 50+ save 15%. Minimum order KSh '+fm(MIN)+'. Vehicles and jewellery are sold at retail prices. <a onclick="DSM.choose(false)">Switch to retail</a>';host.insertBefore(d,host.firstChild)}}
}
window.DSM={mode:function(){return mode||'retail'},isWholesale:function(){return mode==='wholesale'},ok:ok,base:base,rate:rate,unit:unit,hint:hint,tiers:tiers,min:MIN,max:function(){return mode==='wholesale'?MAXQ_W:MAXQ_R},choose:choose,fm:fm};
function prefetch(){var c=navigator.connection;if(c&&(c.saveData||/2g/.test(c.effectiveType||'')))return;
 ['product.html','checkout.html'].forEach(function(h){if(location.pathname.slice(-h.length)===h)return;var l=document.createElement('link');l.rel='prefetch';l.href=h;document.head.appendChild(l)})}
function boot(){chrome();if(!mode)choose(true);(window.requestIdleCallback||function(f){setTimeout(f,1500)})(function(){if(document.readyState==='complete')prefetch();else addEventListener('load',prefetch,{once:true})})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
addEventListener('storage',function(e){if(e.key===K)location.reload()});
})();
