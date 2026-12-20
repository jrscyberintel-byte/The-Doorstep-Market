/* The DoorStep Market cookie consent.
   Essential storage always runs. Analytics and marketing stay OFF until the visitor opts in.
   Other scripts can check:  DSMConsent.has('analytics')  /  DSMConsent.has('marketing')
   or listen for the 'dsm-consent' event, and only then load Google Analytics, Meta Pixel, etc. */
(function(){
  var KEY='dsm_consent',VER=1,D=document;
  function read(){try{var v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&v.v===VER)return v}catch(e){}
    try{var m=D.cookie.match(/(?:^|; )dsm_consent=([^;]*)/);if(m){var c=JSON.parse(decodeURIComponent(m[1]));if(c&&c.v===VER)return c}}catch(e){}return null}
  function save(a,m){var r={v:VER,analytics:!!a,marketing:!!m,ts:new Date().toISOString()};
    try{localStorage.setItem(KEY,JSON.stringify(r))}catch(e){}
    try{D.cookie=KEY+'='+encodeURIComponent(JSON.stringify(r))+'; max-age=31536000; path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')}catch(e){}
    try{window.dispatchEvent(new CustomEvent('dsm-consent',{detail:r}))}catch(e){}return r}
  var api=window.DSMConsent={get:read,has:function(c){var r=read();return !!(r&&r[c])},open:function(){show(true)}};
  var box;
  function close(){if(box){box.remove();box=null}}
  function show(force){
    if(box)return;if(!force&&read())return;
    var cur=read()||{};
    box=D.createElement('div');box.className='ck';box.setAttribute('role','dialog');box.setAttribute('aria-live','polite');box.setAttribute('aria-label','Cookie preferences');
    box.innerHTML='<div class="ck-in"><div class="ck-t"><b>Your privacy choices</b><p>We use essential storage to run the store (your cart and sign-in). With your permission we may also use analytics and marketing cookies. They are off unless you switch them on. See our <a href="cookie-policy.html">Cookie Policy</a> and <a href="privacy-policy.html">Privacy Policy</a>.</p></div>'+
    '<div class="ck-opts" hidden><label><input type="checkbox" checked disabled> <span><b>Essential</b> (always on): cart, sign-in, security</span></label><label><input type="checkbox" id="ck-an"'+(cur.analytics?' checked':'')+'> <span><b>Analytics</b>: helps us improve the store</span></label><label><input type="checkbox" id="ck-mk"'+(cur.marketing?' checked':'')+'> <span><b>Marketing</b>: ads and offers measurement</span></label></div>'+
    '<div class="ck-b"><button type="button" class="ck-btn ck-sec" id="ck-no">Decline non-essential</button><button type="button" class="ck-btn ck-sec" id="ck-cu">Customise</button><button type="button" class="ck-btn ck-pri" id="ck-yes">Accept all</button></div></div>';
    D.body.appendChild(box);
    var opts=box.querySelector('.ck-opts'),cu=box.querySelector('#ck-cu');
    box.querySelector('#ck-yes').onclick=function(){save(true,true);close()};
    box.querySelector('#ck-no').onclick=function(){save(false,false);close()};
    cu.onclick=function(){if(opts.hidden){opts.hidden=false;cu.textContent='Save my choices'}else{save(box.querySelector('#ck-an').checked,box.querySelector('#ck-mk').checked);close()}};
    if(force){opts.hidden=false;cu.textContent='Save my choices'}
  }
  function hook(){
    D.querySelectorAll('[data-cookie-settings]').forEach(function(b){b.onclick=function(e){e.preventDefault();show(true)}});
    if(!D.querySelector('[data-cookie-settings-auto]')){
      var host=D.querySelector('.footerlinks')||D.querySelector('.bottom');
      if(host){var a=D.createElement('a');a.href='#';a.textContent='Cookie settings';a.setAttribute('data-cookie-settings-auto','');a.onclick=function(e){e.preventDefault();show(true)};host.appendChild(a)}
    }
    show(false);
  }
  if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',hook);else hook();
})();
