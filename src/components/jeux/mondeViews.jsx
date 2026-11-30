import React, { useMemo, useState } from 'react';

import { tx, locale } from '../../lib/i18n.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { useMonde, refreshWorld, refreshWorldEvent, atlasEventUrl } from '../../lib/worldSources.js';
import { Pp } from './bits.jsx';

/**
 * Volets « Monde » des pages Jeux (étude §2 du PLAN-jeux-pages.md, sources
 * retenues dans archive/maquettes/ETUDE-sources-jeux.md) : données lues en
 * lecture seule sur les pages publiques whitelistées, mises en cache dans la
 * couche « monde » du catalogue (donc partagées au téléphone à la synchro).
 *
 *   - MondeRefresh : date de la dernière lecture + bouton « Actualiser » (PC
 *     uniquement : c'est le processus principal qui lit les pages) ;
 *   - MondeMeta : onglet « Monde » de la Méta — derniers tournois publics
 *     (riftatlas) avec métagame par Légende et top 8.
 */

const canRefresh = () => !!(typeof window !== 'undefined' && window.riftboundDesktop?.content?.fetch && window.riftboundDesktop?.content?.install);

const dateFr = (iso) => {
  if (!iso) return '—';
  const d = new Date(`${iso}T12:00:00`);
  return Number.isFinite(d) ? d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : iso;
};

/** Date de la dernière lecture + « Actualiser » (PC only, main process reads the pages). */
export function MondeRefresh({ onDone, onError }) {
  const monde = useMonde();
  const [busy, setBusy] = useState(false);
  const at = monde?.fetchedAt ? Date.parse(monde.fetchedAt) : 0;
  const doRefresh = async () => {
    setBusy(true);
    const r = await refreshWorld(undefined, { force: true });
    setBusy(false);
    if (r.ok) onDone?.(r); else onError?.(r);
  };
  return (
    <>
      {at > 0 && (
        <span className="jp-src" data-help="jeux.monde.lu">
          {tx('Lu le {date}', { date: new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
        </span>
      )}
      {canRefresh() && (
        <button type="button" className="a-btn" disabled={busy} onClick={doRefresh} data-help="jeux.monde.refresh">
          <span className="a-unskew">{busy ? tx('Lecture…') : tx('Actualiser')}</span>
        </button>
      )}
    </>
  );
}

const normLg = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
/** The catalog's legend card whose English name matches (for the portrait), or null. */
function legendIdByName(name) {
  const want = normLg(name);
  if (!want) return null;
  const c = (getMatcher().cards || []).find(c => /legend/i.test(c.type || '') && normLg(c.nameEn || c.name) === want);
  return c?.id || null;
}

/**
 * Onglet « Monde » de la Méta : liste des derniers tournois publics (riftatlas.com)
 * et, pour celui sélectionné, métagame par Légende (présence, top 8, win rate)
 * et top 8. Le détail d'un tournoi est lu à la demande (PC).
 */
export function MondeMeta() {
  const monde = useMonde();
  const events = useMemo(() => monde?.meta?.events || [], [monde]);
  const details = useMemo(() => monde?.meta?.details || {}, [monde]);
  const [selSlug, setSelSlug] = useState(null);
  const [busySlug, setBusySlug] = useState(null);
  const [err, setErr] = useState(null);

  const sel = selSlug && events.some(e => e.slug === selSlug) ? selSlug : (events[0]?.slug || null);
  const detail = sel ? details[sel] : null;

  const openEvent = async (slug) => {
    setSelSlug(slug);
    setErr(null);
    if (!details[slug] && canRefresh()) {
      setBusySlug(slug);
      const r = await refreshWorldEvent(slug);
      setBusySlug(null);
      if (!r.ok) setErr(r.message || r.reason);
    }
  };

  if (!events.length) {
    return (
      <div className="a-empty" style={{ gridColumn: '1 / -1' }}>
        <span className="a-tag"><span className="a-unskew">{tx('MONDE')}</span></span>
        <h2>{tx('Tournois publics')}</h2>
        <p>{tx('Les résultats des tournois publics (RiftAtlas) apparaîtront ici après une première lecture, depuis l’app PC.')}</p>
        <p><MondeRefresh /></p>
      </div>
    );
  }

  return (
    <>
      <div className="wm-list">
        <div className="jp-h" style={{ marginBottom: 8 }}>{tx('DERNIERS TOURNOIS')} <span>riftatlas.com</span></div>
        {events.slice(0, 25).map(e => (
          <button type="button" key={e.slug} className={`wmev${sel === e.slug ? ' on' : ''}`} onClick={() => openEvent(e.slug)}>
            <b>{e.name}</b>
            <span className="jp-src">
              {dateFr(e.date)}
              {e.players ? ` · ${e.players} ${tx('joueurs')}` : ''}
              {e.winner ? ` · ${tx('Vainqueur : {w}', { w: e.winner })}` : ''}
              {busySlug === e.slug ? ` · ${tx('lecture…')}` : ''}
            </span>
          </button>
        ))}
      </div>
      <div className="wm-detail">
        {err && <p className="a-where">{tx('Lecture refusée : {m}', { m: err })}</p>}
        {!detail && !err && <p className="a-where">{busySlug === sel ? tx('Lecture du tournoi…') : tx('Sélectionne un tournoi pour lire son métagame.')}</p>}
        {detail && (
          <>
            <div className="jp-h" style={{ marginBottom: 2 }}>{detail.name}</div>
            <p className="jp-src" style={{ margin: '0 0 10px' }}>
              {dateFr(detail.date)}
              {detail.players ? ` · ${detail.players} ${tx('joueurs')}` : ''}
              {' · '}<a href={atlasEventUrl(sel)} target="_blank" rel="noreferrer" style={{ color: '#16e0ff' }}>riftatlas.com ↗</a>
            </p>
            {detail.metagame.length > 0 && (
              <>
                <div className="jp-h" style={{ margin: '10px 0 6px' }}>{tx('MÉTAGAME')} <span>{tx('présence / win rate')}</span></div>
                <div className="wm-metagame">
                  {detail.metagame.slice(0, 16).map(m => {
                    const lid = legendIdByName(m.legend);
                    return (
                      <div className="wmrow" key={m.legend}>
                        {lid ? <Pp id={lid} cls="sm" /> : <span className="wm-nopic" />}
                        <b className="wm-nm">{m.legend}</b>
                        <span className="wmbar"><i style={{ width: `${Math.min(100, m.share || 0)}%` }} /></span>
                        <span className="jp-mono cy">{m.share != null ? `${m.share}%` : '—'}</span>
                        <span className="jp-mono pk">{m.winrate != null ? `${m.winrate}%` : '—'}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {detail.top8.length > 0 && (
              <>
                <div className="jp-h" style={{ margin: '12px 0 6px' }}>{tx('TOP 8')}</div>
                <div className="wm-top8">
                  {detail.top8.map((t, i) => (
                    <div className="wmrow" key={i}>
                      <span className="jp-mono">#{i + 1}</span>
                      <b className="wm-nm">{t.player}</b>
                      <span className="jp-src">{t.legend || ''}</span>
                      <span className="jp-mono cy">{t.record}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
