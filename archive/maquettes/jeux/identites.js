/* Univers Jeux — 3 identités propres.
   Aucune reprise de Collection : ni or, ni hexagone, ni Cinzel, ni bleu nuit.
   Chargé après cards-sample.js, parties/shell.js et jeux.js (données de démo). */

const JD={me:CIRCLE.find(p=>p.id==='me'),rank:CIRCLE.findIndex(p=>p.id==='me')+1,d:DECKS[0],
  opp:CIRCLE.find(p=>p.name==='Hugo')||CIRCLE[1],last:MATCHES.slice(0,10)};
const JTABS=[['qg','QG'],['decks','Decks'],['matchs','Matchs'],['tournois','Tournois'],['meta','Méta'],['actus','Actus'],['codex','Codex']];
const archOf=l=>META.find(m=>m.l.id===l.id)?.arch||'Midrange';
const sparkPts=(h,w=60,hh=18)=>{const mn=Math.min(...h),mx=Math.max(...h);return h.map((v,i)=>`${(i/(h.length-1)*w).toFixed(1)},${(hh-2-(v-mn)/(mx-mn||1)*(hh-4)).toFixed(1)}`).join(' ');};

/* ============ A · ARÈNE — plateau esport ============ */
function arene(){
  const {d,me,opp,rank,last}=JD, wr=Math.round(deckWr(d));
  return `<div class="jA jx">
  <header class="a-top"><div class="a-logo">RIFT<i>//</i><b>ARÈNE</b></div>
    <nav class="a-tabs">${JTABS.map(([k,l],i)=>`<a class="${i?'':'on'}" data-t="${l}"><span>${l}</span></a>`).join('')}</nav>
    <div class="a-live"><i></i>J-${NEXT.inD} · SOIRÉE #7</div>
    <button class="a-swap" data-swap title="Passer à l'univers Collection">COLLECTION</button></header>
  <main class="a-main">
    <section class="a-hero" style="--art:url(${F}${d.leg.id}.webp)"><div class="a-hero-in">
      <span class="a-tag">DECK DU MOMENT</span><h1>${esc(d.name)}</h1>
      <div class="a-sub">${shortN(d.leg)} · ${archOf(d.leg)} · ✓ légal</div>
      <div class="a-bug"><div><small>VICTOIRES</small><b>${wr}<i>%</i></b></div><div><small>BILAN</small><b>${d.wins}-${d.losses}</b></div><div><small>ELO</small><b>${me.elo}<em>▲18</em></b></div><div><small>RANG</small><b>#${rank}</b></div></div>
      <div class="a-cta"><button class="a-btn" data-toast="Compteur lancé">▶ LANCER UNE PARTIE</button><button class="a-btn ghost" data-toast="Feuille de deck PDF">FEUILLE PDF</button></div>
    </div></section>
    <section class="a-vs"><span class="a-tag pink">PROCHAIN MATCH</span>
      <div class="a-vsrow"><div class="a-pl me" style="--art:url(${F}${me.leg.id}.webp)"><b>TOI</b><small>${shortN(me.leg)}</small></div><div class="a-vsx">VS</div><div class="a-pl op" style="--art:url(${F}${opp.leg.id}.webp)"><b>${esc(opp.name).toUpperCase()}</b><small>${shortN(opp.leg)}</small></div></div>
      <div class="a-clock">${[['05','JOURS'],['04','H'],['12','MIN'],['40','S']].map(([n,u])=>`<div><b>${n}</b><small>${u}</small></div>`).join('')}</div>
      <div class="a-where">${NEXT.name} · ${NEXT.day} ${NEXT.hour} · ${NEXT.where}<br>${NEXT.fmt}</div></section>
    <section class="a-card"><h3>CLASSEMENT <span>DU CERCLE</span></h3>${CIRCLE.slice(0,5).map((p,k)=>`<div class="a-rk ${p.id==='me'?'me':''}"><b>${k+1}</b><span class="n">${esc(p.name)}</span><span class="a-bar"><i style="width:${Math.max(10,(p.elo-1300)/2.6)}%"></i></span><span class="e">${p.elo}</span></div>`).join('')}</section>
    <section class="a-card"><h3>MÉTA <span>TOP 5</span></h3><div class="a-meta">${META.slice(0,5).map(m=>`<div class="a-lg"><span class="pic" style="background-image:url(${T}${m.l.id}.webp)"></span><span class="t t${m.tier}">${m.tier}</span><b>${m.share}%</b><small>${shortN(m.l)}</small></div>`).join('')}</div></section>
    <section class="a-card"><h3>FORME <span>10 DERNIERS</span></h3><div class="a-form">${last.map(m=>`<i class="${m.win?'w':'l'}"></i>`).join('')}</div><div class="a-formlab"><span>${last.filter(m=>m.win).length} V</span><span>${last.filter(m=>!m.win).length} D</span></div></section>
  </main>
  <footer class="a-ticker"><b>EN DIRECT</b><div class="mq"><div>${[...NEWS,...NEWS].map(n=>`<span><em>${n.tag.toUpperCase()}</em>${esc(n.t)}</span>`).join('')}</div></div></footer>
  </div>`;
}

