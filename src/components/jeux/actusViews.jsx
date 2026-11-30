import React, { useMemo, useState } from 'react';

import { getBanlist } from '../../lib/banlist.js';
import { useContentNotices } from '../../lib/contentNotices.js';
import { readNextEvent } from '../../lib/arena.js';
import { buildNews, mergeNews, filterNews, relativeDate, KIND_STYLE, NEWS_KINDS } from '../../lib/news.js';
import { readSceaux } from '../../lib/cercle.js';
import { useMonde, worldNewsItems } from '../../lib/worldSources.js';
import { tx, locale } from '../../lib/i18n.js';
import { thumbOf } from './bits.jsx';
import { Chip, Grow, H, Head, Tabs } from './bits.jsx';
import { MondeRefresh } from './mondeViews.jsx';

/**
 * Vues Actus (PLAN-jeux-pages.md § 6, maquette arene-pages.html#actus /
 * arene-mobile.html « Actus ») : fil filtrable (banlist, contenu, officiels,
 * Cercle), pastilles « te concerne », calendrier, interrupteurs de sources.
 * Lecture seule ; rien n'est envoyé.
 */

export const NEWS_SRC_KEY = 'rf_news_srcs';

const SRC_DEFS = [
  { id: 'ban', label: () => tx('Site officiel Riftbound (annonces, banlist)') },
  { id: 'res', label: () => tx('Résultats de tournois publics') },
  { id: 'spo', label: () => tx('Spoilers de la prochaine extension') },
  { id: 'cer', label: () => tx('Ton Cercle (sceaux reçus)') },
  { id: 'off', label: () => tx('Contenu de l’app (cartes, traductions)') },
];

export function readNewsSrcs(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(NEWS_SRC_KEY) || 'null');
    if (v && typeof v === 'object') return { ban: v.ban !== false, res: v.res !== false, spo: v.spo !== false, cer: v.cer !== false, off: v.off !== false };
  } catch { /* ignore */ }
  return { ban: true, res: true, spo: true, cer: true, off: true };
}

export function writeNewsSrcs(srcs, storage = globalThis.localStorage) {
  try { storage?.setItem(NEWS_SRC_KEY, JSON.stringify(srcs)); } catch { /* ignore */ }
}

/** Toutes les actus disponibles, filtrées par les sources cochées. */
export function useNews(org) {
  const notices = useContentNotices();
  const ban = getBanlist();
  const event = readNextEvent();
  const seals = useMemo(() => readSceaux(), []);
  const monde = useMonde(); // sources « monde » lues depuis le PC (ETUDE-sources-jeux.md), servies à la synchro
  const [srcs, setSrcs] = useState(() => readNewsSrcs());
  const items = useMemo(() => mergeNews(buildNews({
    ban: srcs.ban ? ban : null,
    notices: srcs.off ? notices : null,
    event: srcs.cer ? event : null,
    seals: srcs.cer ? seals : [],
    decks: org.decks.items,
  }), worldNewsItems(monde).filter(n => srcs[n.kind] !== false)), [srcs, ban, notices, event, seals, org.decks.items, monde]);
  const setSrc = (id, on) => setSrcs(s => { const n = { ...s, [id]: on }; writeNewsSrcs(n); return n; });
  return { items, srcs, setSrc, event };
}

const KIND_TABS = [['tout', () => tx('Tout')], ['ban', () => tx('Banlist')], ['spo', () => tx('Spoilers')], ['res', () => tx('Tournois')], ['off', () => tx('Officiel')], ['cer', () => tx('Cercle')]];

/** Fil d'actus (maquette .feed/.it). */
export function Feed({ items, filt, onFilt, onWish, onOpenCard, now = Date.now() }) {
  const list = filterNews(items, filt);
  return (
    <div className="feed">
      {list.length === 0 && <p className="a-where">{tx('Rien pour l’instant dans ce filtre.')}</p>}
      {list.map(n => {
        const st = KIND_STYLE[n.kind] || KIND_STYLE.off;
        return (
          <div className="it" key={n.id} style={{ '--c': st.col }}>
            <div>
              <span className="jp-src">{st.tag()} · {relativeDate(n.date, now)}</span>
              <h4>{n.title}</h4>
              <p>{n.text}</p>
              {n.concerns?.length > 0 && (
                <div className="br">{n.concerns.map((c, i) => <Chip key={i} p>{c}</Chip>)}</div>
              )}
              {n.url && <div className="br"><a href={n.url} target="_blank" rel="noreferrer" style={{ color: '#16e0ff', fontSize: 12 }}>{tx('Voir la source ↗')}</a></div>}
            </div>
            {n.cards?.length > 0 && (
              <div className="imgs">
                {n.cards.slice(0, 4).map(id => (
                  <div className="spo" key={id}>
                    <img src={thumbOf(id)} alt={id} onClick={() => onOpenCard?.(id)} />
                    {n.kind === 'spo' && <button type="button" className="hrt" title={tx('Ajouter aux Souhaits')} onClick={() => onWish?.(id)}>♥</button>}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Colonne droite : calendrier + sources (maquette .cal/.srcs). */
export function CalSide({ event, items, srcs, setSrc, now = Date.now() }) {
  const rows = useMemo(() => {
    const out = [];
    if (event?.dateIso) {
      const d = new Date(event.dateIso);
      out.push({ d, title: event.name || tx('Prochaine soirée'), sub: `${event.place || ''}${event.format ? ` · ${event.format}` : ''}`.trim() });
    }
    for (const n of (items || []).filter(i => i.date > now).slice(0, 5)) {
      const d = new Date(n.date);
      out.push({ d, title: n.title, sub: KIND_STYLE[n.kind]?.tag() || '' });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, 6);
  }, [event, items, now]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, overflow: 'hidden' }}>
      <div className="cal">
        <H>{tx('CALENDRIER')}</H>
        {rows.length === 0 && <p className="a-where">{tx('Aucune date à venir : prévois une soirée depuis le QG.')}</p>}
        {rows.map((r, i) => (
          <div className="r" key={i}>
            <div className="d"><b>{String(r.d.getDate()).padStart(2, '0')}</b><small>{r.d.toLocaleDateString(locale(), { month: 'short' }).toUpperCase()}</small></div>
            <div><b style={{ font: '600 14px "Barlow Condensed", Bahnschrift, sans-serif' }}>{r.title}</b><div style={{ fontSize: 12, color: '#7f8694' }}>{r.sub}</div></div>
          </div>
        ))}
      </div>
      <div className="cal srcs">
        <H>{tx('SOURCES')} <span>{tx('lues en ligne, rien n’est envoyé')}</span></H>
        {SRC_DEFS.map(s => (
          <label key={s.id}>
            <input type="checkbox" checked={srcs[s.id] !== false} onChange={(e) => setSrc(s.id, e.target.checked)} />
            {s.label()}
          </label>
        ))}
      </div>
    </div>
  );
}

export function ActusHead({ filt, onFilt, items }) {
  const concerns = (items || []).filter(i => i.concerns?.length).length;
  return (
    <Head>
      <Tabs tabs={KIND_TABS.map(([id, l]) => [id, l()])} value={filt} onChange={onFilt} ariaLabel={tx('Filtrer les actus')} />
      <Grow />
      <MondeRefresh />
      {concerns > 0 && <Chip p>{tx('{n} te concernent', { n: concerns })}</Chip>}
    </Head>
  );
}

export { NEWS_KINDS };
