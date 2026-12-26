import React, { useMemo, useState, useEffect } from 'react';
import { getMatcher, getCardThumbUrl } from '../../lib/cardMatcher.js';
import { useMonde } from '../../lib/worldSources.js';
import { legendCatalog, legendStats, galleryRows, searchLegends } from '../../lib/legendGallery.js';
import { loadLegendTips } from '../../lib/legendTips.js';
import { t } from '../../lib/i18n.js';
import { openLegendTips } from '../../lib/legendTipsNav.js';
import { domainName } from '../../lib/deckBoard.js';
import { useBackHandler } from '../../lib/backButton.js';

export default function LegendesTab({ ownedNames = [] }) {
 const monde=useMonde(); const [tips,setTips]=useState({}); const [q,setQ]=useState(''); const [domain,setDomain]=useState(null); const [style,setStyle]=useState(null); const [ownedOnly,setOwnedOnly]=useState(false); const [expanded,setExpanded]=useState(null);
 useEffect(()=>{loadLegendTips().then(setTips)},[]);
 const data=useMemo(()=>{const cards=(getMatcher().cards||[]).map(c=>getMatcher().getCardData(c.id)); const catalog=legendCatalog(cards);const stats=legendStats(monde,getMatcher().getCardData.bind(getMatcher()),cards);const rows=galleryRows({catalog,stats,tips,ownedLegends:ownedNames});return {catalog,stats,rows};},[monde,tips,ownedNames]);
 useBackHandler(!!expanded,()=>{setExpanded(null);return true;});
 const filtered=useMemo(()=>{const full=new Map(data.rows.flatMap(r=>r.items).map(x=>[x.card.id,x]));return searchLegends(data.catalog,q).map(x=>full.get(x.card.id)||x).filter(x=>(!domain||x.domains.includes(domain))&&(!ownedOnly||x.owned)&&(!style||String(x.style?.style||'').toLowerCase()===style));},[data,q,domain,ownedOnly,style]);
 const rows=expanded?[{title:expanded,items:filtered.filter(x=>{const r=data.rows.find(y=>y.title===expanded);return r?.items.some(z=>z.card.id===x.card.id);})}]:data.rows.map(r=>({...r,items:r.items.filter(x=>filtered.some(y=>y.card.id===x.card.id))})).filter(r=>r.items.length);
 const tile=x=><button type="button" className="lgx-tile" key={x.card.id} onClick={()=>openLegendTips(x.card.id)}>{x.owned&&<span className="lgx-ownedmark">✓</span>}<span className={`lgx-style${x.style?.source==='estime'?' auto':''}`}>{x.style?.style||t('meta.a_decouvrir')}</span><img src={getCardThumbUrl(x.card.id)} alt="" loading="lazy"/><b>{x.name}</b><small>{x.stat?.n?`${x.stat.n} ${t('meta.listes')}`:x.domains.map(domainName).join(' · ')}</small></button>;
 return <main className="lgx-gallery"><div><h1>{t('nav.legendes')}</h1><p className="muted">{t('meta.legendes',{n:data.catalog.length})}</p><input className="lgx-search" value={q} onChange={e=>setQ(e.target.value)} placeholder={t('meta.chercher_une_legende')}/></div><nav className="lgx-filter">{[['all',t('matchs.toutes')],...['fury','calm','mind','body','chaos','order'].map(d=>[d,domainName(d)])].map(([d,l])=><button key={d} className={(domain||'all')===d?'on':''} onClick={()=>setDomain(d==='all'?null:d)}>{l}</button>)}{['rapide','sorts','milieu'].map(s=><button key={s} className={style===s?'on':''} onClick={()=>setStyle(style===s?null:s)}>{s==='milieu'?t('meta.milieu'):s==='sorts'?t('meta.sorts'):t('meta.rapide')}</button>)}<button className={ownedOnly?'on':''} onClick={()=>setOwnedOnly(!ownedOnly)}>{t('meta.je_la_possede')}</button></nav>{data.catalog.length>0&&!rows.length&&<p className="lgx-empty">{t('meta.aucune_legende_avec_ces_filtres')}</p>}{rows.map(r=><section key={r.title}><h2>{r.title} <button type="button" onClick={()=>setExpanded(expanded===r.title?null:r.title)}>{expanded?t('collection.retour'):t('meta.voir_tout')}</button></h2><div className="lgx-row">{r.items.map(tile)}</div></section>)}</main>;
}
