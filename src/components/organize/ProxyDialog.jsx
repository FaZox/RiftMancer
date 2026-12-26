import React, { useMemo, useState } from 'react';
import { X, Printer, Minus, Plus, Scissors } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { cardKey } from '../../lib/deckRules.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { buildProxySheetHtml, printProxyHtml } from '../../lib/proxySheet.js';
import { useBackHandler } from '../../lib/backButton.js';
import { t } from '../../lib/i18n.js';
import ModalFrame from '../common/ModalFrame.jsx';

/**
 * Proxys : choisir les cartes à imprimer (par défaut celles qu'on n'a pas),
 * aperçu en direct des feuilles A4 (3 × 3 cartes au format réel), impression.
 */
const zones = () => [['legend', t('cartes.legende')], ['main', t('decks.deck_principal')], ['rune', t('decks.runes')], ['battlefield', t('decks.champs_de_bataille')], ['side', t('decks.reserve_2')]];
const PER_PAGE = 9;

function deckEntries(deck, own) {
  const m = getMatcher();
  const rows = [];
  if (deck.legendId) rows.push({ cardId: deck.legendId, zone: 'legend', need: 1 });
  for (const s of deck.cards || []) if (s.quantity > 0) rows.push({ cardId: s.cardId, zone: s.zone, need: s.quantity });
  // Manquantes réparties sur les impressions d'un même nom (hors réserve d'abord)
  const left = new Map();
  for (const r of rows) {
    r.card = m.getCardData(r.cardId);
    const k = r.card && cardKey(r.card);
    r.key = `${r.zone}:${r.cardId}`;
    if (k && !left.has(k)) left.set(k, own?.byName?.get(k)?.missing ?? r.need);
    r.missing = 0;
    if (k && r.zone !== 'side') { r.missing = Math.min(r.need, left.get(k)); left.set(k, left.get(k) - r.missing); }
  }
  return rows;
}

