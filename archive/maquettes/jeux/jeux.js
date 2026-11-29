/* Maquettes « Collection + Jeux ». Données de démo seulement (méta, tournois, Cercle, actus : tout est simulé).
   Charge après ../cards-sample.js et ../parties/shell.js (données de collection, decks, matchs, helpers, zoom). */

/* ---------- icônes ---------- */
const JI={...SVGI,
  qg:'<path d="M12 3 4 6.5v5.5c0 4.4 3.4 7.9 8 9 4.6-1.1 8-4.6 8-9V6.5z"/><path d="m9 12 2 2 4-4"/>',
  tournois:'<path d="M4 4h5v5H4zM4 15h5v5H4zM9 6.5h3v11H9M12 12h3M15 9.5h5v5h-5z"/>',
  meta:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M8 15v-3M12 15V9M16 15v-5"/>',
  actus:'<path d="M5 4h12v16H7a2 2 0 0 1-2-2zM17 8h2v10a2 2 0 0 1-2 2M8 8h6M8 12h6M8 16h4"/>',
  codex:'<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10"/>',
  cercle:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="4.5" r="2"/><circle cx="18.5" cy="15.8" r="2"/><circle cx="5.5" cy="15.8" r="2"/>',
  table:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 12h14M9 7.5h6M9 16.5h6"/>',
  coinC:'<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  coinJ:'<path d="m5 19 9-9M14 5l5 5-3 1-3-3zM19 19l-9-9M10 5 5 10l3 1 3-3z"/>',
  scan:'<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16"/>'};
const svg=(k,cls='')=>`<svg viewBox="0 0 24 24" class="${cls}">${JI[k]||''}</svg>`;

/* ---------- rail à deux univers ---------- */
const UNI={
  collection:{label:'Collection',sub:'retourner → Jeux',groups:[['Ma collection',[['collection','Collection'],['souhaits','Souhaits','29'],['valeur','Valeur']]],['Organiser',[['boites','Boîtes'],['prets','Prêts'],['echanges','Échanges']]]],scan:true},
  jeux:{label:'Jeux',sub:'retourner → Collection',groups:[['Jouer',[['qg','QG'],['decks','Decks'],['matchs','Matchs'],['tournois','Tournois']]],['S\'informer',[['meta','Méta'],['actus','Actus','3'],['codex','Codex']]]]},
};
const SHARED=[['cartes','Cartes'],['cercle','Cercle']];
const UNCHANGED=['cartes','collection','souhaits','scanner'];
function railJ(u,active,{coin=true}={}){
  const U=UNI[u];
  const a=(k,l,b)=>`<a data-go="${k}" class="${k===active?'act':''}" title="${l}${UNCHANGED.includes(k)?' — design actuel inchangé':''}"><span class="hx">${svg(k)}</span><span>${l}</span>${b?`<b class="rbadge">${b}</b>`:''}</a>`;
  return `<nav class="rail u-${u}">
    ${coin?`<button class="coin u-${u}" data-flip title="Retourner l'application">${svg(u==='jeux'?'coinJ':'coinC')}</button><div class="ulab">${U.label}<small>${U.sub}</small></div>`:'<div class="lg"></div>'}
    ${U.groups.map(([g,its])=>`<div class="grp">${g}</div>${its.map(x=>a(...x)).join('')}`).join('')}
    <div class="grp">Partagé</div><div class="shared">${SHARED.map(x=>a(...x)).join('')}</div>
    <div class="sp"></div>
    ${U.scan?`<a data-go="scanner" style="height:auto;padding:0"><span class="scan ${active==='scanner'?'act':''}" title="Scanner — inchangé" style="display:grid">${svg('scan')}</span></a>`:''}
    <a data-go="reglages" class="${active==='reglages'?'act':''}"><span class="hx">${svg('reglages')}</span><span>Réglages</span></a></nav>`;
}

