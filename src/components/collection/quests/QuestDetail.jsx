import React, { useState } from 'react';
import { ExternalLink, Heart, Package } from 'lucide-react';
import CardTile from '../../cards/CardTile.jsx';
import CardTileMobile from '../../cards/CardTileMobile.jsx';
import { costText, QuestArt, QuestBar, totalText } from './QuestParts.jsx';
import { purchasePlan } from '../../../lib/quests.js';
import { displayName } from '../../../lib/cardLocale.js';
import { euro, pct as signedPct, unitPrice } from '../../../lib/prices.js';
import { sendToCardmarketWants } from '../../../lib/cardmarket.js';
import { offerUndo } from '../../../lib/undo.js';
import { t } from '../../../lib/i18n.js';

/** Price alert of the trophy, kept on its wish (synchronised, with its notification). */
function TrophyAlert({ card, wishlist, price }) {
  const wish = wishlist.byCard.get(card.id);
  const [v, setV] = useState(() => (wish?.maxPrice ? String(wish.maxPrice) : price ? String(Math.floor(price * 0.9 * 100) / 100) : ''));
  const n = parseFloat(String(v).replace(',', '.'));
  const save = () => { if (!wish) wishlist.setWanted(card.id, 1); wishlist.setMaxPrice(card.id, n); };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-[14px] text-rift-300">{t('collection.q_me_prevenir_sous')}
        <input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} className="h-11 w-24 px-3 bg-rift-800 border border-rift-600 text-rift-100" /> €
      </label>
      <button type="button" className="btn-primary" disabled={!(n > 0) || wish?.maxPrice === Math.round(n * 100) / 100} onClick={save}>{t('collection.q_activer_alerte')}</button>
      {wish?.maxPrice > 0 && <span className="text-[13px] text-state-ok" role="status">{t('collection.q_alerte_active', { prix: euro(wish.maxPrice) })}</span>}
    </div>
  );
}

// Up to this many cards, a quest shows one slot per card
const SLOTS_MAX = 40;

/**
 * One quest opened: progress, what the budget buys now (to the wish list or Cardmarket), what comes later and what is owned.
 * `falls` (instead of `quest`): the « bonnes affaires », cards whose price fell.
 */
