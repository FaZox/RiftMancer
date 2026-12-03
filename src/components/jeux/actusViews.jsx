import React, { useMemo, useState } from 'react';

import { getBanlist } from '../../lib/banlist.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { groupKey } from '../../lib/cardsBrowser.js';

import { readNextEvent } from '../../lib/arena.js';

import { pourToi, pinnedBan, filterByTheme, relativeDate, THEME_TABS, THEME_STYLE, NEWS_THEMES, recentNewCardIds } from '../../lib/news.js';

import { useMonde, worldNewsItems } from '../../lib/worldSources.js';

import { tx, locale, getLang } from '../../lib/i18n.js';

import { getPrefs, setPrefs } from '../../lib/uiPrefs.js';

import { legendIdByName, thumbOf } from './bits.jsx';

import { Grow, Tabs } from './bits.jsx';

import { MondeRefresh } from './mondeViews.jsx';

/**
 * Vues Actus — maquette retenue 01 « Fil » (archive/maquettes/jeux/actus-maquettes.html,
 * PLAN-actus.md § 6) : en-tête à onglets de thèmes avec compteurs, bandeau
 * « Pour toi », fil de cartes « vignette + thème + titre + résumé + source +
 * Lire sur le site ↗ » (banlist épinglée, secondaires repliées en bas), colonne
 * calendrier à droite (PC) / bandeaux défilants (téléphone). Lecture seule.
 */

/** Toutes les actus de la couche « monde » + alertes « Pour toi » + calendrier. */
export function useNews(org, wishlist) {
  const monde = useMonde();
  const ban = getBanlist();
  const event = readNextEvent();
  const items = useMemo(() => worldNewsItems(monde, { lang: getLang() }), [monde]);
  const alerts = useMemo(() => pourToi({
    ban, decks: org.decks.items, newCards: recentNewCardIds(), wishlist, event,
  }), [ban, org.decks.items, wishlist, event]);
  const calendar = useMemo(() => monde?.news?.calendar || [], [monde]);
  return { items, alerts, calendar, event, monde, ban };
}

/** Onglet mémorisé (uiPrefs, clé actusTab — PLAN-actus.md § 6.2). */
export function readActusTab() { const t = getPrefs().actusTab; return NEWS_THEMES.includes(t) ? t : 'tout'; }
export function writeActusTab(t) { setPrefs({ actusTab: t }); }

/** En-tête : onglets de thèmes + compteurs (items principaux), sources, « Lu le … », Actualiser. */
export function ActusHead({ filt, onFilt, items, short = false }) {
  const tabs = THEME_TABS.map(([id, label]) => {
    const n = id === 'tout' ? items.length : items.filter(i => (i.theme || i.kind) === id && i.level === 'main').length;
    return [id, label(), n];
  });
  return (
    <div className="jp-head ac-head">
      <Tabs
        tabs={tabs.map(([id, label]) => [id, label])}
        value={filt}
        onChange={onFilt}
        ariaLabel={tx('Filtrer les actus')}
        counts={Object.fromEntries(tabs.map(([id, , n]) => [id, n]))}
      />
      <Grow />
      <span className="jp-src ac-srcs">Sources <b>Officiel</b> · Riftbound France · riftbound.org · OpenRift</span>
      <MondeRefresh />
    </div>
  );
}

/** Pastille de thème inclinée (maquette .th). */
export function ThemeTag({ k }) {
  const st = THEME_STYLE[k] || THEME_STYLE.comp;
  return <span className={`ac-th ${k}`} style={{ '--c': st.col }}><span>{st.tag()}</span></span>;
}

/** Bandeau « Pour toi » (maquette .pourtoi/.al) — masqué s'il est vide. */
export function PourToi({ alerts, onAction }) {
  if (!alerts?.length) return null;
  return (
    <div className="ac-pourtoi">
      <b>{tx('Pour toi')}</b>
      {alerts.map((a, i) => (
        <div className="ac-al" key={i}>
          <span className={`ac-ic ${a.cls || ''}`}>{a.ic}</span>
          <div><strong>{a.title}</strong><small>{a.sub}</small></div>
          {a.go && <button type="button" className="ac-go" onClick={() => onAction?.(a)}>{a.go} ›</button>}
        </div>
      ))}
    </div>
  );
}