export default function ProxyDialog({ deck, own, onClose }) {
  useBackHandler(true, onClose);
  const rows = useMemo(() => deckEntries(deck, own), [deck, own]);
  const preset = (kind) => Object.fromEntries(rows.map(r => [r.key, kind === 'missing' ? r.missing : kind === 'all' ? (r.zone === 'side' ? 0 : r.need) : 0]));
  const [sel, setSel] = useState(() => preset('missing'));
  const [mode, setMode] = useState('missing');
  const apply = (kind) => { setSel(preset(kind)); setMode(kind); };
  const bump = (r, d) => { setSel(s => ({ ...s, [r.key]: Math.max(0, Math.min(r.need, (s[r.key] || 0) + d)) })); setMode(null); };

  const ids = useMemo(() => rows.flatMap(r => Array(sel[r.key] || 0).fill(r.cardId)), [rows, sel]);
  const pages = useMemo(() => { const p = []; for (let i = 0; i < ids.length; i += PER_PAGE) p.push(ids.slice(i, i + PER_PAGE)); return p; }, [ids]);
  const totalMissing = rows.reduce((n, r) => n + r.missing, 0);
  const print = () => printProxyHtml(buildProxySheetHtml(deck, { ids }));

  const chip = (kind, label) => (
    <button type="button" onClick={() => apply(kind)}
      className={`px-3 h-8 rounded-full text-xs font-semibold border transition ${mode === kind ? 'bg-gold-500 text-black border-gold-500' : 'border-rift-600/50 text-rift-200 hover:border-gold-500/60'}`}>{label}</button>
  );

  return (
    <ModalFrame onClose={onClose} label={t('decks.proxys')} className="z-50 flex items-center justify-center p-2 sm:p-6" backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="w-full max-w-6xl h-full max-h-[94vh] bg-rift-800 border border-rift-600/40 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <header className="flex items-center gap-3 px-4 py-3 border-b border-rift-600/40 bg-gradient-to-r from-rift-900 to-rift-800">
          <Scissors className="w-5 h-5 text-gold-400" />
          <div className="mr-auto min-w-0">
            <h2 className="text-sm font-semibold text-rift-100 truncate">{t('decks.proxys')} · {deck.name}</h2>
            <p className="text-[12px] text-rift-400">{t('decks.format_reel_63_88_mm_9')}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-rift-400 hover:bg-rift-700" aria-label={t('collection.fermer')}><X className="w-5 h-5" /></button>
        </header>

        <div className="flex-1 min-h-0 grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Sélection */}
          <section className="min-h-0 overflow-y-auto p-4 space-y-4 border-b md:border-b-0 md:border-r border-rift-600/40">
            <div className="flex flex-wrap gap-2">
              {chip('missing', t('decks.manquantes', { n: totalMissing }))}
              {chip('all', t('decks.tout_le_deck'))}
              {chip('none', t('collection.aucune'))}
            </div>
            {zones().map(([z, label]) => {
              const list = rows.filter(r => r.zone === z);
              if (!list.length) return null;
              return (
                <div key={z}>
                  <h3 className="text-[12px] uppercase tracking-widest text-rift-400 mb-2">{label}</h3>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {list.map(r => {
                      const n = sel[r.key] || 0;
                      return (
                        <div key={r.key} className={`relative rounded-lg overflow-hidden border transition ${n ? 'border-gold-500/80 shadow-[0_0_0_1px_rgba(232,201,115,.4)]' : 'border-rift-600/30 opacity-45 grayscale hover:opacity-80'}`}>
                          <button type="button" className="block w-full" onClick={() => bump(r, n ? -n : (r.missing || r.need))} title={r.card?.name}>
                            <img src={thumbSrc(r.cardId)} onError={e => handleImageError(e, r.cardId)} alt={r.card?.name || r.cardId} className="w-full aspect-[63/88] object-cover" loading="lazy" />
                          </button>
                          {r.missing > 0 && <span className="absolute top-1 left-1 text-[12px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#ff2e63] text-white">{t('decks.manque', { n: r.missing })}</span>}
                          <div className="absolute bottom-0 inset-x-0 flex items-center justify-between bg-black/75 px-1 py-0.5">
                            <button type="button" onClick={() => bump(r, -1)} disabled={!n} className="p-0.5 text-rift-200 disabled:opacity-30" aria-label={t('decks.moins')}><Minus className="w-3.5 h-3.5" /></button>
                            <span className="text-[12px] font-semibold text-rift-100">{n}<span className="text-rift-400">/{r.need}</span></span>
                            <button type="button" onClick={() => bump(r, 1)} disabled={n >= r.need} className="p-0.5 text-rift-200 disabled:opacity-30" aria-label={t('commun.plus')}><Plus className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Aperçu des feuilles */}
          <section className="min-h-0 overflow-y-auto p-4 bg-[radial-gradient(circle_at_top,#2a2f3a,#12141a)]">
            {!pages.length && <p className="text-sm text-rift-400 text-center mt-16">{t('decks.aucune_carte_selectionnee')}</p>}
            <div className="space-y-5">
              {pages.map((p, i) => (
                <figure key={i} className="mx-auto max-w-[420px]">
                  <div className="relative w-full aspect-[210/297] bg-white rounded-sm shadow-[0_10px_30px_rgba(0,0,0,.6)]">
                    <div className="absolute grid grid-cols-3" style={{ left: '5%', top: '5.556%', width: '90%', height: '88.89%', gridTemplateRows: 'repeat(3, 1fr)' }}>
                      {p.map((id, j) => (
                        <div key={j} className="relative overflow-hidden outline outline-1 outline-dashed outline-gray-400">
                          <img src={thumbSrc(id)} onError={e => handleImageError(e, id)} alt="" className="w-full h-full object-cover"
                            onLoad={e => { const im = e.currentTarget; if (im.naturalWidth > im.naturalHeight) Object.assign(im.style, { position: 'absolute', top: '50%', left: '50%', maxWidth: 'none', width: '139.7%', height: '71.6%', transform: 'translate(-50%,-50%) rotate(90deg)' }); }} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <figcaption className="text-center text-[12px] text-rift-400 mt-1.5">{t('decks.feuille', { i: i + 1, n: pages.length })}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        </div>

        <footer className="flex flex-wrap items-center gap-3 px-4 py-3 border-t border-rift-600/40 bg-rift-900/60">
          <p className="text-xs text-rift-300 mr-auto">
            <b className="text-gold-400 text-base">{ids.length}</b> {t('collection.cartes')} · <b className="text-rift-100">{pages.length}</b> {t('decks.feuilles_a4')}
            <span className="block text-[12px] text-rift-400">{t('decks.dans_la_fenetre_d_impression_taille')}</span>
          </p>
          <button onClick={print} disabled={!ids.length} className="btn-primary h-10 px-5 text-sm"><Printer className="w-4 h-4" /> {t('decks.imprimer_les_proxys')}</button>
        </footer>
    </ModalFrame>
  );
}
