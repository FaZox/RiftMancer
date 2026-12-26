import React, { useMemo } from 'react';
import { MomentsButtons } from '../moments/MomentsEntry.jsx';

import { Heart } from 'lucide-react';

import HexPortal from '../common/HexPortal.jsx';


import CardTileMobile from '../cards/CardTileMobile.jsx';

import { useDialog } from '../common/Dialog.jsx';

import { ProgressRing, Sparkline } from './CollectionParts.jsx';

import { allCards, isBaseCard } from '../../lib/catalog.js';

import { compareCollector } from '../../lib/catalogOrder.js';

import { setProgress, masterpiece, collectionSummary, recentAdds, setArt, valueOnDay, lastDays, valueChange } from '../../lib/collectionStats.js';

import { estimateText, usePrices, valueHistory, unitPrice, priceRef, euro, stacksValue } from '../../lib/prices.js';

import { displayName } from '../../lib/cardLocale.js';

import { setImage } from '../../lib/setImages.js';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

import { t, locale } from '../../lib/i18n.js';
import { setColor } from '../../lib/setColors.js';

const nf = (n) => Math.round(n).toLocaleString(locale());

// Poussière dorée du héros (10 particules sur téléphone, 26 sur PC)
const DUST = Array.from({ length: 10 }, (_, i) => ({ left: 4 + ((i * 53) % 22), top: 55 + ((i * 37) % 45), dur: 4 + ((i * 29) % 50) / 10, delay: -((i * 31) % 80) / 10 }));

/**
 * « Salle du trésor » téléphone (maquette mobile-reference.html écran 1) : en-tête
 * Collection + ♥ souhaits + recherche, héros (pièce maîtresse 128 px + total),
 * 4 médaillons hexagonaux, les portails des extensions en défilement horizontal,
 * la courbe de valeur 30 j, puis les étagères (derniers ajouts sans badge, une
 * étagère par extension avec « Voir tout »).
 */