/* ---------- données de démo « Jeux » ---------- */
const shortN=c=>esc(c.n.split(',')[0]);
const subN=c=>esc((c.n.split(',')[1]||'').trim());
const pickBy=(arr,seed,n)=>[...arr].sort((a,b)=>mixh(a.id+seed)-mixh(b.id+seed)).slice(0,n);
const ARCH=['Agro','Contrôle','Midrange','Tempo','Combo','Rampe'];
const META=pickBy(LEGENDS,'meta7',14).map((l,k)=>{
  const share=+(15.5*Math.pow(.8,k)+1.2).toFixed(1), wr=+(46.5+(mixh(l.id+'wr')%95)/10).toFixed(1);
  const tr=+(((mixh(l.id+'tr')%11)-5)*.6).toFixed(1), tier=k<2?'S':k<5?'A':k<9?'B':'C';
  const deck=buildDeck(l,40+k);const own=deck.all.reduce((s,x)=>s+Math.min(x.q,OWNED.get(x.c.id)?.n||0),0),tot=deck.all.reduce((s,x)=>s+x.q,0);
  return {l,share,wr,tr,tier,arch:ARCH[mixh(l.id)%ARCH.length],deck,own,tot};
});
const TIERC={S:'linear-gradient(160deg,#f3dc9a,#c8a84e)',A:'linear-gradient(160deg,#f2a877,#c8662e)',B:'linear-gradient(160deg,#9fc6ff,#3a8fd9)',C:'linear-gradient(160deg,#c3c8d2,#5a6478)'};
const USAGE=(()=>{const m=new Map();const tot=META.reduce((s,x)=>s+x.share,0);META.forEach(x=>x.deck.main.forEach(y=>m.set(y.c.id,(m.get(y.c.id)||0)+x.share)));return [...m].map(([id,v])=>({c:byId[id],p:v/tot*100})).sort((a,b)=>b.p-a.p).slice(0,10);})();
const lhex=(c,cls='')=>`<span class="lhex ${cls}" style="background-image:url(${T}${c.id}.webp)"></span>`;
const ME={id:'me',name:'Toi',col:'#e8c973'};
const CIRCLE=[ME,...PEOPLE].map((p,k)=>{const leg=META[(k*3+1)%META.length].l;const elo=1500-k*38+((mixh(p.name)%40)-20)+(k===0?-30:0);
  return {...p,leg,elo,w:14-k+(mixh(p.name+'w')%4),l:6+k+(mixh(p.name+'l')%3),streak:k===2?4:k===0?2:0,hist:Array.from({length:12},(_,i)=>elo-((mixh(p.name+i)%60)-30)-(11-i)*((k%3)-1)*4)};}).sort((a,b)=>b.elo-a.elo);
const H2H=(a,b)=>{if(a.id===b.id)return null;const h=mixh([a.id,b.id].sort().join());const n=2+h%5,w=(mixh(a.id+b.id)%(n+1));return [w,n-w];};
const NEXT={name:'Soirée du Cercle #7',day:'ven. 4 déc.',hour:'20 h',where:'chez Hugo',fmt:'Suisse · 3 rondes · Bo1',inD:5};
const MYEVENTS=[
  {name:'Soirée du Cercle #6',date:'20 nov.',deck:DECKS[0],rec:[3,0],place:1,of:6,note:'Mulligan agressif payant contre le contrôle.'},
  {name:'Tournoi boutique',date:'8 nov.',deck:DECKS[1],rec:[2,2],place:5,of:16,note:'Perdu deux fois contre le même archétype tier S.'},
  {name:'Soirée du Cercle #5',date:'30 oct.',deck:DECKS[2],rec:[2,1],place:2,of:5,note:''},
  {name:'Championnat régional',date:'12 oct.',deck:DECKS[0],rec:[4,3],place:21,of:64,note:'Première grosse compétition. Feuille de deck exportée depuis l\'app.'}];