export default function QuestDetail({ mobile, cover, quest, total = null, falls = null, state, budget, max = null, floor = 0, onOrder, wishlist, prices, ownedByCard, subtitle, monthly = null, budgetBar, actions, onOpen, onBack }) {
  const slots = !!quest && quest.id !== 'trophy' && quest.items.length <= SLOTS_MAX;
  const [sent, setSent] = useState(null);
  const plan = quest ? purchasePlan(state, quest.id === 'trophy' ? null : budget, max) : null;
  const buy = falls || plan.buy;
  const later = quest ? state.missing.filter(m => !plan.buy.includes(m)) : [];
  const foil = !!quest?.foil;
  const toWish = foil ? [] : buy.filter(m => !wishlist.byCard.has(m.card.id));
  const trophy = quest?.id === 'trophy' && !state.done ? state.missing[0] : null;

  const wish = () => {
    toWish.forEach(m => wishlist.setWanted(m.card.id, 1));
    offerUndo({ message: t('cartes.carte_ajoutee_aux_souhaits', { n: toWish.length }), run: () => toWish.forEach(m => wishlist.setWanted(m.card.id, 0)) });
  };
  const send = async () => setSent(await sendToCardmarketWants(buy.map(m => ({ cardData: m.card, quantity: 1 }))));

  const tile = (c, { price = null, change = null, missing = false, list }) => {
    const owned = ownedByCard.get(c.id) || 0;
    const line = <span className="block text-[12px]">{price != null && <span className="text-state-ok">{euro(price)}</span>}{change != null && <span className="text-gold-400"> {signedPct(change)}</span>}</span>;
    const common = { card: c, name: displayName(c), owned, missing, wished: wishlist.byCard.has(c.id), onOpen: (id) => onOpen(id, { list }), onAdd: (id) => onOpen(id, { list, forge: true }) };
    return mobile
      ? <div key={c.id} className="min-w-0"><CardTileMobile {...common} />{line}</div>
      : <div key={c.id}><CardTile {...common} width={124} onWish={(id) => wishlist.setWanted(id, wishlist.byCard.has(id) ? 0 : 1)} />{line}</div>;
  };
  const grid = (items, opts = {}) => {
    const list = items.map(m => m.card.id);
    return (
      <div className={mobile ? 'grid grid-cols-3 gap-x-2.5 gap-y-4 mt-3' : 'grid gap-x-4 gap-y-5 mt-3 justify-start'}
        style={mobile ? undefined : { gridTemplateColumns: 'repeat(auto-fill, 124px)' }}>
        {items.map(m => tile(m.card, { price: m.price, change: m.change, list, missing: opts.missing || m.missing }))}
      </div>
    );
  };
  const h2 = 'mt-7 font-display text-[18px] font-bold text-rift-100';
  const have = quest ? state.have.map(card => ({ card, price: prices ? unitPrice(prices, card.id, foil) : null })) : [];

  return (
    <>
      <div className={`relative isolate ${mobile ? '-mx-[14px] px-[14px]' : '-mx-8 px-8'} -mt-4 pt-4 pb-4 overflow-hidden`}>
      {cover && <div className="qz-sky" aria-hidden="true"><QuestArt card={cover} large /></div>}
      <button type="button" className="btn-secondary" onClick={onBack}>‹ {t('collection.q_quetes')}</button>
      <div className="mt-4 max-w-[820px]">
        {subtitle && <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-gold-500">{subtitle}</p>}
        <h1 className={`font-display font-bold text-rift-100 leading-tight ${mobile ? 'text-[24px]' : 'text-[34px]'}`}>{quest ? quest.title : t('collection.q_bonnes_affaires')}</h1>
        {quest && (
          <>
            <p className="mt-1 mb-2 text-[14px] text-rift-300">{state.owned}/{state.target} · {costText(state)}</p>
            {total && <p className="mb-2 text-[15px] font-bold text-gold-300">{totalText(total, true)}</p>}
            {monthly > 0 && !state.done && state.cost > 0 && <p className="mb-2 text-[13px] text-gold-400">{t('collection.q_fini_en_mois', { n: Math.ceil(state.cost / monthly) })}</p>}
            <QuestBar pct={state.pct} gain={plan.pct} done={state.done} />
          </>
        )}
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        {quest && !state.done && !trophy && <div className="mt-4">{budgetBar}</div>}
      </div>
      </div>
      {slots && (
        <div className="qz-slots" role="group" aria-label={quest.title}>
          {quest.items.map(({ card }) => {
            const m = state.missing.find(x => x.card === card);
            const way = state.coming.includes(card);
            const label = way ? `${displayName(card)} · ${t('collection.q_commandee')}` : m ? `${displayName(card)} · ${m.price != null ? euro(m.price) : t('collection.manquante')}` : `${displayName(card)} · ${t('collection.possedee')}`;
            return (
              <button key={card.id} type="button" className={`qz-slot qz-hex ${m || way ? '' : 'on'}`} aria-label={label} title={label} onClick={() => onOpen(card.id, { list: quest.items.map(i => i.card.id) })}>
                <span className="qz-hex"><QuestArt card={card} /></span>
                {way && <em aria-hidden="true">📦</em>}
                {m && <em aria-hidden="true">{m.price != null ? euro(m.price) : '＋'}</em>}
              </button>
            );
          })}
        </div>
      )}
      {trophy && <TrophyAlert key={trophy.card.id} card={trophy.card} price={trophy.price} wishlist={wishlist} />}

      {quest && !state.done && state.need === 0 && <p className="mt-5 text-[14px] text-state-ok">{t('collection.q_tout_commande')}</p>}
      {quest && state.need > 0 && buy.length === 0 && (
        <p className="mt-5 text-[14px] text-rift-300">{state.missing[0]?.price == null ? t('collection.q_prix_absents') : t('collection.q_budget_trop_court', { prix: euro(state.missing[0].price) })}</p>
      )}
      {buy.length > 0 && (
        <section aria-label={t('collection.q_a_acheter')}>
          <h2 className={h2}>{t('collection.q_a_acheter')}</h2>
          <p className="text-[14px] text-rift-300">
            {falls ? t('collection.q_cartes_en_baisse', { n: falls.length }) : t('collection.q_achat_resume', { n: buy.length, prix: euro(plan.cost), p: Math.floor(plan.pct * 100 + 1e-9) })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!foil && <button type="button" className="btn-primary" disabled={!toWish.length} onClick={wish}><Heart className="w-4 h-4" aria-hidden="true" /> {toWish.length ? t('collection.q_aux_souhaits', { n: toWish.length }) : t('collection.q_deja_aux_souhaits')}</button>}
            <button type="button" className="btn-secondary" onClick={send}><ExternalLink className="w-4 h-4" aria-hidden="true" /> {t('collection.q_copier_cardmarket')}</button>
            <button type="button" className="btn-secondary" onClick={() => onOrder(buy, foil)}><Package className="w-4 h-4" aria-hidden="true" /> {t('collection.q_marquer_commandees', { n: buy.length })}</button>
          </div>
          {sent && <p className="mt-2 text-[13px] text-state-ok" role="status">{sent.copied ? t('collection.q_liste_copiee', { n: sent.lines }) : t('collection.q_copie_impossible')}</p>}
          <p className="mt-2 text-[12px] text-rift-400 max-w-[720px]">
            {t('collection.q_frais_de_port')}{' '}
            {!falls && floor > 0 && <>{t('collection.q_plancher_note', { prix: euro(floor) })}{' '}</>}
            {foil ? t('collection.q_foil_a_choisir') : t('collection.q_version_a_choisir')}
          </p>
          {grid(buy)}
        </section>
      )}
      {!slots && later.length > 0 && <section aria-label={t('collection.q_plus_tard')}><h2 className={h2}>{t('collection.q_plus_tard')} <small className="text-rift-400 text-[13px]">{later.length}</small></h2>{grid(later, { missing: true })}</section>}
      {!slots && have.length > 0 && <section aria-label={t('cartes.possedees')}><h2 className={h2}>{t('cartes.possedees')} <small className="text-rift-400 text-[13px]">{have.length}</small></h2>{grid(have)}</section>}
    </>
  );
}