export default function TreasureMobile({ scannedCards, ownedByCard, copies, wishlist, onOpen, onOpenSet, onOpenJournal, onOpenStats, onOpenSealed, onOpenQuests }) {
  const { ask } = useDialog();
  const { prices, history } = usePrices();
  const catalog = useMemo(() => allCards(), []);
  const progress = useMemo(() => setProgress(ownedByCard, catalog), [ownedByCard, catalog]);
  const priceFor = (cd, s) => (prices ? unitPrice(prices, cd.id, !!s?.foil, priceRef(), !!s?.promo) : null);
  const master = useMemo(() => masterpiece(scannedCards, priceFor), [scannedCards, prices]); // eslint-disable-line react-hooks/exhaustive-deps
  const masterPrice = master && prices ? unitPrice(prices, master.id, false) ?? unitPrice(prices, master.id, true) : null;
  const pts = useMemo(() => lastDays(valueHistory(history), 30), [history]);
  const coverage = useMemo(() => (prices ? stacksValue(prices, scannedCards) : null), [prices, scannedCards]);
  const value = coverage?.priced ? coverage.value : null;
  const summary = useMemo(() => collectionSummary(scannedCards, {
    catalogSize: catalog.length, value, copies,
    valueAt: pts.length ? (t) => valueOnDay(pts, t) : null,
  }), [scannedCards, catalog, value, copies, pts]);
  const nSets = progress.filter(s => s.owned > 0).length;
  const byId = useMemo(() => new Map(catalog.map(c => [c.id, c])), [catalog]);

  const recentIds = useMemo(() => {
    const seen = new Set(); const out = [];
    for (const d of recentAdds(copies, { days: 30 })) for (const c of d.cards) if (!seen.has(c.cardId) && byId.has(c.cardId)) { seen.add(c.cardId); out.push(c.cardId); }
    return out.slice(0, 40);
  }, [copies, byId]);

  const missingToWish = async () => {
    const toAdd = catalog.filter(c => isBaseCard(c) && !ownedByCard.has(c.id) && !wishlist.byCard.has(c.id));
    if (!toAdd.length) return;
    if (await ask({ title: t('collection.ajouter_aux_souhaits_2'), message: t('collection.carte_s_manquante_s_ajoutee_s', { n: toAdd.length }), confirmLabel: t('collection.ajouter') })) toAdd.forEach(c => wishlist.setWanted(c.id, 1));
  };

  const shelfOf = (code) => catalog.filter(c => c.set === code && ownedByCard.has(c.id)).sort(compareCollector);
  const delta = valueChange(valueHistory(history), 30);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pb-6">
      {/* La barre du haut (R doré, recherche, pilule JEUX) est l'UniverseTopBar d'App.jsx
          (PLAN-mobile-univers.md § 1) ; « Plus » et « Souhaits » sont dans la barre du bas. */}

      {/* Héros : pièce maîtresse + total */}
      <div className="mhero">
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          {DUST.map((d, i) => <i key={i} className="rf-dust absolute rounded-full bg-gold-400" style={{ left: `${d.left}%`, top: `${d.top}%`, width: 3, height: 3, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />)}
        </div>
        <div className="spot" data-cardid={master?.id}>
          {master && (
            <>
              <div className="rf-holo rf-holo-on">
                <button type="button" onClick={() => onOpen(master.id, { list: [master.id] })} aria-label={displayName(master)} className="block w-full">
                  <span className="mcard block w-full"><img key={master.id} src={thumbSrc(master.id)} alt="" draggable={false} onError={(e) => handleImageError(e, master.id)} /></span>
                </button>
              </div>
              <span className="rib">★ {t('collection.piece_maitresse')}{masterPrice != null ? ` · ${euro(masterPrice)}` : ''}</span>
            </>
          )}
        </div>
        <div className="min-w-0">
          <div className="eb">{t('collection.ta_collection')}</div>
          <h3 className="rf-foil">{t('decks.carte', { count: summary.total, n: nf(summary.total) })}</h3>
          <p>
            {t('collection.extension_2', { n: nSets })} · +{summary.addedWeek} {t('collection.cette_semaine')}
            {!coverage?.unpriced && summary.valueSinceMonday != null && summary.valueSinceMonday !== 0 && (
              <> · {t('collection.valeur_2')} <b className={summary.valueSinceMonday > 0 ? '!text-[var(--ok)]' : '!text-state-bad'}>
                {summary.valueSinceMonday > 0 ? '+' : '−'}{euro(Math.abs(summary.valueSinceMonday))}
              </b></>
            )}
          </p>
        </div>
      </div>

      {/* 4 médaillons */}
      <div className="medals4">
        <div className="medal4"><div><b>{nf(summary.total)}</b><small>{t('nav.cartes')}</small></div></div>
        <div className="medal4"><div><b>{nf(summary.different)}</b><small>{t('collection.differentes')}</small></div></div>
        <div className="medal4 ok"><div><b>{estimateText(coverage)}</b><small>{t('nav.valeur')}</small></div></div>
        <div className="medal4"><div><b>{Math.round(summary.pct * 100)}%</b><small>{t('collection.complete_2')}</small></div></div>
      </div>

      <div className="px-[14px] pt-3">
        <button type="button" className="btn-primary w-full !min-h-[48px]" onClick={onOpenQuests}>⬢ {t('collection.q_quetes')} →</button>
        <MomentsButtons className="mt-3" buttonClassName="flex-[1_1_40%] !min-h-[48px]" />
      </div>

      {/* Portails des extensions */}
      <div className="sect links">
        <h4>{t('collection.extensions')}<small>{t('collection.touche_un_portail_pour_l_ouvrir')}</small></h4>
        <button type="button" className="link inline-flex items-center gap-1" onClick={missingToWish}>
          <Heart size={12} aria-hidden="true" /> {t('collection.manquantes_souhaits')}
        </button>
        {onOpenSealed && <button type="button" className="link inline-flex items-center gap-1" onClick={onOpenSealed}>{t('collection.scelles')}</button>}
        {onOpenStats && <button type="button" className="link inline-flex items-center gap-1" onClick={onOpenStats}>{t('nav.statistiques')}</button>}
      </div>
      <div className="hscroll">
        {progress.map(s => (
          <div key={s.code} className="mp">
            <div className="hx">
              <HexPortal pct={s.pct} art={setArt(s.code, catalog)?.id} size={66} complete={s.pct >= 1} onClick={() => onOpenSet(s.code)} color={setColor(s.code)}
                title={t('collection.texte_2', { name: s.name, owned: s.owned, total: s.total })}>
                <b className="pct text-rift-100">{Math.round(s.pct * 100)}%</b>
              </HexPortal>
            </div>
            <b className="rf-setname" style={{ '--sc': setColor(s.code) }}>{s.name}</b>
            <small>{s.owned}/{s.total}</small>
          </div>
        ))}
      </div>

      {/* Courbe de valeur 30 j */}
      {pts.length > 1 && (
        <div className="spark">
          <div>
            <small>{t('nav.valeur')} · 30 {t('collection.j')}</small>
            <b>{delta == null ? '—' : `${delta >= 0 ? '+' : '−'}${euro(Math.abs(delta))}`}</b>
          </div>
          <Sparkline points={pts} width={240} height={36} />
        </div>
      )}

      {/* Étagères */}
      {recentIds.length > 0 && (
        <section aria-label={t('collection.derniers_ajouts')}>
          <div className="sect">
            <h4>{t('collection.derniers_ajouts')}<small>{t('collection.cette_semaine_2', { n: summary.addedWeek })}</small></h4>
            <button type="button" className="vtall" onClick={onOpenJournal}>{t('collection.voir_tout')} →</button>
          </div>
          <div className="hscroll shelfrow rf-mvit">
            {recentIds.map(id => (
              <CardTileMobile key={id} card={byId.get(id)} name={displayName(byId.get(id))} width={96} label={false}
                onOpen={(cid) => onOpen(cid, { list: recentIds })} />
            ))}
          </div>
        </section>
      )}
      {progress.filter(s => s.owned > 0).map(s => {
        const list = shelfOf(s.code);
        const ids = list.map(c => c.id);
        const pack = setImage(s.code);
        return (
          <section key={s.code} aria-label={s.name}>
            <div className="sect">
              <ProgressRing pct={s.pct} size={44} />
              {pack && <img className="packm" src={pack} alt="" aria-hidden="true" />}
              <h4>{s.name}<small>{s.owned} / {s.total}</small></h4>
              <button type="button" className="vtall" onClick={() => onOpenSet(s.code)}>{t('collection.voir_tout')} →</button>
            </div>
            <div className="hscroll shelfrow">
              {list.slice(0, 40).map(c => (
                <CardTileMobile key={c.id} card={c} name={displayName(c)} width={96} owned={ownedByCard.get(c.id)} label={false}
                  onOpen={(cid) => onOpen(cid, { list: ids })} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