/* ============ B · ORBITE — cosmique, verre dépoli ============ */
function orbite(){
  const {d,me,last}=JD, wr=deckWr(d);
  const R=[[78,48],[132,82],[184,114]];
  const planets=META.slice(0,9).map((m,k)=>{const ring=k<2?0:k<5?1:2;const ang=(k*131+25)*Math.PI/180;const s=Math.round(24+m.share*1.9);
    return `<span class="b-planet ${m.tier==='S'?'s':''}" title="${shortN(m.l)} · ${m.share} %" style="left:calc(50% + ${(Math.cos(ang)*R[ring][0]).toFixed(0)}px);top:calc(50% + ${(Math.sin(ang)*R[ring][1]).toFixed(0)}px);width:${s}px;height:${s}px;background-image:url(${T}${m.l.id}.webp);animation-delay:-${k*0.7}s"></span>`;}).join('');
  const C=2*Math.PI*58;
  return `<div class="jB jx">
  <header class="b-top"><span class="b-orb"></span><div class="b-hi">bonsoir, <b>toi</b><small>sam. 29 novembre · ${NEXT.name.toLowerCase()} dans ${NEXT.inD} jours</small></div>
    <div class="b-search">⌕ &nbsp;chercher un deck, une légende, une règle…</div><button class="b-swap" data-swap title="Passer à l'univers Collection">↺ collection</button></header>
  <main class="b-bento">
    <section class="g b-deck"><div class="b-art" style="background-image:url(${F}${d.leg.id}.webp)"></div>
      <div><small class="lab">deck du moment</small><h1>${esc(d.name)}</h1><p>${shortN(d.leg)} · ${archOf(d.leg).toLowerCase()} · légal</p>
        <div class="b-pills"><span>${d.wins} victoires</span><span>${d.losses} défaites</span><span class="lime">elo ${me.elo}</span></div>
        <button class="b-btn" data-toast="Compteur lancé">lancer une partie →</button></div>
      <div class="b-ring" style="--p:${wr.toFixed(0)}"><b>${Math.round(wr)}<small>%</small></b></div></section>
    <section class="g b-next"><small class="lab">prochaine soirée</small>
      <div class="b-count"><svg viewBox="0 0 130 130"><circle cx="65" cy="65" r="58"/><circle class="arc" cx="65" cy="65" r="58" stroke-dasharray="${C*2/7} ${C}"/></svg><div><b>${NEXT.inD}</b><small>jours</small></div></div>
      <p><b>${NEXT.name}</b><br>${NEXT.day} · ${NEXT.hour} · ${NEXT.where}</p></section>
    <section class="g b-orbit"><small class="lab">méta · plus une légende est proche du centre, plus elle est jouée</small>
      <div class="b-sys"><i class="o o1"></i><i class="o o2"></i><i class="o o3"></i><span class="b-sun"></span>${planets}</div></section>
    <section class="g b-league"><small class="lab">ligue du cercle</small>
      ${CIRCLE.slice(0,5).map(p=>`<div class="b-row ${p.id==='me'?'me':''}"><span class="b-av" style="--c:${p.col}">${p.name[0]}</span><span>${esc(p.name)}</span><svg class="b-spark" viewBox="0 0 60 18"><polyline points="${sparkPts(p.hist)}"/></svg><b>${p.elo}</b></div>`).join('')}
      <small class="lab" style="display:block;margin-top:12px">ta forme</small><div class="b-dots">${last.map(m=>`<i class="${m.win?'w':'l'}"></i>`).join('')}</div></section>
    <section class="g b-news"><small class="lab">actus</small>${NEWS.slice(0,3).map(n=>`<div class="b-nw"><span class="b-chip">${n.tag.toLowerCase()}</span><p>${esc(n.t)}</p><small>${n.d}</small></div>`).join('')}</section>
  </main>
  <nav class="b-dock">${JTABS.map(([k,l],i)=>`<a class="${i?'':'on'}" data-t="${l}">${svg(k)}<span>${l.toLowerCase()}</span></a>`).join('')}</nav>
  </div>`;
}