const SWISS=(()=>{const P=CIRCLE.slice(0,6);return {round:3,of:3,players:P,pairs:[[P[0],P[3],null,1],[P[1],P[2],'2-1',2],[P[4],P[5],'0-2',3]],
  stand:P.map((p,k)=>({p,pts:[6,6,3,3,3,0][k],w:[2,2,1,1,1,0][k],l:[0,0,1,1,1,2][k],omw:[61,55,58,50,47,52][k]}))};})();
const NEWS=[
  {k:'ban',ic:'⚑',col:'#ff8a80',tag:'Banlist',t:'Mise à jour de la liste des cartes interdites',d:'il y a 2 jours',p:'Deux cartes changent de statut au 1er décembre.',br:[['bad','Touche ton deck « '+DECKS[0].name+' »'],['g','1 exemplaire dans ta collection']],cards:[DECKS[0].main[2].c,META[0].deck.main[1].c]},
  {k:'spo',ic:'✦',col:'#b48cff',tag:'Spoilers',t:'Aperçu de la prochaine extension : 12 nouvelles cartes',d:'il y a 3 jours',p:'Nouveaux champions et deux nouveaux mots-clés.',br:[['j','3 iraient dans tes decks'],['g','♥ en un clic vers Souhaits']],spo:pickBy(CARDS.filter(c=>/rare|epic/.test(c.r)&&c.t==='unit'),'spo',5)},
  {k:'res',ic:'♜',col:'#e8834a',tag:'Tournois',t:'Résultats d\'un grand tournoi : le top 8',d:'il y a 5 jours',p:'Deux Légendes dominent le top 8. La méta se met à jour.',br:[['j',shortN(META[0].l)+' × 3'],['j',shortN(META[1].l)+' × 2']]},
  {k:'off',ic:'§',col:'#e8c973',tag:'Officiel',t:'Nouvelle version des règles du jeu',d:'il y a 1 semaine',p:'Précisions sur le timing des capacités.',br:[['g','Codex mis à jour : 14 rulings FR']]},
  {k:'cer',ic:'◎',col:'#7fd6a4',tag:'Cercle',t:'Hugo a partagé un nouveau deck',d:'il y a 1 semaine',p:'« '+META[3].arch+' '+shortN(META[3].l)+' ». Il te manque 4 cartes pour le monter.',br:[['ok','Import par fichier ou QR']]}];