/** Vignette de repli quand l'actu n'a pas d'image (PLAN-actus.md § 6.5). */
function fallbackArt(n, ban) {
  try {
    if ((n.flags || []).includes('ban')) {
      const banned = ban?.formats?.standard?.banned || [];
      const first = banned.map(e => (typeof e === 'string' ? e : (e?.ids || [])[0])).find(id => id && /^.{2,5}-/.test(id));
      if (first) return `url(${thumbOf(first)})`;
    }
    if (n.theme === 'tour' && n.legend) {
      const id = legendIdByName(n.legend);
      if (id) return `url(${thumbOf(id)})`;
    }
    if (n.theme === 'next' || n.theme === 'tour') {
      const words = String(n.title || '').split(/\s+/);
      for (const w of words) {
        const id = legendIdByName(w.replace(/[^A-Za-zÀ-ÿ'’-]/g, ''));
        if (id) return `url(${thumbOf(id)})`;
      }
    }
  } catch { /* pas d'image de repli */ }
  return null;
}

const dateShort = (ts) => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
/** « il y a 18 j » (maquette) : relativeDate redonne la date au-delà de 6 jours, déjà affichée à côté. */
const ago = (ts, now = Date.now()) => {
  const d = Math.floor((now - ts) / 864e5);
  return d < 7 ? relativeDate(ts, now) : tx('il y a {n} j', { n: d });
};

/** Carte d'actu (maquette .it : grille 160px 1fr, vignette en biseau). */
export function ActusItem({ n, pinned = false, compact = false, ban, now, onOpenTournament }) {
  const st = THEME_STYLE[n.theme] || THEME_STYLE.comp;
  const art = n.img ? `url(${n.img})` : fallbackArt(n, ban);
  return (
    <div className={`ac-it${pinned ? ' ac-pinned' : ''}${n.theme === 'tour' ? ' ac-tourn' : ''}`}>
      <div className="ac-vg" style={{ '--art': art || 'none', '--c': st.col }} />
      <div className="ac-bd">
        <div className="ac-r1">
          <ThemeTag k={n.theme || 'comp'} />
          {n.lang === 'en' && getLang() === 'fr' && <span className="ac-en">EN</span>}
          {(n.flags || []).includes('rumor') && <span className="ac-rum">{tx('rumeur')}</span>}
          {pinned && <span className="ac-pin">● {tx('Épinglé · en vigueur')}</span>}
        </div>
        <h4>{n.title}</h4>
        {n.text && <p>{n.text}</p>}
        <div className="ac-r2">
          <span className="ac-meta"><b>{n.src}</b> · {dateShort(n.date)} · {ago(n.date, now)}</span>
          <span className="jp-grow" />
          {n.theme === 'tour'
            ? <button type="button" className="ac-src-a" onClick={() => onOpenTournament?.(n)}>{tx('Voir dans Tournois ›')}</button>
            : n.url && <a className="ac-src-a" href={n.url} target="_blank" rel="noreferrer">{tx('Lire sur le site ↗')}</a>}
        </div>
      </div>
    </div>
  );
}

/** Une carte souhaitée : son id ou une autre impression du même oracle est dans les Souhaits. */
function isWished(id, wishlist) {
  const by = wishlist?.byCard;
  if (!by) return false;
  if (by[id]) return true;
  const c = getMatcher().getCardData(id);
  if (!c) return false;
  const k = groupKey(c);
  return Object.keys(by).some(w => { const x = getMatcher().getCardData(w); return x && groupKey(x) === k; });
}

/**
 * Carte « nouvelles cartes au catalogue » (PLAN-actus.md § 6.4) : discrète
 * (thème Prochaines sorties), 4 images avec ♥ sur les souhaitées ; mise en
 * avant (en tête du fil) si l'une est dans les Souhaits.
 */
function NewCardsItem({ ids, wishlist, onOpenCard }) {
  const wished = ids.filter(id => isWished(id, wishlist));
  const shown = [...wished, ...ids.filter(id => !wished.includes(id))].slice(0, 4);
  const names = [...new Set(ids.map(id => getMatcher().getCardData(id)?.name).filter(Boolean))].slice(0, 4);
  return (
    <div className={`ac-it ac-newcards${wished.length ? ' ac-wished' : ''}`}>
      <div className="ac-vg4">
        {shown.map(id => (
          <button type="button" key={id} onClick={() => onOpenCard?.(id)} disabled={!onOpenCard}
            style={{ backgroundImage: `url(${thumbOf(id)})` }} aria-label={getMatcher().getCardData(id)?.name || id}>
            {wished.includes(id) && <i>♥</i>}
          </button>
        ))}
      </div>
      <div className="ac-bd">
        <div className="ac-r1"><ThemeTag k="next" /></div>
        <h4>{tx('{n} nouvelles cartes au catalogue', { n: ids.length })}</h4>
        <p>{wished.length ? `♥ ${tx('{k} dans tes Souhaits', { k: wished.length })} · ` : ''}{names.join(', ')}{ids.length > names.length ? '…' : ''}</p>
      </div>
    </div>
  );
}

/** Ligne compacte du repli « Aussi : … » (sans vignette). */
function FoldRow({ n, now }) {
  return (
    <div className="ac-it ac-foldrow">
      <div className="ac-bd">
        <div className="ac-r1"><ThemeTag k={n.theme || 'comp'} />{n.lang === 'en' && getLang() === 'fr' && <span className="ac-en">EN</span>}</div>
        <h4>{n.title}</h4>
        <div className="ac-r2">
          <span className="ac-meta"><b>{n.src}</b> · {dateShort(n.date)} · {ago(n.date, now)}</span>
          <span className="jp-grow" />
          {n.url && <a className="ac-src-a" href={n.url} target="_blank" rel="noreferrer">{tx('Lire sur le site ↗')}</a>}
        </div>
      </div>
    </div>
  );
}

/** Fil (maquette .feed) : banlist épinglée en tête, puis date décroissante, repli des secondaires en bas. */
export function Feed({ items, theme, ban, wishlist, now = Date.now(), onOpenTournament, onOpenCard }) {
  const [open, setOpen] = useState(false);
  const newIds = useMemo(() => [...new Set(recentNewCardIds())].filter(id => getMatcher().getCardData(id)), [items]); // eslint-disable-line react-hooks/exhaustive-deps -- items change quand le catalogue arrive (rb:catalog) : recalcul voulu
  const showNew = newIds.length > 0 && (theme === 'tout' || theme === 'next');
  const newWished = showNew && newIds.some(id => isWished(id, wishlist));
  const list = filterByTheme(items, theme);
  const pin = pinnedBan(list);
  const rest = list.filter(i => i !== pin);
  const secondaries = rest.filter(i => i.level === 'secondary');
  const mains = rest.filter(i => i.level !== 'secondary');
  const foldCounts = useMemo(() => {
    const c = { bestof: 0, na: 0, produit: 0, regles: 0 };
    for (const s of secondaries) {
      if ((s.flags || []).includes('bestof')) c.bestof++;
      else if ((s.flags || []).includes('na')) c.na++;
      else if (s.theme === 'next') c.produit++;
      else if (s.theme === 'rules') c.regles++;
      else c.produit++;
    }
    return c;
  }, [secondaries]);
  const hasFold = secondaries.length > 0;
  const newCard = showNew ? <NewCardsItem ids={newIds} wishlist={wishlist} onOpenCard={onOpenCard} /> : null;
  if (!list.length && !newCard) {
    return (
      <div className="ac-feed ac-scroll">
        <p className="a-where">{items.length ? tx('Aucune actu pour ce thème sur 60 jours.') : tx('Les actus apparaîtront après une première lecture, depuis l’app PC.')}</p>
        {!items.length && <p><MondeRefresh /></p>}
      </div>
    );
  }
  return (
    <div className="ac-feed ac-scroll">
      {pin && <ActusItem n={pin} pinned ban={ban} now={now} onOpenTournament={onOpenTournament} />}
      {newWished && newCard}
      {mains.map(n => <ActusItem key={n.id} n={n} ban={ban} now={now} onOpenTournament={onOpenTournament} />)}
      {!newWished && newCard}
      {hasFold && !open && (
        <div className="ac-fold">
          <span>{tx('Aussi :')}</span>
          {foldCounts.bestof > 0 && <b>{tx('{n} « Best of »', { n: foldCounts.bestof })}</b>}
          {foldCounts.na > 0 && <b>{tx('{n} annonce(s) Amérique du Nord', { n: foldCounts.na })}</b>}
          {foldCounts.produit > 0 && <b>{tx('{n} produit(s)', { n: foldCounts.produit })}</b>}
          {foldCounts.regles > 0 && <b>{tx('{n} version(s) des règles', { n: foldCounts.regles })}</b>}
          <span className="jp-grow" />
          <button type="button" className="ac-foldbtn" onClick={() => setOpen(true)}><u>{tx('Déplier ▾')}</u></button>
        </div>
      )}
      {hasFold && open && (
        <>
          {secondaries.map(n => <FoldRow key={n.id} n={n} now={now} />)}
          <div className="ac-fold">
            <span className="jp-grow" />
            <button type="button" className="ac-foldbtn" onClick={() => setOpen(false)}><u>{tx('Replier ▴')}</u></button>
          </div>
        </>
      )}
    </div>
  );
}

const CAL_COLOR = { release: '#b48cff', rules: '#ff8a80', event: '#3ddc97', ban: '#ff8a80' };

const calRow = (c, i) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(c.date || '') ? new Date(`${c.date}T12:00:00`) : new Date(c.dateIso || c.date || Date.now());
  return (
    <div className="ac-cr" key={i} style={{ '--c': c.color || CAL_COLOR[c.kind] || '#16e0ff' }}>
      <div className="ac-d"><b>{String(d.getDate()).padStart(2, '0')}</b><small>{d.toLocaleDateString(locale(), { month: 'short' }).toUpperCase()}</small></div>
      <div><strong>{c.title}</strong><span>{c.sub || c.detail || ''}</span></div>
    </div>
  );
};

/** Entrées du calendrier : soirée du Cercle (locale) + news.calendar + banlist en vigueur. */
export function useCalendarRows(news) {
  return useMemo(() => {
    const out = [];
    if (news.event?.dateIso) {
      out.push({ dateIso: news.event.dateIso, kind: 'event', title: news.event.name || tx('Soirée du Cercle'), sub: [news.event.place, news.event.format].filter(Boolean).join(' · ') });
    }
    for (const c of news.calendar || []) {
      out.push({ date: c.date, kind: c.kind, title: c.kind === 'release' ? tx('Sortie de {set}', { set: c.title }) : (c.rulesKind === 'tournament' ? tx('Règles de tournoi') : c.rulesKind === 'core' ? tx('Règles de base') : c.title), sub: c.detail || '' });
    }
    if (news.ban?.updatedAt) {
      const ts = /^\d{4}-\d{2}-\d{2}/.test(news.ban.updatedAt) ? Date.parse(`${news.ban.updatedAt}T12:00:00`) : Date.now();
      out.push({ date: news.ban.updatedAt.slice(0, 10), kind: 'ban', title: tx('Banlist {set} en vigueur', { set: news.ban.set || 'Radiance' }), sub: tx('depuis {n} jours', { n: Math.max(0, Math.floor((Date.now() - ts) / 864e5)) }) });
    }
    return out.sort((a, b) => String(a.dateIso || a.date).localeCompare(String(b.dateIso || b.date)));
  }, [news.event, news.calendar, news.ban]);
}

/** « À venir » : soirée + sorties d'aujourd'hui ou plus tard (la banlist et les règles vont dans « En vigueur »). */
export function upcomingRows(rows, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  return rows.filter(r => (r.kind === 'event' || r.kind === 'release') && String(r.dateIso || r.date).slice(0, 10) >= today);
}

/** Colonne droite PC (maquette .aside) : À venir · En vigueur · Sources. */
export function CalSide({ rows }) {
  const aVenir = upcomingRows(rows).slice(0, 5);
  const enVigueur = rows.filter(r => r.kind === 'ban' || r.kind === 'rules');
  return (
    <div className="ac-aside ac-scroll">
      <div className="ac-card ac-cal">
        <h3 className="ac-h">{tx('À venir')} <span>{tx('calendrier')}</span></h3>
        {aVenir.length ? aVenir.map(calRow) : <p className="ac-note">{tx('Aucune date annoncée.')}</p>}
      </div>
      <div className="ac-card ac-cal">
        <h3 className="ac-h">{tx('En vigueur')}</h3>
        {enVigueur.length ? enVigueur.map(calRow) : <p className="ac-note">{tx('Rien en vigueur pour l’instant.')}</p>}
      </div>
      <div className="ac-card">
        <h3 className="ac-h">{tx('Sources')} <span>{tx('lecture seule')}</span></h3>
        <div className="ac-note ac-srcnote">
          ✓ {tx('Site officiel (FR + EN seul)')}<br />
          ✓ Riftbound France<br />
          ✓ riftbound.org — {tx('sorties & rumeurs')}<br />
          ✓ OpenRift — {tx('calendrier')}<br />
          ✓ {tx('Mon app (banlist, catalogue, Cercle)')}
        </div>
      </div>
    </div>
  );
}

/** Bandeau calendrier défilant du téléphone (maquette .ph-cal). */
export function CalBand({ rows }) {
  return (
    <div className="ac-calband">
      {upcomingRows(rows).slice(0, 5).map((c, i) => {
        const d = /^\d{4}-\d{2}-\d{2}$/.test(c.date || '') ? new Date(`${c.date}T12:00:00`) : new Date(c.dateIso || Date.now());
        return (
          <div className="ac-c" key={i} style={{ '--c': CAL_COLOR[c.kind] || '#16e0ff' }}>
            <b>{String(d.getDate()).padStart(2, '0')}<small>{d.toLocaleDateString(locale(), { month: 'short' }).toUpperCase()}</small></b>
            <span>{c.title}</span>
          </div>
        );
      })}
    </div>
  );
}