/* ============ C · LA FEUILLE — gazette du Cercle, thème clair ============ */
function feuille(){
  const {d,me,rank,last}=JD, wr=Math.round(deckWr(d));
  const P=SWISS.players;
  return `<div class="jC jx">
  <header class="c-mast"><div class="c-line"><span>N° 47 · ÉDITION DU SOIR</span><h1>La Feuille<small>gazette du Cercle · Riftbound</small></h1><span>SAMEDI 29 NOVEMBRE 2026</span></div>
    <nav class="c-tabs">${JTABS.map(([k,l],i)=>`<a class="${i?'':'on'}" data-t="${l}">${l}</a>`).join('')}<span class="grow"></span><button class="c-swap" data-swap title="Passer à l'univers Collection">Collection</button></nav></header>
  <main class="c-cols">
    <article class="c-lead"><span class="c-kick">À LA UNE</span><h2>« ${esc(d.name)} » est prêt pour vendredi.</h2>
      <p class="c-dek">${wr} % de victoires sur ${d.wins+d.losses} matchs. La liste est légale, la feuille de deck est à imprimer.</p>
      <figure class="c-fig"><div class="c-img" style="--img:url(${F}${d.leg.id}.webp)"></div><figcaption>${shortN(d.leg)}, ta Légende du moment.</figcaption></figure>
      <table class="c-stats"><tr><th>BILAN</th><th>VICTOIRES</th><th>ELO</th><th>RANG</th></tr><tr><td>${d.wins}–${d.losses}</td><td>${wr} %</td><td>${me.elo}</td><td>${rank}<sup>e</sup></td></tr></table>
      <div class="c-act"><button class="c-btn" data-toast="Compteur lancé">Lancer une partie</button><button class="c-btn ghost" data-toast="Feuille de deck PDF">Feuille de deck</button></div></article>
    <div class="c-mid">
      <section><span class="c-kick">PROCHAINE SOIRÉE</span><div class="c-big">J–${NEXT.inD}</div><p><b>${NEXT.name}</b><br>${NEXT.day}, ${NEXT.hour}, ${NEXT.where}<br><i>${NEXT.fmt}</i></p>
        <ul class="c-check"><li class="ok">Deck enregistré</li><li class="ok">Feuille de deck imprimée</li><li>Sleeves neuves</li><li>Confirmer à Hugo</li></ul></section>
      <section class="c-res"><span class="c-kick">SOIRÉE #6 · TABLEAU FINAL</span>
        <div class="c-brk"><div class="r"><div class="m"><span class="w">${esc(P[0].name)}</span><span>${esc(P[3].name)}</span></div><div class="m"><span class="w">${esc(P[1].name)}</span><span>${esc(P[2].name)}</span></div></div>
        <div class="r"><div class="m"><span class="w">${esc(P[0].name)}</span><span>${esc(P[1].name)}</span></div></div><div class="ch"><b>${esc(P[0].name)}</b></div></div>
        <span class="c-stamp">Vainqueur</span></section>
    </div>
    <div class="c-side">
      <section><span class="c-kick">CLASSEMENT DU CERCLE</span><table class="c-rank">${CIRCLE.slice(0,6).map((p,k)=>`<tr class="${p.id==='me'?'me':''}"><td>${k+1}</td><td>${esc(p.name)}</td><td>${p.w}–${p.l}</td><td>${p.elo}</td></tr>`).join('')}</table></section>
      <section><span class="c-kick">MÉTA DE LA SEMAINE</span>${META.slice(0,5).map(m=>`<div class="c-bar"><span>${shortN(m.l)}</span><i style="width:${(m.share*5.5).toFixed(0)}%"></i><b>${m.share} %</b></div>`).join('')}</section>
      <section><span class="c-kick">TA FORME</span><div class="c-form">${last.map(m=>`<i class="${m.win?'w':'l'}">${m.win?'V':'D'}</i>`).join('')}</div></section>
    </div>
  </main></div>`;
}

/* ============ téléphone : le compteur, dans chaque identité ============ */
function phoneJ(id){
  const {d,opp}=JD;
  const pts=n=>`<div class="pp">${Array.from({length:8},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')}</div>`;
  return `<div class="jphone p${id}">
    <div class="ps opp" style="--art:url(${F}${opp.leg.id}.webp)"><span class="nm">${esc(opp.name)} · ${shortN(opp.leg)}</span><b class="sc">5</b>${pts(5)}</div>
    <div class="pmid"><span data-toast="Dé : 4">⚂</span><span class="tm">32:14<small>tour 7 · toi</small></span><span data-toast="Codex : arbitrage express">§</span></div>
    <div class="ps me" style="--art:url(${F}${d.leg.id}.webp)">${pts(6)}<b class="sc">6</b><span class="nm">Toi · ${esc(d.name)}</span></div>
    <nav class="pnav">${['QG','Decks','Table','Méta','Plus'].map((l,i)=>`<span class="${i===2?'on':''}">${l}</span>`).join('')}</nav></div>`;
}