const KEYWORDS=(()=>{const m=new Map();CARDS.forEach(c=>{const re=/\[([A-Z][A-Za-z'-]+)(?: \d+)?\](?:\s*\(([^)]{12,})\))?/g;let x;while((x=re.exec(c.tx||''))){const k=x[1];if(['Tap'].includes(k))continue;const o=m.get(k)||{k,n:0,rem:null,cards:[]};o.n++;if(!o.rem&&x[2])o.rem=x[2];if(o.cards.length<6&&!/a-|star|sp/.test(c.id))o.cards.push(c);m.set(k,o);}});return [...m.values()].filter(o=>o.n>=4).sort((a,b)=>b.n-a.n).slice(0,24);})();

/* ---------- briques ---------- */
const ringSvg=(pct,col='#e8834a',lab='victoires')=>{const r=36,C=2*Math.PI*r;return `<div class="jring"><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="${r}" fill="none" stroke="#2a3a55" stroke-width="7"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="${col}" stroke-width="7" stroke-dasharray="${C*pct/100} ${C}"/></svg><div><span><b>${Math.round(pct)}%</b><small>${lab}</small></span></div></div>`;};
const wlDot=w=>`<span class="wl ${w?'w':'l'}">${w?'V':'D'}</span>`;
const av=(p,cls='')=>`<span class="av ${cls}" style="background:${p.col}">${p.name[0]}</span>`;
const deckWr=d=>d.wins/(d.wins+d.losses)*100;

/* Face « Collection » : rappel visuel du design actuel (Salle du trésor), qui ne change pas */
function collectionFace(){
  const recent=[...ROWS].sort((a,b)=>b.added-a.added).slice(0,8);
  return `<div class="ph"><h2>Collection <small>Salle du trésor</small></h2><span class="keep">● Design actuel — inchangé</span><div class="grow"></div><div class="summon" style="width:280px">${svg('cartes')} Chercher une carte…<kbd>Ctrl K</kbd></div></div>
  <div class="scroll"><div class="ctreasure">
    <div class="cmedals"><div class="medal3"><div><b>${euro(TOTAL,0)}</b><small>Valeur</small></div></div><div class="medal3"><div><b>${COPIES}</b><small>Exemplaires</small></div></div><div class="medal3"><div><b>${ROWS.length}</b><small>Cartes</small></div></div><div class="medal3 ok"><div><b>${pctS(W7P)}</b><small>7 jours</small></div></div></div>
    <div><div class="cap">Extensions <small>portails remplis d'or liquide</small></div><div class="cportals">${SETS.slice(0,5).map(s=>{const p=Math.round(s.rows.length/s.tot*100);return `<div class="cportal"><div class="fill" style="height:${p}%"></div>${packImg(s.s)}<b>${esc(s.name)}</b><small>${p} %</small></div>`;}).join('')}</div></div>
    <div><div class="cap">Derniers ajouts</div><div class="cshelf">${recent.map(r=>card(r.c,{z:reg(r)})).join('')}</div></div>
  </div></div>`;
}

/* QG Jeux — « Salle de guerre » */
function qgPage(){
  const d=DECKS[0], wr=deckWr(d), meRank=CIRCLE.findIndex(p=>p.id==='me')+1, last=MATCHES.slice(0,10);
  const bestMissing=META[0];
  return `<div class="ph"><h2 class="jx">QG <small>ta salle de guerre</small></h2><div class="grow"></div><div class="summon" style="width:280px">${svg('cartes')} Chercher une carte, un deck, une règle…<kbd>Ctrl K</kbd></div></div>
  <div class="scroll"><div class="qg">
    <section class="banner wide"><div class="art" style="background-image:url(${F}${d.leg.id}.webp)"></div>
      <div style="width:110px">${card(d.leg,{z:reg(d.leg)})}</div>
      <div class="ttl"><small>Deck du moment · v4</small><h3>${esc(d.name)}</h3><p>${shortN(d.leg)} · ${(d.leg.d||[]).map(x=>domIco(x,'sm')).join('')} <span class="chip ok">✓ Légal</span><span class="chip ${d.missing?'bad':'ok'}">${d.missing?d.missing+' manquantes':'Monté'}</span><span class="chip j">♜ Inscrit à la ${NEXT.name}</span></p></div>
      <div class="act">${ringSvg(wr)}<span style="font-size:12px;color:var(--r4)">${d.wins} V · ${d.losses} D</span></div>
      <div class="act" style="margin-left:0"><button class="btn j" data-toast="Lancement du compteur sur ce deck">▶ Lancer une partie</button><button class="btn" data-toast="Main de départ tirée">Main de départ</button><button class="btn" data-toast="Ouverture du deck">Ouvrir le deck</button></div></section>
    <section class="bx"><h4>Prochain rendez-vous</h4><div class="count"><div class="hexbig"><div><b>J-${NEXT.inD}</b><small>${NEXT.hour}</small></div></div><div><b style="font:700 16px Cinzel;color:var(--r1)">${NEXT.name}</b><div style="font-size:12.5px;color:var(--r4)">${NEXT.day} · ${NEXT.where}<br>${NEXT.fmt}</div><div style="display:flex;gap:2px;margin-top:6px">${CIRCLE.slice(0,6).map(p=>av(p,'sm')).join('')}</div></div></div>
      <div style="margin-top:12px"><div class="cap">Préparation <small>3 / 5</small></div><div class="bar"><i style="width:60%"></i></div><div style="font-size:12px;color:var(--r4);margin-top:6px">✓ Deck légal · ✓ Pochettes · ✓ Dés · ○ Feuille de deck · ○ Réviser le matchup ${shortN(META[1].l)}</div></div></section>
    <section class="bx"><h4>Ligue du Cercle <a data-go="cercle">Voir ›</a></h4>${CIRCLE.slice(0,5).map((p,k)=>`<div class="lrow ${p.id==='me'?'me':''}"><span class="rk">${k+1}</span>${av(p,'sm')}<span class="n">${esc(p.name)}</span>${spark(p.hist,54,16,p.id==='me'?'#e8834a':'#8a93a6')}<b style="font:700 13px Cinzel;color:var(--r1)">${p.elo}</b></div>`).join('')}<div style="font-size:11.5px;color:var(--r5);margin-top:4px">Tu es ${meRank}e · saison d'hiver · 3 soirées restantes</div></section>
    <section class="bx"><h4>Alertes</h4>
      <div class="alert"><i style="background:#ff8a80;color:#2a0b08">!</i><span><b>Banlist :</b> une carte de « ${esc(d.name)} » change de statut le 1er déc. <span class="lk" data-go="actus">Voir</span></span></div>
      <div class="alert"><i style="background:var(--b4);color:#2a0f04">↑</i><span><b>Méta :</b> ${shortN(META[2].l)} passe en tier A (+${Math.abs(META[2].tr)} pts). <span class="lk" data-go="meta">Méta</span></span></div>
      <div class="alert"><i style="background:var(--g4);color:#2a1d04">⇄</i><span><b>Prêt :</b> Léa a ton deck « ${esc(DECKS[3].name)} » depuis 12 jours. <span class="lk">Prêts</span></span></div></section>
    <section class="bx two"><h4>La méta en un coup d'œil <small class="src">source en ligne · mise à jour il y a 2 h</small></h4><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px">${META.slice(0,5).map(m=>`<div style="display:flex;flex-direction:column;align-items:center;gap:4px" data-go="meta">${lhex(m.l)}<b style="font-size:12px;color:var(--r1)">${shortN(m.l)}</b><div class="bar" style="width:100%"><i style="width:${m.share*5}%"></i></div><small style="font-size:11px;color:var(--r5)">${m.share} % · <span class="${m.tr>=0?'up':'dn'}">${m.tr>=0?'▲':'▼'} ${Math.abs(m.tr)}</span></small></div>`).join('')}</div></section>
    <section class="bx" style="border-color:#c8a84e55"><h4 style="color:var(--g4)">Le pont <small>Collection ⇄ Jeux</small></h4>
      <div class="alert"><i style="background:var(--g4);color:#2a1d04">◆</i><span>Tu possèdes <b>${bestMissing.own} / ${bestMissing.tot}</b> cartes du deck tier S « ${shortN(bestMissing.l)} ». <span class="lk">♥ Manquantes</span></span></div>
      <div class="alert"><i style="background:var(--g4);color:#2a1d04">€</i><span>Monter « ${esc(DECKS[1].name)} » : <b>${DECKS[1].missing} cartes · ${euro(DECKS[1].missV)}</b>.</span></div>
      <div class="alert"><i style="background:var(--g4);color:#2a1d04">↯</i><span><b>${USAGE.filter(u=>OWNED.get(u.c.id)?.n>=3).length}</b> cartes très jouées dorment en double dans tes boîtes.</span></div></section>
    <section class="bx wide"><h4>Derniers matchs <a data-go="matchs">Tous les matchs ›</a></h4><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${last.map(m=>`<div style="display:flex;flex-direction:column;align-items:center;gap:3px" title="contre ${esc(m.opp.n)}">${lhex(m.opp,'md')}${wlDot(m.win)}</div>`).join('')}<div style="margin-left:auto;text-align:right"><b style="font:700 22px Cinzel;color:var(--r1)">${last.filter(m=>m.win).length}–${last.filter(m=>!m.win).length}</b><div style="font-size:11.5px;color:var(--r5)">sur les 10 derniers</div></div></div></section>
  </div></div>`;
}

/* ---------- montage ---------- */
function mountJ({title,intro,designs,crumbs=''}){
  document.title=`RiftMancer — ${title}`;
  document.body.innerHTML=`<h1>${title}</h1>${crumbs}<p class="intro">${intro}</p>
    <div class="nav" id="nav">${designs.map((d,k)=>`<button data-d="${k}" aria-pressed="${k===0}"><b>${k+1} · ${d.label}</b><small>${d.sub}</small></button>`).join('')}</div>
    <section class="page on"><div class="app" id="app"><div id="railbox" style="display:contents"></div><div class="main" id="main"></div><div class="zoom" id="zoom"></div></div><aside class="notes" id="notes"></aside></section>`;
  const R=()=>{CUR=[];const d=designs[DESIGN];const r=d.rail?d.rail():null;document.getElementById('railbox').innerHTML=r||'';document.getElementById('main').innerHTML=d.render();document.getElementById('notes').innerHTML=d.notes;d.after?.();if(ZI>=0)renderZoom();};
  window.R=R;window.DES=designs;
  const pick=k=>{DESIGN=k;document.querySelectorAll('#nav button').forEach((x,i)=>x.setAttribute('aria-pressed',i===k));ZI=-1;renderZoom();R();};
  window.pickDesign=pick;
  document.getElementById('nav').addEventListener('click',e=>{const b=e.target.closest('button');if(b)pick(+b.dataset.d);});
  document.getElementById('app').addEventListener('click',e=>{
    const t=e.target;let el;
    for(const [attr,fn] of HANDLERS){el=t.closest(`[${attr}]`);if(el&&document.getElementById('app').contains(el)){if(fn(el.getAttribute(attr),el,e)!==false)return;}}
    if(el=t.closest('[data-zn]')){ZI=(ZI+ +el.dataset.zn+CUR.length)%CUR.length;renderZoom();return;}
    if(t.closest('[data-zx]')){ZI=-1;renderZoom();return;}
    if(t.closest('input,select,textarea'))return;
    if(el=t.closest('[data-z]')){if(el.closest('.zoom'))return;ZI=+el.dataset.z;renderZoom();return;}
    if(el=t.closest('[data-toast]')){toast(el.dataset.toast);return;}
  });
  document.addEventListener('keydown',e=>{if(ZI<0)return;if(e.key==='Escape'){ZI=-1;renderZoom();}if(e.key==='ArrowRight'){ZI=(ZI+1)%CUR.length;renderZoom();}if(e.key==='ArrowLeft'){ZI=(ZI-1+CUR.length)%CUR.length;renderZoom();}});
  document.addEventListener('mousemove',e=>{const c=e.target.closest('[data-tilt]');document.querySelectorAll('[data-tilt].tilting').forEach(x=>{if(x!==c){x.classList.remove('tilting');x.style.transform='';}});if(!c||c.closest('.flipper.moving'))return;const rr=c.getBoundingClientRect(),xx=(e.clientX-rr.left)/rr.width,yy=(e.clientY-rr.top)/rr.height,k=c.closest('.orbit')?10:14;c.classList.add('tilting');c.style.transform=`rotateY(${(xx-.5)*k}deg) rotateX(${(.5-yy)*k}deg) translateZ(8px)`;c.style.setProperty('--hx',(xx*100)+'%');c.style.setProperty('--hy',(yy*100)+'%');});
  const want=+(location.hash.match(/d(\d+)/)?.[1]||1)-1;if(want>0&&designs[want])DESIGN=want;else DESIGN=0;
  document.querySelectorAll('#nav button').forEach((x,k)=>x.setAttribute('aria-pressed',k===DESIGN));
  R();
}
const CRUMBS=active=>`<div class="crumbs">${[['index.html','Sommaire'],['univers.html','1 · Structure : deux univers'],['jeux.html','2 · L\'univers Jeux'],['mobile.html','3 · Téléphone']].map(([h,l])=>`<a href="${h}" class="${h===active?'on':''}">${l}</a>`).join('')}<a href="../parties/index.html">Anciennes maquettes (Decks, Matchs…)</a></div>`;
