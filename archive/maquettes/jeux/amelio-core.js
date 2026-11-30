/* Améliorations de la Collection injectées dans la maquette validée (partagé par ameliorations.html et ecrin-arcane.html). */
const CSS=`
/* --- couleurs --- */
html.on-bg .app{background:radial-gradient(1200px 700px at 62% -12%,#1d3052 0,#0e182c 42%,#070b15 100%)!important}
html.on-bg .app:after{content:"";position:absolute;inset:0;pointer-events:none;z-index:7;background:radial-gradient(ellipse at 50% 40%,transparent 55%,#00000070 100%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.06'/%3E%3C/svg%3E")}
html.on-surf .hero{margin:16px 20px 6px;border-radius:20px;background:linear-gradient(160deg,#17264400,#162540 30%,#0d1729);border:1px solid #c8a84e3a;box-shadow:0 22px 50px #0009,inset 0 1px 0 #ffffff12}
html.on-surf .hero .side .spark,html.on-surf .hero .side .summon{background:#0a1220;box-shadow:inset 0 2px 8px #0008;border-color:#c8a84e30}
html.on-surf .shelf{margin:0 20px 16px;padding:14px 18px 18px;border-radius:18px;background:linear-gradient(180deg,#13203a,#0e182b);border:1px solid #c8a84e22;box-shadow:0 14px 34px #0007,inset 0 1px 0 #ffffff0a}
html.on-surf .shelf .c{box-shadow:0 10px 22px #000c}
html.on-surf .page#car .main>*:first-child{background:linear-gradient(180deg,#0f1a2f,#0b1423);border-right:1px solid #c8a84e30;box-shadow:8px 0 24px #0006}
html.on-gold .eyebrow,html.on-gold .side h5,html.on-gold .shelf header small{color:#a8966a!important}
html.on-gold .mp>b{color:#c3b48c}
html.on-gold .shelf .more,html.on-gold .x-act{color:#ffe9a8!important;border-color:#e8c973!important;box-shadow:0 0 0 1px #e8c97355,0 0 18px #e8c97340;background:linear-gradient(160deg,#e8c97330,#a8893a18)!important}
html.on-setc .mp .shell{background:linear-gradient(160deg,color-mix(in srgb,var(--sc) 55%,#fff),var(--sc) 50%,color-mix(in srgb,var(--sc) 45%,#000))!important}
html.on-setc .mp .fill{background:linear-gradient(180deg,color-mix(in srgb,var(--sc) 85%,#fff3),color-mix(in srgb,var(--sc) 65%,#0008))!important}
html.on-setc .mp .fill:before{background:radial-gradient(ellipse 14px 7px at 14px 7px,color-mix(in srgb,var(--sc) 85%,#fff3) 98%,transparent) repeat-x!important;background-size:28px 14px!important}
html.on-setc .mp>b{color:color-mix(in srgb,var(--sc) 60%,#fff)!important}
html.on-dom .hero .spot{filter:drop-shadow(0 0 26px #c05cff99) drop-shadow(0 0 60px #c05cff44)}
html.on-dom .hero .spot:before{content:"";position:absolute;left:50%;top:45%;width:340px;height:340px;transform:translate(-50%,-50%);background:radial-gradient(circle,#c05cff33,transparent 65%);pointer-events:none;animation:xBreath 4s ease-in-out infinite}
html.on-mint{--ok:#6fe3b5}
html.on-mint .dn,html.on-mint .neg{color:#ff8a7a!important}
html.on-grid .shelf header{margin-bottom:12px}
html.on-grid .page .main{scroll-padding:20px}
/* --- disposition --- */
.x-sum,.x-cnt,.x-head,.x-insp,.x-ind,.x-new,.x-vitb{display:none}
html.on-rail .rail{width:84px}html.on-rail .rail:hover{width:216px}
html.on-rail .x-cnt{display:inline;margin-left:auto;margin-right:14px;font:700 11px "Source Sans 3";color:var(--r5);opacity:0;transition:opacity .15s}
html.on-rail .rail:hover .x-cnt{opacity:1}
html.on-rail .x-sum{display:flex;align-items:center;gap:10px;padding:8px 0 8px 18px;white-space:nowrap;overflow:hidden;border-top:1px solid #c8a84e22;margin-top:4px}
.x-sum .rg{width:42px;height:42px;flex:none;border-radius:50%;background:conic-gradient(var(--g4) 33%,#2a3a55 0);display:grid;place-items:center;position:relative}
.x-sum .rg:before{content:"";position:absolute;inset:4px;border-radius:50%;background:#070a12}
.x-sum .rg b{position:relative;font:700 11px Cinzel;color:var(--g4)}
.x-sum>div{opacity:0;transition:opacity .15s}html.on-rail .rail:hover .x-sum>div{opacity:1}
.x-sum small{display:block;font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--r5)}.x-sum strong{font:700 15px Cinzel;color:var(--r1)}.x-sum em{font-style:normal;font-size:11px;color:var(--ok);margin-left:6px}
html.on-tab .x-ind{display:block;position:absolute;left:0;width:3px;height:24px;background:var(--g4);box-shadow:0 0 12px var(--g4);transition:top .35s cubic-bezier(.6,0,.2,1);z-index:2}
html.on-tab .rail a.act:before{display:none}
html.on-head .x-head{display:flex;align-items:center;gap:14px;height:58px;padding:0 22px;border-bottom:1px solid #c8a84e26;background:linear-gradient(180deg,#0c1526ee,#0a122000);position:sticky;top:0;z-index:6;backdrop-filter:blur(6px)}
.x-head h2{font:700 21px Cinzel;color:var(--g4);letter-spacing:.04em}
.x-head .cr{font-size:12.5px;color:var(--r5)}.x-head .cr b{color:var(--r3);font-weight:600}
.x-head .gr{flex:1}
.x-head .k{display:flex;align-items:center;gap:8px;width:260px;padding:7px 12px;border-radius:9px;border:1px solid #c8a84e33;background:#0a1220;color:var(--r5);font-size:12.5px}.x-head .k kbd{margin-left:auto;font:600 10px "JetBrains Mono";border:1px solid #c8a84e55;border-radius:4px;padding:1px 5px}
.x-act{font:700 12.5px "Source Sans 3";color:var(--g4);border:1px solid #c8a84e66;border-radius:9px;padding:7px 12px;background:none;cursor:pointer}
html.on-insp.on-ion .x-insp{display:flex}

.x-insp{position:absolute;right:0;top:0;bottom:0;width:300px;z-index:9;flex-direction:column;gap:12px;padding:18px;background:linear-gradient(180deg,#111d33,#0a1220);border-left:1px solid #c8a84e44;box-shadow:-20px 0 40px #0008;animation:xSlide .3s ease}
.x-insp img{width:100%;border-radius:12px;box-shadow:0 14px 30px #000c}
.x-insp h3{font:700 18px Cinzel;color:var(--r1)}.x-insp .s{font-size:12px;color:var(--r5)}
.x-insp .q{display:flex;align-items:center;gap:10px}.x-insp .q button{width:32px;height:32px;border-radius:8px;border:1px solid #c8a84e55;color:var(--g4);font:700 16px "Source Sans 3"}.x-insp .q b{font:700 20px Cinzel;color:var(--r1);min-width:24px;text-align:center}
.x-insp .pr{display:flex;justify-content:space-between;font-size:13px;color:var(--r4)}.x-insp .pr b{color:var(--g4);font:700 15px Cinzel}
.x-insp .x-x{position:absolute;top:10px;right:12px;color:var(--r5);font-size:18px;cursor:pointer}
.x-insp .x-act{width:100%;text-align:center}
html.on-vitm .rail,html.on-vitm .x-head,html.on-vitm .hero .side{display:none!important}
html.on-vitm .x-vitb{display:block;position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:9;font:700 11px Cinzel;letter-spacing:.16em;background:#0a1220cc;border:1px solid #c8a84e66;color:var(--g4);padding:5px 14px;border-radius:99px}
html.on-vitm .shelf .c{transform:scale(1.04)}
/* --- animations --- */
html.on-tab .page.on .main{animation:xIn .38s cubic-bezier(.2,.7,.2,1)}
html.on-casc .x-cs{animation:xCard .5s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(var(--i)*28ms)}
html.on-holo .c{transition:transform .2s,filter .2s}
html.on-holo .c:hover{transform:translateY(-5px) scale(1.03);filter:brightness(1.08) saturate(1.2) drop-shadow(0 12px 18px #000c)}
html.on-holo .c.holo:hover{animation:xHolo 1.6s linear infinite}
.x-skel{position:absolute;inset:0;z-index:8;padding:80px 30px;display:grid;grid-template-columns:repeat(6,1fr);gap:16px;align-content:start;background:#0a1220;transition:opacity .3s}
.x-skel i{height:200px;border-radius:10px;background:linear-gradient(100deg,#16243c 30%,#2a3a55 45%,#e8c97333 50%,#2a3a55 55%,#16243c 70%);background-size:300% 100%;animation:xShim 1.1s linear infinite}
.x-skel i.w{grid-column:span 6;height:150px}
html.on-new .x-new{display:block;position:absolute;top:-8px;left:50%;transform:translateX(-50%);z-index:4;font:800 9px "Source Sans 3";letter-spacing:.16em;text-transform:uppercase;color:var(--r9);background:linear-gradient(160deg,#7ff0c4,#2fbf87);padding:2px 8px;border-radius:99px;box-shadow:0 2px 8px #0008;animation:xPop .5s both .6s}
.x-fly{position:fixed;z-index:30;width:120px;border-radius:8px;box-shadow:0 20px 40px #000c,0 0 30px #e8c97366;pointer-events:none}
.x-burst{position:fixed;z-index:31;width:10px;height:10px;border-radius:50%;pointer-events:none;box-shadow:0 0 0 2px #e8c973;animation:xBurst .6s ease-out forwards}
.x-bump{animation:xBump .5s ease}
.x-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:32;display:flex;align-items:center;gap:12px;padding:8px 10px 8px 8px;border-radius:12px;background:#111d33;border:1px solid #c8a84e66;box-shadow:0 14px 34px #000c;font-size:13px;color:var(--r3);animation:xUp .35s ease}
.x-toast img{width:36px;border-radius:4px}.x-toast b{color:var(--r1)}.x-toast button{color:var(--g4);font-weight:700;margin-left:10px;border:1px solid #c8a84e55;border-radius:8px;padding:5px 10px}
.x-rain{position:absolute;inset:0;z-index:20;pointer-events:none;overflow:hidden}
.x-rain i{position:absolute;top:-20px;width:7px;height:8px;clip-path:var(--hex);background:linear-gradient(160deg,#fff3c4,#e8c973,#a8893a);animation:xFall linear forwards}
.x-done{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);z-index:21;text-align:center;padding:20px 40px;border-radius:18px;background:radial-gradient(circle at 50% 0,#3a2f14,#0e182b);border:1px solid var(--g4);box-shadow:0 0 60px #e8c97366,0 30px 60px #000c;animation:xPop .5s both}
.x-done b{display:block;font:700 30px Cinzel;color:var(--g4)}.x-done small{color:var(--r3);font-size:13px}.x-done .hx{width:70px;height:80px;margin:0 auto 10px;clip-path:var(--hex);background:linear-gradient(160deg,#fff3c4,#e8c973,#a8893a);display:grid;place-items:center;font:700 22px Cinzel;color:var(--r9)}
.x-modal{position:absolute;inset:0;z-index:22;background:#04070dcc;display:grid;place-items:center;animation:xFade .25s}
.x-modal .bx{width:460px;background:#111d33;border:1px solid #c8a84e66;border-radius:18px;padding:22px 26px;box-shadow:0 30px 60px #000c}
.x-modal h3{font:700 19px Cinzel;color:var(--g4);margin-bottom:12px}
.x-modal .kr{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #ffffff0d;font-size:13.5px;color:var(--r3)}
.x-modal kbd{font:700 11px "JetBrains Mono";border:1px solid #c8a84e66;color:var(--g4);border-radius:5px;padding:2px 7px}
.x-empty{text-align:center}.x-empty .il{width:120px;height:138px;margin:0 auto 14px;clip-path:var(--hex);background:linear-gradient(160deg,#e8c97355,#2a3a55);display:grid;place-items:center;position:relative}
.x-empty .il:before{content:"";position:absolute;inset:3px;clip-path:var(--hex);background:radial-gradient(circle at 50% 30%,#1d2c47,#0a1220)}
.x-empty .il span{position:relative;font-size:46px;animation:xFloat 3s ease-in-out infinite}
.x-empty p{color:var(--r4);font-size:13.5px;margin:6px 0 16px}
@keyframes xIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes xCard{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}
@keyframes xHolo{0%{filter:brightness(1.1) saturate(1.3) hue-rotate(0deg) drop-shadow(0 12px 18px #000c)}100%{filter:brightness(1.1) saturate(1.3) hue-rotate(360deg) drop-shadow(0 12px 18px #000c)}}
@keyframes xShim{from{background-position:150% 0}to{background-position:-150% 0}}
@keyframes xPop{from{opacity:0;transform:translate(-50%,-50%) scale(.6)}to{opacity:1}}
@keyframes xBurst{to{transform:scale(7);opacity:0}}
@keyframes xBump{40%{transform:scale(1.35);color:#fff3c4;text-shadow:0 0 12px #e8c973}}
@keyframes xUp{from{opacity:0;transform:translate(-50%,20px)}}
@keyframes xFall{to{transform:translateY(820px) rotate(540deg)}}
@keyframes xFade{from{opacity:0}}
@keyframes xSlide{from{transform:translateX(40px);opacity:0}}
@keyframes xBreath{50%{opacity:.5;transform:translate(-50%,-50%) scale(1.1)}}
@keyframes xFloat{50%{transform:translateY(-8px)}}
html.on-new .shelf .c{position:relative}
@media (prefers-reduced-motion:reduce){html *{animation:none!important;transition:none!important}}
`;
const SETC={'Origins':'#e2463a','Proving Grounds':'#e8c973','Radiance':'#5fb0ff','Spiritforged':'#3fd394','Unleashed':'#b48cff','Vendetta':'#ff6b8a'};
let D=null,W=null;
function cls(){if(!D)return;const h=D.documentElement;
  [...h.classList].filter(c=>c.startsWith('on-')&&c!=='on-ion'&&c!=='on-vitm').forEach(c=>h.classList.remove(c));
  if(after)ON.forEach(k=>h.classList.add('on-'+k));
  if(!after){h.classList.remove('on-ion','on-vitm');}
  $('tag').className='tag '+(after?'ap':'av');$('tag').textContent=after?'APRÈS':'AVANT';
}
function inject(){
  D=fr.contentDocument;W=fr.contentWindow;if(!D||!D.querySelector('#nav'))return;
  const s=D.createElement('style');s.textContent=(window.FRAME_BASE||`body{padding:0!important;margin:0!important;overflow:hidden!important}body>h1,.intro,.nav,.notes{display:none!important}.page{display:none!important;margin:0!important}.page.on{display:block!important}.app{height:100vh!important;border:0!important;border-radius:0!important}`)+CSS+(window.EXTRA_CSS||'');D.head.appendChild(s);
  /* rail : compteurs, résumé, repère */
  D.querySelectorAll('.rail').forEach(r=>{
    const cnt={collection:'932',cartes:'1408'};
    r.querySelectorAll('a[data-k]').forEach(a=>{if(cnt[a.dataset.k])a.insertAdjacentHTML('beforeend',`<span class="x-cnt">${cnt[a.dataset.k]}</span>`);});
    r.querySelector('.scan')?.insertAdjacentHTML('beforebegin',`<div class="x-sum"><span class="rg"><b>33%</b></span><div><small>Valeur</small><strong>1 284 €</strong><em>+42 €</em></div></div>`);
    r.insertAdjacentHTML('beforeend','<i class="x-ind"></i>');
  });
  /* en-tête commun */
  D.querySelectorAll('.page').forEach(p=>{const m=p.querySelector('.main');if(!m)return;const car=p.id==='car';
    m.insertAdjacentHTML('afterbegin',`<header class="x-head"><h2>${car?'Cartes':'Collection'}</h2><span class="cr">RiftMancer › <b>${car?'Atelier · toutes les cartes':'Salle du trésor'}</b></span><span class="gr"></span><span class="k">⌕ Rechercher…<kbd>Ctrl K</kbd></span>${car?'<button class="x-act">♥ Manquantes → Souhaits</button>':'<button class="x-act">＋ Ajouter des cartes</button>'}</header>`);
    p.querySelector('.app').insertAdjacentHTML('beforeend',`<aside class="x-insp"></aside><span class="x-vitb">Mode Vitrine · F pour quitter</span>`);
  });
  /* couleur par extension */
  D.querySelectorAll('.mp').forEach(mp=>{const n=mp.querySelector(':scope>b')?.textContent.trim();if(SETC[n])mp.style.setProperty('--sc',SETC[n]);});
  /* nouveau sur les derniers ajouts */
  const sh=D.querySelector('.shelf');sh&&[...sh.querySelectorAll('.c')].slice(0,4).forEach(c=>c.insertAdjacentHTML('beforeend','<span class="x-new">nouveau</span>'));
  /* changement d'onglet */
  D.querySelectorAll('#nav [data-p]').forEach(b=>b.addEventListener('click',()=>setTimeout(onShow,0)));
  /* inspecteur : clic simple = inspecteur, double-clic = Reliquaire */
  let pass=false,tm=null;
  D.addEventListener('click',e=>{
    if(pass||!after||!ON.has('insp'))return;
    if(e.target.closest('.zoom,.x-insp,.rail,.x-head'))return;
    const c=e.target.closest('.main .c');if(!c)return;
    e.stopPropagation();e.preventDefault();
    clearTimeout(tm);const tgt=e.target;
    if(e.detail>=2){pass=true;tgt.click();pass=false;D.documentElement.classList.remove('on-ion');return;}
    tm=setTimeout(()=>openInsp(c,tgt),220);
  },true);
  D.addEventListener('keydown',key);
  cls();onShow();
}
function openInsp(c,tgt){const img=c.querySelector('img');if(!img)return;const p=D.querySelector('.page.on .x-insp');
  const id=img.src.split('/').pop().replace('.webp','');const q=1+(id.length%3),pr=((id.charCodeAt(4)%40)+3)/2;
  p.innerHTML=`<span class="x-x">✕</span><img src="${img.src.replace('/thumbs/','/')}"><div><h3>${img.alt||'Carte'}</h3><div class="s">${id.toUpperCase()}</div></div>
   <div class="q"><button data-q="-1">−</button><b>${q}</b><button data-q="1">＋</button><span class="s">exemplaires</span></div>
   <div class="pr"><span>Prix unitaire</span><b>${pr.toFixed(2).replace('.',',')} €</b></div><div class="pr"><span>Variation 7 j</span><span style="color:var(--ok)">+4,2 %</span></div>
   <button class="x-act" data-rel>Ouvrir le Reliquaire</button><span class="s" style="text-align:center">double-clic sur une carte = Reliquaire directement</span>`;
  D.documentElement.classList.add('on-ion');
  p.onclick=e=>{if(e.target.closest('.x-x'))D.documentElement.classList.remove('on-ion');
    const qb=e.target.closest('[data-q]');if(qb){const b=p.querySelector('.q b');b.textContent=Math.max(0,+b.textContent+ +qb.dataset.q);b.classList.remove('x-bump');void b.offsetWidth;b.classList.add('x-bump');}
    if(e.target.closest('[data-rel]')){D.documentElement.classList.remove('on-ion');const o=tgt;setTimeout(()=>{fr.contentWindow.__pass=true;o.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:2}));},50);}};
}
function key(e){if(!after)return;if(e.key==='f'||e.key==='F'){if(ON.has('vit'))D.documentElement.classList.toggle('on-vitm');}if(e.key==='?'&&ON.has('keys'))demo('keys');}
function onShow(){if(!D)return;const pg=D.querySelector('.page.on');if(!pg)return;
  /* repère du rail */
  const r=pg.querySelector('.rail'),a=r?.querySelector('a.act')||r?.querySelector(`a[data-k="${pg.id==='car'?'cartes':'collection'}"]`),ind=r?.querySelector('.x-ind');
  if(a&&ind)ind.style.top=(a.offsetTop+10)+'px';
  if(!after)return;
  /* chargement doré */
  if(ON.has('skel')){const m=pg.querySelector('.app');const sk=D.createElement('div');sk.className='x-skel';sk.innerHTML='<i class="w"></i>'+'<i></i>'.repeat(12);m.appendChild(sk);setTimeout(()=>{sk.style.opacity=0;setTimeout(()=>sk.remove(),300);},420);}
  /* cascade */
  if(ON.has('casc'))setTimeout(()=>{[...pg.querySelectorAll('.main .c')].slice(0,60).forEach((c,i)=>{c.classList.remove('x-cs');void c.offsetWidth;c.style.setProperty('--i',Math.min(i,30));c.classList.add('x-cs');});},ON.has('skel')?430:0);
  /* chiffres qui défilent */
  if(ON.has('count')&&pg.id==='col')pg.querySelectorAll('.medal b').forEach(b=>{const t=b.dataset.t||(b.dataset.t=b.textContent);const n=parseInt(t.replace(/\D/g,''));const suf=t.replace(/[\d\s ]/g,'');const t0=performance.now();
    const f=now=>{const k=Math.min(1,(now-t0)/1100),e=1-Math.pow(1-k,3);b.textContent=Math.round(n*e).toLocaleString('fr-FR')+suf;if(k<1)W.requestAnimationFrame(f);else b.textContent=t;};W.requestAnimationFrame(f);});
}
function demo(k){if(!D||!after)return;const pg=D.querySelector('.page.on'),app=pg.querySelector('.app');
  if(k==='tab'){D.querySelector(`#nav [data-p="${pg.id==='col'?'car':'col'}"]`).click();return;}
  if(k==='vit'){D.documentElement.classList.toggle('on-vitm');return;}
  if(k==='keys'){app.insertAdjacentHTML('beforeend',`<div class="x-modal"><div class="bx"><h3>Raccourcis</h3>${[['Ctrl K','Rechercher'],['F','Mode Vitrine'],['1 · 2 · 3','Collection · Cartes · Souhaits'],['S','Scanner'],['← →','Carte précédente / suivante'],['Échap','Fermer'],['?','Cette aide']].map(([a,b])=>`<div class="kr"><span>${b}</span><kbd>${a}</kbd></div>`).join('')}</div></div>`);app.querySelector('.x-modal').onclick=e=>e.currentTarget.remove();return;}
  if(k==='empty'){app.insertAdjacentHTML('beforeend',`<div class="x-modal"><div class="bx x-empty"><div class="il"><span>🤝</span></div><h3>Aucun prêt en cours</h3><p>Prête une carte à un ami du Cercle : elle reste dans ta collection, marquée « chez Hugo », et tu reçois un rappel.</p><button class="x-act">＋ Prêter une carte</button></div></div>`);app.querySelector('.x-modal').onclick=e=>{if(e.target===e.currentTarget)e.currentTarget.remove();};return;}
  if(k==='full'){const rain=D.createElement('div');rain.className='x-rain';rain.innerHTML=Array.from({length:70},(_,i)=>`<i style="left:${(i*37)%100}%;animation-duration:${1.6+(i%7)*.3}s;animation-delay:${(i%10)*.08}s;transform:scale(${.6+(i%5)*.25})"></i>`).join('');app.appendChild(rain);
    app.insertAdjacentHTML('beforeend',`<div class="x-done"><div class="hx">100%</div><b>Spiritforged complète !</b><small>288 / 288 cartes · badge « Collectionneur » débloqué</small></div>`);
    const mp=[...pg.querySelectorAll('.mp')].find(m=>/Spiritforged/.test(m.textContent));if(mp){const f=mp.querySelector('.fill');f&&(f.style.transition='height 1.2s',f.style.height='100%');mp.classList.add('done');const pc=mp.querySelector('.pct b');pc&&(pc.textContent='100%');}
    setTimeout(()=>{rain.remove();app.querySelector('.x-done')?.remove();},3600);return;}
  if(k==='add'){
    if(pg.id!=='col'){D.querySelector('#nav [data-p="col"]').click();setTimeout(()=>demo('add'),500);return;}
    const src='../../public/cards/sfd-020a-221.webp';
    const tr=window.FLY_TARGET?window.FLY_TARGET():(pg.querySelector('.rail a[data-k="collection"] .hx')||pg.querySelector('.rail')).getBoundingClientRect();
    if(ON.has('fly')){const im=D.createElement('img');im.className='x-fly';im.src=src;D.body.appendChild(im);const W0=W.innerWidth/2-60,H0=W.innerHeight/2-90;
      im.animate([{transform:`translate(${W0}px,${H0}px) scale(1.3) rotate(0deg)`,opacity:0},{transform:`translate(${W0}px,${H0-40}px) scale(1.3) rotate(-4deg)`,opacity:1,offset:.3},{transform:`translate(${tr.left-40}px,${tr.top-70}px) scale(.18) rotate(12deg)`,opacity:.9}],{duration:1000,easing:'cubic-bezier(.5,0,.3,1)'}).finished.then(()=>{im.remove();
        const b=D.createElement('i');b.className='x-burst';b.style.left=(tr.left+tr.width/2-5)+'px';b.style.top=(tr.top+tr.height/2-5)+'px';D.body.appendChild(b);setTimeout(()=>b.remove(),700);
        pg.querySelectorAll('.medal b').forEach((m,i)=>{if(i===0){m.textContent='933';m.dataset.t='933';m.classList.remove('x-bump');void m.offsetWidth;m.classList.add('x-bump');}});
        const xc=pg.querySelector('.rail a[data-k="collection"] .x-cnt');xc&&(xc.textContent='933');
        const mp=[...pg.querySelectorAll('.mp')].find(m=>/Spiritforged/.test(m.textContent));if(mp){const f=mp.querySelector('.fill');if(f){f.style.transition='height .9s';f.style.height=(parseFloat(f.style.height)||34)+4+'%';}mp.querySelector('.hx').classList.add('x-bump');}
        window.ON_ADDED&&window.ON_ADDED();toast(src);});}
    else toast(src);
  }
}
function toast(src){if(!ON.has('toast'))return;D.querySelector('.x-toast')?.remove();const t=D.createElement('div');t.className='x-toast';t.innerHTML=`<img src="${src.replace('/cards/','/cards/thumbs/')}"><span><b>Ajoutée à ta collection</b><br>Spiritforged · ×1 · FR</span><button>Annuler</button>`;D.body.appendChild(t);t.querySelector('button').onclick=()=>t.remove();setTimeout(()=>t.remove(),4200);}

