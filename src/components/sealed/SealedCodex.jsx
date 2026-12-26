import React, { useMemo, useState } from 'react';
import { ArrowLeft, Heart } from 'lucide-react';
import PriceChart from '../common/PriceChart.jsx';
import { money, currencySymbol } from '../../lib/currency.js';
import { pct, unitPrice } from '../../lib/prices.js';
import { sealedPrice, sealedHistory, sealedSetColor } from '../../lib/sealedCatalog.js';
import { sealedUnitValue, deckOwnership, balance, moneyText, moneyValue } from '../../lib/sealed.js';
import { boxCode, outGroup, upcomingRelease } from '../../lib/sealedVault.js';
import { topCards } from '../../lib/sealedTopCards.js';
import { allCards } from '../../lib/catalog.js';
import { fullImageSrc, thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { t, locale } from '../../lib/i18n.js';
import SealedBox, { kindLabel } from './SealedBox.jsx';
import { setName as chapterName, familyName, longDate } from './sealedLabels.js';

const COND = () => ({ intact: t('collection.ch_etat_intact'), abime: t('collection.ch_etat_abime'), 'ouvert-garde': t('collection.ch_etat_ouvert_garde') });

function keyOf(cardId) {
  try { const cd = getMatcher().getCardData(cardId); return cd ? groupKey(cd) : cardId; } catch { return cardId; }
}
function cardName(cardId) {
  try { return getMatcher().getCardData(cardId)?.name || cardId; } catch { return cardId; }
}

/** Balance SVG : le plateau du moins cher descend. */
function Scales({ cheaper, left, right }) {
  const angle = cheaper === 'cards' ? -6 : cheaper === 'product' ? 6 : 0;
  return (
    <svg width="280" height="150" viewBox="0 0 280 150" role="img" aria-label={`${t('collection.cx_n_cartes_unite', { n: '' }).trim()} ${left} / ${t('collection.cx_produit_neuf')} ${right}`}>
      <g stroke="rgb(var(--p-gold-600))" strokeWidth="2" fill="none"><line x1="140" y1="20" x2="140" y2="138" /><line x1="100" y1="138" x2="180" y2="138" /></g>
      <g transform={`rotate(${angle} 140 40)`}>
        <g stroke="rgb(var(--p-gold-600))" strokeWidth="2" fill="none">
          <line x1="40" y1="40" x2="240" y2="40" />
          <line x1="40" y1="40" x2="20" y2="84" /><line x1="40" y1="40" x2="60" y2="84" />
          <line x1="240" y1="40" x2="220" y2="84" /><line x1="240" y1="40" x2="260" y2="84" />
        </g>
        <path d="M14 84 h52 a26 10 0 0 1 -52 0z" fill="rgb(var(--p-green-400))" />
        <path d="M214 84 h52 a26 10 0 0 1 -52 0z" fill="rgb(var(--p-slate-500))" />
      </g>
      <circle cx="140" cy="20" r="6" fill="rgb(var(--p-gold-400))" />
      <text x="40" y="128" textAnchor="middle" fill="rgb(var(--p-green-400))" fontFamily="JetBrains Mono" fontSize="13">{left}</text>
      <text x="240" y="128" textAnchor="middle" fill="rgb(var(--p-slate-400))" fontFamily="JetBrains Mono" fontSize="13">{right}</text>
    </svg>
  );
}

/**
 * Fiche d'un produit scellé (écran B). Socle + plaque de prix, courbe, exemplaires (cartes vitrées),
 * contenu (les cartes du deck avec leur quantité, manquantes grisées ; un clic ouvre la fiche carte via `onOpenCard`), balance cartes à l'unité / produit neuf, alerte de prix.
 */
export default function SealedCodex({ id, product, variants = [], lines, prices, ownedCounts, wishlist, onOpenCard, onWant, onPreorder, onBack, onAdd, onEdit, onBreak, onTarget }) {
  const sym = currencySymbol();
  const name = product.nameFr || product.name;
  const color = sealedSetColor(product.set);
  const [pid, setPid] = useState(() => { // version Cardmarket affichée : celle de l'exemplaire possédé, sinon EN
    const mine = [...lines].filter(l => l.qty > 0).sort((a, b) => b.qty - a.qty)[0];
    return variants.some(v => String(v.id) === String(mine?.cmProductId)) ? String(mine.cmProductId) : id;
  });
  const soon = !!upcomingRelease(outGroup(product));
  const wanted = lines.some(l => l.wanted);
  const trend = sealedPrice(prices, pid, 'trend');
  const low = sealedPrice(prices, pid, 'low');
  const msrp = product.msrp ?? null;
  const gap = msrp && trend != null ? ((trend - msrp) / msrp) * 100 : null;
  const owned = lines.filter(l => !l.wanted || (l.qty | 0) > 0);
  const qtyTotal = owned.reduce((n, l) => n + (l.qty | 0), 0);
  const targetLine = lines.find(l => l.targetPrice) || null;
  const [target, setTarget] = useState(() => moneyText(targetLine?.targetPrice));
  const hist = useMemo(() => sealedHistory(prices, pid), [prices, pid]);

  const own = useMemo(() => deckOwnership(product.contents?.decklist || [], ownedCounts, keyOf), [product, ownedCounts]);
  const priced = own.missing.map(m => ({ ...m, unit: unitPrice(prices, m.cardId) }));
  const missingCost = Math.round(priced.reduce((s, m) => s + (m.unit || 0) * m.n, 0) * 100) / 100;
  const missingN = own.missing.reduce((n, m) => n + m.n, 0);
  const bal = balance(missingCost, trend);
  const wish = () => { for (const m of own.cards) if (m.have < m.n) wishlist?.setWanted(m.cardId, Math.max(m.n, wishlist.byCard?.get(m.cardId)?.quantity || 0)); };
  const top = useMemo(() => topCards(product, allCards(), prices, 5), [product, prices]);
  const cm = `https://www.cardmarket.com/fr/Riftbound/Products/Search?searchString=${encodeURIComponent(product.name)}`;
  const dateFmt = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });

  const contentText = () => {
    const release = upcomingRelease(outGroup(product));
    if (release) return t('collection.cx_contenu_sortie', { date: longDate(release) });
    if (product.kind === 'deck' || product.kind === 'starter') return t('collection.cx_contenu_deck');
    if (product.contents?.boosters && product.contents.random?.set) return t('collection.cx_contenu_booster', { set: chapterName(product.contents.random.set) });
    if (product.contents?.boosters) return t('collection.cx_contenu_booster_seul');
    return t('collection.cx_contenu_inconnu');
  };

  return (
    <div className="codex">
      <section className="codex-hero">
        <div className="codex-stage">
          <button type="button" className="cap codex-back" onClick={onBack} aria-label={t('collection.cx_retour')}>
            <ArrowLeft size={18} aria-hidden="true" /> {t('collection.cx_fil').toUpperCase()} · {familyName(product).toUpperCase()} · {t('collection.cx_codex').toUpperCase()}
          </button>
          <SealedBox kind={product.kind} color={color} code={boxCode(product)} size="lg" idProduct={id} />
          <div className="codex-plinth" aria-hidden="true" />
        </div>
        <div className="codex-id">
          <div className="cap">{t('collection.cx_relique', { n: id })}</div>
          <h1>{name}</h1>
          <p className="ital">{kindLabel(product.kind)} · {familyName(product)} — {qtyTotal > 0 ? t('collection.cx_phrase_possede', { n: qtyTotal }) : t('collection.cx_phrase_aucun')}</p>
          {variants.length > 0 && (
            <div className="codex-langs" role="group" aria-label={t('collection.cx_prix_langue')}>
              {[{ id, label: 'EN' }, ...variants].map(v => <button key={v.id} type="button" aria-pressed={String(pid) === String(v.id)} onClick={() => setPid(v.id)}>{v.label}</button>)}
            </div>
          )}
          <div className="codex-plaque">
            <div><div className="cap">{t('collection.cx_cote').toUpperCase()}</div><div className="mono big">{trend != null ? money(trend, 2) : '—'}</div></div>
            {msrp != null && <div><div className="cap">{t('collection.cx_sortie').toUpperCase()}</div><div className="mono mid">{money(msrp, 2)}</div>
              {gap != null && <div className={`mono sm ${gap < 0 ? 'down' : 'up'}`}>{gap < 0 ? '▼' : '▲'} {pct(Math.abs(gap)).replace(/^[+−]/, '')}</div>}</div>}
            <div><div className="cap">{t('collection.cx_plus_bas').toUpperCase()}</div><div className="mono mid up">{low != null ? money(low, 2) : '—'}</div>
              <a className="sm" href={cm} target="_blank" rel="noreferrer">{t('collection.cx_sur_cardmarket')}</a></div>
          </div>
          <div className="codex-acts">
            {soon
              ? <button type="button" className="ok" onClick={onPreorder}>{t('collection.ch_precommander').toUpperCase()}</button>
              : <button type="button" className="ok" onClick={() => onAdd(pid)}>{t('collection.cx_ajouter_ex').toUpperCase()}</button>}
            {qtyTotal === 0 && (
              <button type="button" className="codex-wish" aria-pressed={wanted} aria-label={wanted ? t('collection.ch_ne_plus_souhaiter', { name }) : t('collection.ch_souhaiter', { name })} onClick={onWant}>
                <Heart size={16} aria-hidden="true" fill={wanted ? 'currentColor' : 'none'} /> {t('collection.cx_souhait')}
              </button>
            )}
            <form className="codex-alert" onSubmit={(e) => { e.preventDefault(); onTarget(moneyValue(target, targetLine?.targetPrice)); }}>
              <label>{t('collection.cx_alerte')} ({sym})<input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} /></label>
              <button type="submit">{t('collection.cx_alerte_enreg')}</button>
              {targetLine && <button type="button" onClick={() => { setTarget(''); onTarget(''); }}>{t('collection.cx_alerte_retirer')}</button>}
            </form>
          </div>
        </div>
      </section>

      <main className="codex-main">
        <section className="codex-row">
          <div className="grow3">
            <div className="cap">{t('collection.cx_courbe')}</div>
            <h2>{t('collection.cx_depuis_sortie')}</h2>
            {hist.length > 0 && <p className="ital">{t('collection.cx_releves_depuis', { date: longDate(hist[0].d) })}</p>}
            {hist.length >= 2
              ? <PriceChart points={hist} label={name} height="h-48" defaultRange="all" />
              : <p className="ital">{t('collection.cx_histo_construction')}</p>}
          </div>
          <div className="grow2">
            <div className="cap">{t('collection.cx_exemplaires')}</div>
            {!owned.length && <p className="ital">{t('collection.cx_aucun_exemplaire')}</p>}
            {owned.map((l, i) => {
              const unit = sealedUnitValue(l, prices);
              const gain = unit != null && l.paid != null ? Math.round((unit * l.qty - (l.paid * l.qty + (l.fees || 0))) * 100) / 100 : null;
              return (
                <article className="cert" key={l.id} style={{ '--pc': product.color || color }}>
                  <div className="cert-top">
                    <span className="cin">{t('collection.cx_exemplaire', { n: i + 1 })}{l.qty > 1 ? ` · ×${l.qty}` : ''}</span>
                    {gain != null && <span className={`mono ${gain < 0 ? 'down' : 'up'}`}>{gain > 0 ? '+' : ''}{money(gain, 2)}</span>}
                  </div>
                  <div className="ital">{[l.lang, COND()[l.condition], l.location, l.status === 'preorder' && t('collection.ch_precommande')].filter(Boolean).join(' · ')}</div>
                  {l.paid == null && l.qty > 0 && <button type="button" className="nopaid" onClick={() => onEdit(l, true)}>{t('collection.cx_paye_manquant')}</button>}
                  <div className="cert-bot">
                    <span>{[l.paidAt && t('collection.cx_acquis', { date: dateFmt(l.paidAt) }), l.paid != null && money(l.paid * (l.qty || 1) + (l.fees || 0), 2)].filter(Boolean).join(' · ')}</span>
                    <span>
                      <button type="button" className="lnk" onClick={() => onEdit(l)}>{t('collection.modifier')}</button>
                      {l.status !== 'preorder' && l.qty > 0 && <button type="button" className="lnk red" onClick={() => onBreak(l)}>{t('collection.ch_briser')}</button>}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="codex-row">
          <div className="grow3">
            <div className="cap">{t('collection.cx_contenu')}</div>
            {own.total > 0 ? (
              <>
                <h2>{t('collection.cx_titre_contenu', { n: own.owned, owned: own.owned, total: own.total })}</h2>
                <p className="ital">{t('collection.cx_contenu_legende')}</p>
                <div className="mosaic">
                  {own.cards.map(c => {
                    const label = `${cardName(c.cardId)} ×${c.n}`;
                    const full = c.have >= c.n;
                    return (
                      <button key={c.cardId} type="button" className={`cell${full ? ' on' : c.have ? ' part' : ''}`} title={label} disabled={!onOpenCard}
                        aria-label={`${label}, ${full ? t('collection.cx_carte_possedee') : c.have ? t('collection.cx_carte_partielle', { owned: c.have, total: c.n }) : t('collection.cx_carte_manquante')}`}
                        onClick={() => onOpenCard(c.cardId, own.cards.map(x => x.cardId))}>
                        <img src={thumbSrc(c.cardId)} alt="" loading="lazy" draggable={false} onError={(e) => handleImageError(e, c.cardId)} />
                        {c.n > 1 && <span className="mono" aria-hidden="true">{full || !c.have ? `×${c.n}` : `${c.have}/${c.n}`}</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : <p className="ital">{contentText()}</p>}
          </div>
          {own.total > 0 && (
            <div className="grow2 codex-bal">
              <div className="cap">{t('collection.cx_balance')}</div>
              <Scales cheaper={bal.cheaper} left={money(missingCost, 2)} right={trend != null ? money(trend, 2) : '—'} />
              <div className="bal-legend"><span>{t('collection.cx_n_cartes_unite', { n: missingN })}</span><span>{t('collection.cx_produit_neuf')}</span></div>
              <p className="ital">{bal.cheaper === 'cards' ? t('collection.cx_balance_cartes', { amount: money(bal.saving, 2) }) : bal.cheaper === 'product' ? t('collection.cx_balance_produit', { amount: money(bal.saving, 2) }) : t('collection.cx_balance_egal')}</p>
              {priced.some(m => m.unit == null) && <small>{t('collection.cx_sans_prix')}</small>}
              {missingN > 0 && <button type="button" className="ok" onClick={wish}>{t('collection.cx_wishlist_n', { n: missingN }).toUpperCase()}</button>}
            </div>
          )}
        </section>
      {top.cards.length > 0 && (
          <section className="codex-row">
            <div className="grow3 codex-top">
              <div className="cap">{t('collection.cx_top_cartes')}</div>
              <h2>{top.source === 'deck' ? t('collection.cx_top_titre') : t('collection.cx_top_titre_set')}</h2>
              <p className="ital">{top.source === 'deck' ? t('collection.cx_top_source_deck') : t('collection.cx_top_source_set', { set: chapterName(product.set) })}</p>
              <ol className="top-list">
                {top.cards.map((c, i) => {
                  const liked = (wishlist?.byCard?.get(c.id)?.quantity || 0) > 0;
                  return (
                    <li key={c.id} className="top-card">
                      <span className="rk mono">{i + 1}</span>
                      <button type="button" className="go" disabled={!onOpenCard} onClick={() => onOpenCard(c.id, top.cards.map(x => x.id))}>
                        <img src={fullImageSrc(c.id)} alt="" loading="lazy" draggable={false} />
                        <span className="nm">{c.name}<small>{c.code}{c.n > 1 ? ` · ×${c.n}` : ''}</small></span>
                      </button>
                      <span className="mono pr">{money(c.price, 2)}</span>
                      {wishlist && <button type="button" className="hrt" aria-pressed={liked} aria-label={liked ? t('collection.ch_ne_plus_souhaiter', { name: c.name }) : t('collection.ch_souhaiter', { name: c.name })} onClick={() => wishlist.setWanted(c.id, liked ? 0 : 1)}><Heart size={16} aria-hidden="true" fill={liked ? 'currentColor' : 'none'} /></button>}
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