const IDS={
  A:{name:'Arène',tag:'Plateau esport, comme une diffusion en direct',render:arene,
    sw:[['#07080b','Carbone'],['#16e0ff','Cyan · toi'],['#ff2e63','Rose · adversaire'],['#f2f4f7','Blanc plateau']],
    type:[['Bahnschrift Condensed','Titres en capitales italiques','font:700 italic 26px \'Bahnschrift Condensed\',Bahnschrift;text-transform:uppercase'],['JetBrains Mono','Scores, chronos, Elo','font:700 22px \'JetBrains Mono\'']],
    shape:'<span class="shp a1"></span><span class="shp a2"></span><span class="shp a3"></span>',
    shapeTxt:'Parallélogrammes inclinés à 14°, coins coupés, bandeau d\'actus qui défile.',
    vs:'Collection est un trésor calme. Arène est un plateau télé : contraste dur, mouvement, deux couleurs d\'équipe (toi en cyan, l\'adversaire en rose) que l\'on retrouve partout, du compteur au classement.',
    nav:'Onglets horizontaux inclinés en haut, comme un menu de jeu vidéo. Pas de rail latéral.'},
  B:{name:'Orbite',tag:'Cosmique, la Faille vue côté jeu',render:orbite,
    sw:[['#0a0616','Vide ultraviolet'],['#8b5cff','Violet faille'],['#d6ff3d','Citron acide'],['#ff5fd2','Magenta']],
    type:[['Segoe UI Light','grands chiffres fins, en minuscules','font:300 28px \'Segoe UI\''],['Segoe UI Semibold','libellés courts','font:600 16px \'Segoe UI\'']],
    shape:'<span class="shp b1"></span><span class="shp b2"></span><span class="shp b3"></span>',
    shapeTxt:'Cercles, orbites, verre dépoli, pilules, halo lumineux.',
    vs:'Collection est faite d\'or et d\'angles. Orbite est faite de lumière et de courbes. La méta devient un système solaire : plus une Légende est jouée, plus elle orbite près du centre.',
    nav:'Un dock flottant en bas, centré. L\'onglet actif s\'allume en citron et affiche son nom.'},
  C:{name:'La Feuille',tag:'Gazette du Cercle, feuille de match imprimée',render:feuille,
    sw:[['#f1ede3','Papier'],['#151515','Encre'],['#e0301e','Rouge tampon'],['#1f47c8','Stylo bleu']],
    type:[['Bahnschrift Condensed','Manchettes','font:700 30px \'Bahnschrift Condensed\',Bahnschrift;text-transform:uppercase'],['Georgia + JetBrains Mono','Texte courant, données','font:italic 18px Georgia']],
    shape:'<span class="shp c1"></span><span class="shp c2"></span><span class="shp c3">1<sup>er</sup></span>',
    shapeTxt:'Filets noirs, colonnes, tableaux, cases à cocher, tampons rouges. Thème clair.',
    vs:'Collection est sombre et précieuse. La Feuille est claire, imprimée, faite pour être lue autour d\'une table : chaque soirée devient une édition du journal du Cercle.',
    nav:'Un bandeau de journal en haut avec ses rubriques. Un marque-page « Collection » en or rappelle l\'autre univers.'},
};

function idSheet(id){
  const I=IDS[id];
  return `<div class="sheet"><h3>${I.name} <small>${I.tag}</small></h3>
    <div class="sw">${I.sw.map(([h,n])=>`<div><i style="background:${h}"></i><b>${n}</b><small>${h}</small></div>`).join('')}</div>
    <div class="ty">${I.type.map(([f,u,css])=>`<div><span style="${css}">Aa Riftbound 08:00</span><small>${f} · ${u}</small></div>`).join('')}</div>
    <div class="sh"><div class="shps">${I.shape}</div><p>${I.shapeTxt}</p></div>
    <p><b>Navigation.</b> ${I.nav}</p><p><b>Pourquoi c'est différent.</b> ${I.vs}</p></div>`;
}

/* toast autonome (les pages identités n'ont pas de #app) */
function jtoast(t){document.querySelector('.jtoast')?.remove();const d=document.createElement('div');d.className='jtoast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),2200);}
