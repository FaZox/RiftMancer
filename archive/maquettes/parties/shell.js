/* Base commune des maquettes « parties ». Données de démo seulement (prix, exemplaires, decks, matchs… simulés). */
const ROOT='../../../public/', T=ROOT+'cards/thumbs/', F=ROOT+'cards/', S=ROOT+'sym/';
const DOMS=[['fury','Fureur'],['calm','Calme'],['mind','Esprit'],['body','Corps'],['chaos','Chaos'],['order','Ordre']];
const DOMC={fury:'#e2463a',calm:'#3fb27f',mind:'#3a8fd9',body:'#e8863a',chaos:'#9b5de5',order:'#e3c04a',colorless:'#8a93a6'};
const DOMN={...Object.fromEntries(DOMS),colorless:'Incolore'};
const RARS=[['common','Commune','rarity-common.png','#8a93a6'],['uncommon','Peu commune','rarity-uncommon.png','#3fb27f'],['rare','Rare','rarity-rare.png','#3a8fd9'],['epic','Épique','rarity-epic.png','#b06bff'],['showcase','Showcase','rarity-special.png','#e8c973']];
const RAN=Object.fromEntries(RARS.map(r=>[r[0],r[1]])), RAF=Object.fromEntries(RARS.map(r=>[r[0],r[2]])), RAC=Object.fromEntries(RARS.map(r=>[r[0],r[3]]));
const TYN={unit:'Unité',spell:'Sort',gear:'Équipement',legend:'Légende',rune:'Rune',battlefield:'Champ de bataille'};
const esc=s=>String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const hash=s=>[...s].reduce((a,ch)=>(a*31+ch.charCodeAt(0))>>>0,7);
const mixh=s=>{let h=hash(s);h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return h>>>0;};
const euro=(v,d=2)=>v==null?'—':v.toLocaleString('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:d,maximumFractionDigits:d});
const pctS=v=>v==null||!isFinite(v)?'—':`${v>0?'+':v<0?'−':''}${Math.abs(v).toFixed(1).replace('.',',')} %`;
const sgnE=(v,d=2)=>`${v>=0?'+':'−'}${euro(Math.abs(v),d)}`;
const chgC=v=>v==null?'':v>=0?'up':'dn';
const domIco=(d,cls='')=>`<img class="ico ${cls}" src="${S}${d==='rainbow'?'wild':d}.svg" alt="${DOMN[d]||d}" title="${DOMN[d]||d}">`;
const rarIco=(r,cls='')=>RAF[r]?`<img class="ico ${cls}" src="${S}${RAF[r]}" alt="${RAN[r]}" title="${RAN[r]}">`:'';
const typeIco=(c,cls='')=>`<span class="mask ${cls}" style="--m:url(${S}${(c.st||[]).includes('champion')?'type-champion.png':'type-'+(c.t||'unit')+'.png'})"></span>`;
const mightIco=()=>`<span class="mask" style="--m:url(${S}might.svg)"></span>`;
const PACK=c=>c==='OGS'?null:`${ROOT}sets/${c.toLowerCase()}.webp`;
const packImg=(code,cls='pk')=>PACK(code)?`<img class="${cls}" src="${PACK(code)}" alt="">`:`<span class="emb">${code}</span>`;
const dc=c=>DOMC[(c.d||[])[0]]||DOMC.colorless;
const byId=Object.fromEntries(CARDS.map(c=>[c.id,c]));
const SETN={};CARDS.forEach(c=>SETN[c.s]=c.sn);
const SETORD=[...new Set(CARDS.map(c=>c.s))];
const fmtTx=t=>esc(t||'').replace(/\[([A-Z][A-Za-z'-]+(?: \d+)?)\]/g,'<b style="color:var(--g4)">$1</b>').replace(/\[(\d+)\]/g,'<span class="en">$1</span>').replace(/\((fury|calm|mind|body|chaos|order|rainbow)\)/g,(m,d)=>domIco(d,'sm')).replace(/\(might\)/g,mightIco()).replace(/\(exhaust\)/g,'⟲');
const spark=(h,w=80,hh=22,col)=>{const mn=Math.min(...h),mx=Math.max(...h),r=mx-mn||1;return `<svg viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none" style="width:${w}px;height:${hh}px"><polyline points="${h.map((v,k)=>`${(k/(h.length-1)*w).toFixed(1)},${(hh-2-(v-mn)/r*(hh-4)).toFixed(1)}`).join(' ')}" fill="none" stroke="${col||(h[h.length-1]>=h[0]?'#7fd6a4':'#ff8a80')}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;};
const areaSvg=(series,{h=180,col='#e8c973',id='a'+Math.random().toString(36).slice(2,7),mark=null}={})=>{const n=series.length,mn=Math.min(...series)*.97,mx=Math.max(...series)*1.02,W=1000;const xy=series.map((v,k)=>[(k/(n-1)*W).toFixed(1),(h-(v-mn)/(mx-mn||1)*(h-10)).toFixed(1)]);const line=xy.map(p=>p.join(',')).join(' ');
  return `<svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px;display:block"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>${[.25,.5,.75].map(f=>`<line x1="0" x2="${W}" y1="${h*f}" y2="${h*f}" stroke="#2a3a5577" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>`).join('')}<polygon points="0,${h} ${line} ${W},${h}" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="${col}" stroke-width="2.2" vector-effect="non-scaling-stroke"/>${mark!=null?`<line x1="${xy[mark][0]}" x2="${xy[mark][0]}" y1="0" y2="${h}" stroke="#fff8" vector-effect="non-scaling-stroke"/>`:''}</svg>`;};
const card=(c,{big=false,cls='',extra='',z=null}={})=>`<div class="c${/showcase|epic/.test(c.r)?' holo':''}${z!=null?' zc':''} ${cls}" data-tilt ${z!=null?`data-z="${z}"`:''}><img loading="lazy" src="${big?F:T}${c.id}.webp" alt="${esc(c.n)}">${extra}</div>`;
const thumb=(c,z)=>`<img class="thumb" src="${T}${c.id}.webp" alt="" ${z!=null?`data-z="${z}"`:''} title="${esc(c.n)}">`;

/* ---------- collection simulée ---------- */
const DAYS=180;
const PCT={OGN:.32,OGS:1,RAD:.35,SFD:.34,UNL:.34,VEN:.32};
const FORCED=['ogn-030a-298','ven-sp1-006','rad-sp4-005','sfd-020a-221','unl-022a-219','ogn-027a-298','ogn-014-298'];
const priceOf=c=>{const base={common:.1,uncommon:.25,rare:1.6,epic:6,showcase:22}[c.r]||.5;return +(base*(0.6+(hash(c.id)%100)/80)).toFixed(2);};
const ROWS=CARDS.filter(c=>c.t&&(FORCED.includes(c.id)||(hash(c.id+'o')%1000)/1000<(PCT[c.s]??.3))).map(c=>{
  const h=hash(c.id+'n'), foil=/rare|epic/.test(c.r)&&h%7===0;
  const n=c.r==='common'?1+h%4:c.r==='uncommon'?1+h%3:1+(h%5===0?1:0);
  const unit=hash(c.id+'u')%60===0&&!FORCED.includes(c.id)?null:+(priceOf(c)*(foil?2.2:1)).toFixed(2);
  const est=unit!=null&&hash(c.id+'e')%25===0;
  const drift=((hash(c.id+'dr')%61)-30)/100;
  let hist=[];
  if(unit!=null){let v=unit/(1+drift);for(let i=0;i<DAYS;i++){v=v*(1+((hash(c.id+'h'+i)%21)-10)/300)+((unit/(1+drift*(1-i/DAYS)))-v)*.08;hist.push(+v.toFixed(2));}hist[DAYS-1]=unit;}
  const added=FORCED.includes(c.id)?40:hash(c.id+'a')%DAYS;
  const paid=hash(c.id+'p')%10<3&&unit!=null?+(unit*(0.55+(hash(c.id+'pp')%80)/100)).toFixed(2):null;
  const ch=k=>unit!=null?(hist[DAYS-1]-hist[DAYS-1-k])/hist[DAYS-1-k]*100:null;
  const lang=['EN','FR','CN'][hash(c.id+'l')%10<6?0:hash(c.id+'l')%10<9?1:2];
  return {c,n,foil,unit,est,hist,added,paid,ch7:ch(7),ch30:ch(30),v:unit!=null?unit*n:0,lang,box:null};
});
const OWNED=new Map(ROWS.map(r=>[r.c.id,r]));
const priced=ROWS.filter(r=>r.unit!=null);
const VHIST=Array.from({length:DAYS},(_,d)=>priced.reduce((s,r)=>s+(r.added<=d?r.hist[d]*r.n:0),0));
const TOTAL=VHIST[DAYS-1], W7=TOTAL-VHIST[DAYS-8], W7P=W7/VHIST[DAYS-8]*100, W30=TOTAL-VHIST[DAYS-31];
const COPIES=ROWS.reduce((s,r)=>s+r.n,0);
const PAIDR=ROWS.filter(r=>r.paid!=null), PAID=PAIDR.reduce((s,r)=>s+r.paid*r.n,0), PAIDV=PAIDR.reduce((s,r)=>s+r.v,0), GAIN=PAIDV-PAID;
const BYV=[...priced].sort((a,b)=>b.v-a.v);
const UP=priced.filter(r=>r.unit>=.5).sort((a,b)=>b.ch7-a.ch7).slice(0,8);
const DOWN=priced.filter(r=>r.unit>=.5).sort((a,b)=>a.ch7-b.ch7).slice(0,8);
const SETS=SETORD.map(s=>{const rs=priced.filter(r=>r.c.s===s);const hist=Array.from({length:DAYS},(_,d)=>rs.reduce((a,r)=>a+(r.added<=d?r.hist[d]*r.n:0),0));return {s,name:SETN[s],rows:rs,v:hist[DAYS-1],n:rs.reduce((a,r)=>a+r.n,0),hist,ch7:(hist[DAYS-1]-hist[DAYS-8])/(hist[DAYS-8]||1)*100,tot:CARDS.filter(c=>c.s===s).length};}).filter(x=>x.rows.length);
const dateOf=i=>{const d=new Date(2026,10,28);d.setDate(d.getDate()-(DAYS-1-i));return d;};
const dshort=d=>d.toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
const dlong=d=>d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});

/* ---------- decks simulés ---------- */
const LEGENDS=CARDS.filter(c=>c.t==='legend'&&!/a-|star|sp/.test(c.id));
function buildDeck(leg,i){
  const doms=leg.d||[];const tag=(leg.tg||[]).find(t=>CARDS.some(c=>(c.st||[]).includes('champion')&&(c.tg||[]).includes(t)));
  const champ=CARDS.find(c=>(c.st||[]).includes('champion')&&(c.tg||[]).includes(tag))||CARDS.find(c=>(c.st||[]).includes('champion'));
  const pool=CARDS.filter(c=>['unit','spell','gear'].includes(c.t)&&!(c.st||[]).includes('champion')&&(c.d||[]).length&&(c.d||[]).every(d=>doms.includes(d))&&!/a-|star|sp/.test(c.id)).sort((a,b)=>mixh(a.id+i)-mixh(b.id+i));
  const main=[];let n=0;for(const c of pool){if(n>=39)break;const q=Math.min(3,39-n,1+mixh(c.id+'q'+i)%3);main.push({c,q});n+=q;}
  const runes=CARDS.filter(c=>c.t==='rune'&&doms.includes((c.d||[])[0])&&!/a-|star/.test(c.id)).slice(0,2).map((c,k)=>({c,q:6}));
  const bf=CARDS.filter(c=>c.t==='battlefield').sort((a,b)=>mixh(a.id+i)-mixh(b.id+i)).slice(0,3).map(c=>({c,q:1}));
  const side=pool.slice(40,44).map(c=>({c,q:2}));
  const all=[{c:leg,q:1},...(champ?[{c:champ,q:1}]:[]),...main,...runes,...bf];
  const missing=all.reduce((s,x)=>s+Math.max(0,x.q-(OWNED.get(x.c.id)?.n||0)),0);
  const value=all.reduce((s,x)=>s+(priceOf(x.c))*x.q,0), missV=all.reduce((s,x)=>s+Math.max(0,x.q-(OWNED.get(x.c.id)?.n||0))*priceOf(x.c),0);
  const names=['Rafale de Noxus','Contrôle runique','Tempo agressif','Midrange solide','Combo de sorts','Mur de Démacia','Assaut du Vide','Pression rapide'];
  return {id:'d'+i,name:names[i%names.length],leg,champ,main,runes,bf,side,all,missing,value,missV,lent:i===3?'Léa':null,tournament:i===0,updated:2+i*3,wins:8+mixh(leg.id)%12,losses:4+mixh(leg.id+'l')%9};
}
const DECKS=LEGENDS.filter((l,k)=>[0,3,7,12,18,25,31,40].includes(k)).map(buildDeck);
const curveOf=d=>{const cv=Array(8).fill(0);d.main.forEach(x=>{cv[Math.min(7,x.c.e??0)]+=x.q;});return cv;};

/* ---------- matchs simulés ---------- */
const OPP=LEGENDS.slice(0,24);
const MATCHES=Array.from({length:46},(_,i)=>{const d=DECKS[mixh('m'+i)%5], opp=OPP[mixh('o'+i)%OPP.length];const p=.5+((d.wins-d.losses)/40)+((mixh('w'+i)%100)/100-.5)*.6;const win=p>.5;
  const bo3=mixh('b'+i)%4===0;const games=bo3?(win?[1,mixh('g'+i)%2?0:1,1].slice(0,mixh('g'+i)%2?3:2):[0,mixh('g'+i)%2?1:0,0].slice(0,mixh('g'+i)%2?3:2)):[win?1:0];
  return {i,deck:d,opp,win,bo3,games,first:mixh('f'+i)%2===0,day:DAYS-1-Math.floor(i*2.7),event:i%9===0?'Tournoi boutique':i%7===0?'Soirée Riftbound':null,score:win?[8,3+mixh('s'+i)%5]:[2+mixh('s'+i)%6,8]};});

/* ---------- organisation simulée ---------- */
const BDEF=[['Classeur rouge','binder',r=>r.c.r==='showcase'||r.c.r==='epic'],['Boîte Origins','box',r=>r.c.s==='OGN'],['Boîte Spiritforged','box',r=>r.c.s==='SFD'],['Classeur bleu','binder',r=>r.c.s==='UNL'&&r.c.r==='rare'],['Boîte à doubles','box',r=>r.n>=3]];
const BOXES=BDEF.map(([name,kind],k)=>({id:'b'+k,name,kind,rows:[]}));
ROWS.forEach(r=>{if(mixh(r.c.id+'np')%5===0)return;const b=BDEF.findIndex(d=>d[2](r));if(b>=0)BOXES[b].rows.push(r);});
BOXES.forEach(b=>{b.n=b.rows.reduce((s,r)=>s+r.n,0);b.v=b.rows.reduce((s,r)=>s+r.v,0);});
const UNPLACED=ROWS.filter(r=>!BOXES.some(b=>b.rows.includes(r)));
const PEOPLE=[['Léa','#e2463a'],['Hugo','#3a8fd9'],['Inès','#3fb27f'],['Malik','#9b5de5'],['Zoé','#e8863a']].map(([n,col],k)=>({id:'p'+k,name:n,col}));
const LOANS=[
  {p:PEOPLE[0],deck:DECKS[3],cards:DECKS[3].main.slice(0,6).map(x=>x.c),day:DAYS-1-12,back:null},
  {p:PEOPLE[1],deck:null,cards:BYV.slice(4,7).map(r=>r.c),day:DAYS-1-40,back:null},
  {p:PEOPLE[2],deck:null,cards:BYV.slice(12,14).map(r=>r.c),day:DAYS-1-3,back:null},
  {p:PEOPLE[1],deck:null,cards:BYV.slice(20,22).map(r=>r.c),day:DAYS-1-70,back:DAYS-1-55},
  {p:PEOPLE[3],deck:null,cards:BYV.slice(30,35).map(r=>r.c),day:DAYS-1-25,back:DAYS-1-8}];
const loanV=l=>l.cards.reduce((s,c)=>s+(OWNED.get(c.id)?.unit||priceOf(c)),0);
const DOUBLES=ROWS.filter(r=>r.n>=2).map(r=>({r,extra:r.n-1}));
const FRIENDS=PEOPLE.slice(1,5).map((p,k)=>{const wants=DOUBLES.filter(x=>mixh(x.r.c.id+p.id)%9===0).slice(0,6);const has=CARDS.filter(c=>!OWNED.has(c.id)&&/rare|epic|showcase/.test(c.r)&&mixh(c.id+p.id)%60===0).slice(0,6);return {...p,wants,has,updated:2+k*4};});
const TRADES=[{p:PEOPLE[1],day:DAYS-1-9,give:[BYV[40].c,BYV[44].c],get:[CARDS.find(c=>!OWNED.has(c.id)&&c.r==='epic')],applied:true},{p:PEOPLE[2],day:DAYS-1-33,give:[BYV[60].c],get:[CARDS.filter(c=>!OWNED.has(c.id)&&c.r==='rare')[3],CARDS.filter(c=>!OWNED.has(c.id)&&c.r==='rare')[5]],applied:true},{p:PEOPLE[3],day:DAYS-1-61,give:[BYV[25].c],get:[CARDS.filter(c=>!OWNED.has(c.id)&&c.r==='showcase')[2]],applied:false}];

/* ---------- coquille : rail, sélecteur de designs, zoom ---------- */
const PARTS=[['valeur','Valeur'],['decks','Decks'],['matchs','Matchs'],['scanner','Scanner'],['boites','Boîtes'],['prets','Prêts'],['echanges','Échanges et amis'],['reglages','Réglages']];
const SVGI={cartes:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',collection:'<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',souhaits:'<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',valeur:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',decks:'<path d="m14 4 6 6-9 9H5v-6z"/>',matchs:'<path d="M8 4h8v5a4 4 0 0 1-8 0zM6 21h12M12 13v8"/>',boites:'<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>',prets:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 11l2 2 4-4"/>',echanges:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>',reglages:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'};
function railHtml(active){
  const a=(k,l,badge='')=>`<a ${k===active?'class="act"':''} href="${PARTS.some(p=>p[0]===k)?k+'.html':'#'}"><span class="hx"><svg viewBox="0 0 24 24">${SVGI[k]}</svg></span><span>${l}</span>${badge}</a>`;
  return `<nav class="rail"><div class="lg"></div>${a('cartes','Cartes')}<div class="grp">Ma collection</div>${a('collection','Collection')}${a('souhaits','Souhaits','<b class="rbadge">29</b>')}${a('valeur','Valeur')}<div class="grp">Jouer</div>${a('decks','Decks')}${a('matchs','Matchs')}<div class="grp">Organiser</div>${a('boites','Boîtes')}${a('prets','Prêts')}${a('echanges','Échanges')}<div class="sp"></div><a href="scanner.html" style="height:auto;padding:0"><span class="scan ${active==='scanner'?'act':''}" title="Scanner" style="display:grid"><svg viewBox="0 0 24 24"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16"/></svg></span></a>${a('reglages','Réglages')}</nav>`;
}
let CUR=[], ZI=-1, DESIGN=0, PART=null;
const reg=x=>{const o=x.c?x:{c:x,...(OWNED.get(x.id)||{})};o.c=o.c||x;let k=CUR.findIndex(y=>y.c.id===o.c.id);if(k<0){CUR.push(o);k=CUR.length-1;}return k;};
const HANDLERS=[];
const on=(attr,fn)=>HANDLERS.push([attr,fn]);
function toast(t){document.querySelector('.toast')?.remove();const d=document.createElement('div');d.className='toast';d.textContent=t;document.getElementById('app').appendChild(d);setTimeout(()=>d.remove(),2300);}
function renderZoom(){
  const z=document.getElementById('zoom');
  if(ZI<0||!CUR[ZI]){z.classList.remove('open');z.innerHTML='';return;}
  const o=CUR[ZI], c=o.c, r=OWNED.get(c.id); z.style.setProperty('--dc',dc(c));
  z.innerHTML=`<div class="bg" data-zx></div><div class="rays"></div>
    <div class="altar"><div class="orbit">${card(c,{big:true,cls:'always'})}</div><div class="pager"><button data-zn="-1">‹</button>${ZI+1} / ${CUR.length}<button data-zn="1">›</button></div></div>
    <div class="dossier"><button class="x" data-zx>✕</button><div class="eyebrow">${rarIco(c.r,'sm')} ${esc(c.sn)} · ${esc(c.no)}</div><h2>${esc(c.n)}</h2>
      <div class="ztabs"><span class="on">Infos</span><span>Ma collection</span><span>Prix</span><span>Impressions</span><span>Rulings</span></div>
      <div class="ztx">${fmtTx(c.tx)||'<i style="color:var(--r5)">Pas de texte.</i>'}</div>
      <div class="zf"><div><small>Type</small><b>${TYN[c.t]||'—'}</b></div><div><small>Possédées</small><b>${r?'×'+r.n:'0'}</b></div><div><small>Prix</small><b>${euro(r?.unit??priceOf(c))}</b></div><div><small>7 jours</small><b class="${chgC(r?.ch7)}">${pctS(r?.ch7)}</b></div></div></div>`;
  z.classList.add('open');
}
function mount({part,title,intro,designs}){
  PART=part;
  document.title=`RiftMancer — ${title} (PC) : 3 maquettes`;
  document.body.innerHTML=`<h1>${title} (PC) — 3 maquettes</h1>
    <div class="crumbs">${PARTS.map(([k,l])=>`<a href="${k}.html" class="${k===part?'on':''}">${l}</a>`).join('')}<a href="index.html">Toutes les parties</a></div>
    <p class="intro">${intro}</p>
    <div class="nav" id="nav">${designs.map((d,k)=>`<button data-d="${k}" aria-pressed="${k===0}"><b>${k+1} · ${d.label}</b><small>${d.sub}</small></button>`).join('')}</div>
    <section class="page on"><div class="app" id="app">${railHtml(part)}<div class="main" id="main"></div><div class="zoom" id="zoom"></div></div><aside class="notes" id="notes"></aside></section>`;
  const R=()=>{CUR=[];const d=designs[DESIGN];document.getElementById('main').innerHTML=d.render();document.getElementById('notes').innerHTML=d.notes;d.after?.();if(ZI>=0)renderZoom();};
  window.R=R;
  document.getElementById('nav').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;DESIGN=+b.dataset.d;document.querySelectorAll('#nav button').forEach(x=>x.setAttribute('aria-pressed',x===b));ZI=-1;renderZoom();R();});
  document.getElementById('app').addEventListener('click',e=>{
    const t=e.target;
    for(const [attr,fn] of HANDLERS){const el=t.closest(`[${attr}]`);if(el&&document.getElementById('main').contains(el)){if(fn(el.getAttribute(attr),el,e)!==false)return;}}
    let el;
    if(el=t.closest('[data-zn]')){ZI=(ZI+ +el.dataset.zn+CUR.length)%CUR.length;renderZoom();return;}
    if(t.closest('[data-zx]')){ZI=-1;renderZoom();return;}
    if(t.closest('input,select,textarea'))return;
    if(el=t.closest('[data-z]')){if(el.closest('.zoom'))return;ZI=+el.dataset.z;renderZoom();return;}
    if(t.closest('[data-toast]')){toast(t.closest('[data-toast]').dataset.toast);return;}
  });
  document.addEventListener('keydown',e=>{if(ZI<0)return;if(e.key==='Escape'){ZI=-1;renderZoom();}if(e.key==='ArrowRight'){ZI=(ZI+1)%CUR.length;renderZoom();}if(e.key==='ArrowLeft'){ZI=(ZI-1+CUR.length)%CUR.length;renderZoom();}});
  document.addEventListener('mousemove',e=>{const c=e.target.closest('[data-tilt]');document.querySelectorAll('[data-tilt].tilting').forEach(x=>{if(x!==c){x.classList.remove('tilting');x.style.transform='';}});if(!c)return;const rr=c.getBoundingClientRect(),xx=(e.clientX-rr.left)/rr.width,yy=(e.clientY-rr.top)/rr.height,k=c.closest('.orbit')?10:14;c.classList.add('tilting');c.style.transform=`rotateY(${(xx-.5)*k}deg) rotateX(${(.5-yy)*k}deg) translateZ(8px)`;c.style.setProperty('--hx',(xx*100)+'%');c.style.setProperty('--hy',(yy*100)+'%');});
  const want=+(location.hash.match(/d(\d)/)?.[1]||1)-1;if(want>0&&designs[want]){DESIGN=want;document.querySelectorAll('#nav button').forEach((x,k)=>x.setAttribute('aria-pressed',k===want));}
  R();
}
