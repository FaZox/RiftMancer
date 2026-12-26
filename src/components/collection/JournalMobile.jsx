import React, { useMemo, useRef, useState } from 'react';

import CardTileMobile from '../cards/CardTileMobile.jsx';

import { allCards } from '../../lib/catalog.js';

import { recentAdds, activity, localDay } from '../../lib/collectionStats.js';

import { unitPrice, priceRef } from '../../lib/prices.js';

import { displayName } from '../../lib/cardLocale.js';

import { motionOk } from '../../lib/motion.js';

import { CalendarDays } from 'lucide-react';
import EmptyState from '../common/EmptyState.jsx';
import { t, locale } from '../../lib/i18n.js';

const PERIODS = [[7, t('collection.7_jours')], [30, t('collection.30_jours')], [90, t('collection.3_mois')], [null, t('meta.tout')]];

const PAGE_DAYS = 30;

const SOURCE = { scan: `⌖ ${t('nav.scanner')}`, manual: `＋ ${t('collection.ajout_manuel')}`, import: `⇪ ${t('collection.import')}`, trade: `⇄ ${t('collection.echange')}` };

function dayTitle(day, now = Date.now()) {
  if (day === localDay(now)) return [t('collection.aujourd_hui'), new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })];
  if (day === localDay(now - 86400000)) return [t('collection.hier'), new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })];
  return [new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase()), ''];
}

/**
 * Chronique « Derniers ajouts » téléphone (maquette écran 3) : périodes, 4 compteurs
 * qui défilent au doigt, histogramme d'activité 14 j (toucher une barre = aller au
 * jour), frise verticale avec un hexagone par jour et 4 cartes par ligne (la plus
 * chère du jour a un contour or, sans texte). 30 jours puis « Afficher plus ».
 */
export default function JournalMobile({ copies, prices, onOpen, onBack }) {
  const [period, setPeriod] = useState(7);
  const [shownDays, setShownDays] = useState(PAGE_DAYS);
  const rootRef = useRef(null);

  const catalogById = useMemo(() => new Map(allCards().map(c => [c.id, c])), []);
  const priceOf = (c) => (prices && catalogById.get(c.cardId) ? unitPrice(prices, c.cardId, !!c.foil, priceRef(), !!c.promo) || 0 : 0);
  const days = useMemo(() => recentAdds(copies, { days: period, priceOf }), [copies, period, prices]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = useMemo(() => activity(copies, { days: 14 }), [copies]);
  const maxAct = Math.max(1, ...act.map(a => a.n));
  const totals = useMemo(() => ({
    cards: days.reduce((n, d) => n + d.count, 0),
    fresh: days.reduce((n, d) => n + d.cards.filter(c => c.first).length, 0),
    value: days.reduce((v, d) => v + d.value, 0),
    active: days.length,
  }), [days]);

  const scrollToDay = (day) => {
    if (!rootRef.current?.querySelector(`[data-day="${day}"]`)) setPeriod((p) => (p && p < 30 ? 30 : p));
    setTimeout(() => rootRef.current?.querySelector(`[data-day="${day}"]`)?.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'start' }), 30);
  };

  const shown = days.slice(0, shownDays);
  const nf = (v) => v.toFixed(2).replace('.', ',');
  const todayKey = localDay(Date.now());

  return (
    <div ref={rootRef} className="flex-1 min-h-0 overflow-y-auto pb-4">
      <div className="mh" style={{ paddingTop: 8 }}>
        <button type="button" className="back" onClick={onBack}>‹ {t('nav.ma_collection')}</button>
      </div>
      <div className="px-[18px] pb-2.5">
        <div className="m-eb ok">✦ {t('collection.chronique_de_la_collection')}</div>
        <h2 className="font-display text-[28px] font-bold text-rift-100 leading-tight">{t('collection.derniers_ajouts')}</h2>
      </div>

      <div className="perm" role="tablist" aria-label={t('collection.periode')}>
        {PERIODS.map(([d, l]) => (
          <button key={l} type="button" role="tab" aria-selected={period === d} className={period === d ? 'on' : ''}
            onClick={() => { setPeriod(d); setShownDays(PAGE_DAYS); }}>{l}</button>
        ))}
      </div>

      <div className="jstm">
        <div><b>+{totals.cards}</b><small>{t('collection.cartes')}</small></div>
        <div><b>{totals.fresh}</b><small>{t('collection.nouvelles')}</small></div>
        <div><b className="ok">{prices ? `+${nf(totals.value)} €` : '—'}</b><small>{t('collection.de_valeur')}</small></div>
        <div><b>{totals.active}</b><small>{t('collection.jours_actifs')}</small></div>
      </div>

      <div className="actm">
        <div className="m-cap mb-1.5">{t('collection.activite')} · {t('collection.14_jours')}</div>
        <div className="bars">
          {act.map(a => (
            <i key={a.day} role="button" tabIndex={-1} aria-label={`${a.day} : ${a.n}`} className={!a.n ? 'z' : ''}
              style={{ height: a.n ? `${Math.max((a.n / maxAct) * 100, 8)}%` : '3%' }}
              onClick={() => a.n && scrollToDay(a.day)} />
          ))}
        </div>
      </div>

      <div className="tlm">
        {shown.length === 0 && <EmptyState icon={CalendarDays} title={t('collection.aucun_ajout_sur_cette_periode')} />}
        {shown.map(d => {
          const ids = d.cards.map(c => c.cardId);
          const best = prices ? d.cards.reduce((b, c) => { const p = unitPrice(prices, c.cardId, false) || 0; return p > (b?.p || 0) ? { id: c.cardId, p } : b; }, null) : null;
          const sources = [...new Set(d.cards.map(c => c.source).filter(Boolean))];
          const [t1, t2] = dayTitle(d.day);
          return (
            <section key={d.day} data-day={d.day} className="daym scroll-mt-4">
              <div className={`node ${d.day === todayKey ? 'rf-glow' : ''}`} aria-hidden="true">{d.count}</div>
              <h4>{t1}{t2 && <small>{t2}</small>}</h4>
              <div className="ch">
                <span>+{d.count} {d.count > 1 ? t('collection.cartes') : t('collection.carte')}</span>
                {prices && <span className="ok">+{nf(d.value)} €</span>}
                {sources.map(s => <span key={s} className="src">{SOURCE[s] || s}</span>)}
              </div>
              <div className="cards">
                {d.cards.map(c => {
                  const card = catalogById.get(c.cardId);
                  if (!card) return null;
                  const pep = best && best.id === c.cardId && best.p > 3;
                  return (
                    <div key={c.cardId} className={pep ? 'pep' : ''}>
                      <CardTileMobile card={card} name={displayName(card)} label={false} onOpen={(id) => onOpen(id, { list: ids })} />
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {days.length > shownDays && (
          <button type="button" className="vtall !margin-0 mb-5" onClick={() => setShownDays(n => n + PAGE_DAYS)}>{t('collection.afficher_plus')}</button>
        )}
      </div>
    </div>
  );
}
