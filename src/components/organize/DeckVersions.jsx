import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, History, Pencil, Save, Trash2 } from 'lucide-react';
import { offerUndo } from '../../lib/undo.js';
import Sheet from '../common/Sheet.jsx';
import DiffList from '../common/DiffList.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { currentVersion, saveVersion, renameVersion, deleteVersion, changedSinceVersion, diffVersions, versionStats, versionSummary } from '../../lib/deckVersions.js';
import { t, locale } from '../../lib/i18n.js';

/**
 * « v3 ▾ » next to the deck's name (lot 7.3, B.6.3, pc-06): the versions (name,
 * date, win rate), « Enregistrer une version… » and « Comparer… » (DiffList).
 */
const day = (t) => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
const ZONE = { main: '', rune: 'rune', battlefield: 'champ de bataille', side: t('decks.reserve_3'), legend: t('cartes.legende'), champion: 'champion' };
const nameOf = (id) => { const c = getMatcher().getCardData(id); return c ? getLocalizedName(c, displayLanguage()) : id; };

export default function DeckVersions({ deck, matches, onSave }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [cmp, setCmp] = useState(null); // [a, b]: version numbers, 0 = the deck now
  const n = currentVersion(deck);
  const versions = deck.versions || [];
  const stats = useMemo(() => versionStats(matches, deck.id), [matches, deck.id]);
  const changed = changedSinceVersion(deck);
  const listOfN = (k) => (k === 0 ? deck : versions.find(v => v.n === k));

  const label = (k) => (k === 0 ? t('decks.maintenant') : `v${k}${versions.find(v => v.n === k)?.name ? ` · ${versions.find(v => v.n === k).name}` : ''}`);
  const picked = cmp ?? (versions.length > 1 ? versions.slice(-2).map(v => v.n) : null);
  const sides = picked ? picked.map(k => (k === 0 ? null : versionSummary(matches, deck.id, k))) : [];
  const diff = picked && listOfN(picked[0]) && listOfN(picked[1]) ? diffVersions(listOfN(picked[0]), listOfN(picked[1])) : null;
  const line = (s, op) => ({ op, label: `${s.quantity > 1 ? `${s.quantity} × ` : ''}${nameOf(s.cardId)}`, cardId: s.cardId, detail: ZONE[s.zone] || '' });

  const save = () => { onSave(saveVersion(deck, name)); setName(''); };
  const [renaming, setRenaming] = useState(null); // { n, name }
  const rename = (e) => { e.preventDefault(); onSave(renameVersion(deck, renaming.n, renaming.name)); setRenaming(null); };
  const remove = (v) => {
    setCmp(null); setRenaming(null);
    onSave(deleteVersion(deck, v.n));
    offerUndo({ message: t('decks.version_supprimee', { n: v.n }), run: () => onSave(deck) });
  };
  return (
    <>
      <button type="button" className="chip h-9 min-h-[36px]" onClick={() => setOpen(true)} aria-label={t('decks.versions_du_deck', { v0: n ? ` (version ${n})` : '' })}>
        {n ? `v${n}${changed ? '*' : ''}` : t('decks.versions')} <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => { setOpen(false); setCmp(null); }} title={t('decks.versions')}>
        <div className="play-tool versions-view space-y-4">
          {!versions.length && <p className="text-[14px] text-rift-400">{t('decks.aucune_version_pour_l_instant')}</p>}
          <ul className="divide-y divide-rift-700">
            {[...versions].reverse().map(v => {
              const st = stats.get(v.n);
              return (
                <li key={v.n} className="flex items-center gap-3 py-2">
                  <History size={16} className="text-gold-400 flex-shrink-0" aria-hidden="true" />
                  {renaming?.n === v.n ? (
                    <form onSubmit={rename} className="flex-1 min-w-0 flex gap-2">
                      <input autoFocus value={renaming.name} maxLength={60} aria-label={t('decks.nom_de_la_version', { n: v.n })}
                        onChange={e => setRenaming({ n: v.n, name: e.target.value })}
                        className="flex-1 min-w-0 h-11 bg-rift-800 border border-rift-600/40 text-[14px] text-rift-100 px-2" />
                      <button type="submit" className="btn-ghost min-h-[44px] min-w-[44px]" aria-label={t('collection.enregistrer')}><Check size={18} aria-hidden="true" /></button>
                    </form>
                  ) : (<>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] text-rift-100 truncate">v{v.n}{v.name ? ` · ${v.name}` : ''}{v.n === n ? ' · actuelle' : ''}</span>
                      <span className="block text-[12px] text-rift-400">{day(v.at)}{st ? ` · ${st.rate} % · ${st.games} partie${st.games > 1 ? 's' : ''}` : ''}</span>
                    </span>
                    <button onClick={() => setCmp([v.n, 0])} className="btn-ghost min-h-[44px] px-2 text-[13px]">{t('decks.comparer')}</button>
                    <button onClick={() => setRenaming({ n: v.n, name: v.name || '' })} className="btn-ghost min-h-[44px] min-w-[44px]" aria-label={t('decks.renommer_la_version', { n: v.n })}><Pencil size={16} aria-hidden="true" /></button>
                    <button onClick={() => remove(v)} className="btn-ghost min-h-[44px] min-w-[44px]" aria-label={t('decks.supprimer_la_version', { n: v.n })}><Trash2 size={16} aria-hidden="true" /></button>
                  </>)}
                </li>
              );
            })}
          </ul>
          <div className="space-y-2">
            <label className="block text-[13px] text-rift-300" htmlFor="version-name">{t('decks.enregistrer_la_liste_actuelle')}{changed ? '' : t('decks.identique_a_la_derniere_version')}</label>
            <div className="flex gap-2">
              <input id="version-name" value={name} onChange={e => setName(e.target.value)} placeholder={t('decks.nom_ex_apres_le_tournoi')} maxLength={60}
                className="flex-1 min-w-0 h-10 bg-rift-800 border border-rift-600/40 text-[14px] text-rift-100 px-2" />
              <button onClick={save} disabled={!changed} className="btn-primary min-h-[40px] px-3 text-[14px]"><Save className="w-4 h-4" /> {t('collection.enregistrer')}</button>
            </div>
          </div>
          {versions.length > 0 && (
            <div className="space-y-2 border-t border-rift-700 pt-3">
              <p className="text-[13px] text-rift-300">{t('decks.comparer')}</p>
              <div className="flex items-center gap-2 text-[14px]">
                {[0, 1].map(i => (
                  <select key={i} aria-label={i ? t('decks.vers') : t('decks.depuis')} value={picked?.[i] ?? (i ? 0 : n)} onChange={e => { const x = [...(picked || [n, 0])]; x[i] = Number(e.target.value); setCmp(x); }}
                    className="flex-1 min-w-0 h-10 bg-rift-800 border border-rift-600/40 text-rift-100 px-2">
                    {[...versions.map(v => v.n), 0].map(k => <option key={k} value={k}>{label(k)}</option>)}
                  </select>
                ))}
              </div>
              {!picked && <button onClick={() => setCmp([n, 0])} className="btn-ghost min-h-[36px] px-3 text-[13px]">{t('decks.comparer_v')}{n} {t('decks.et_maintenant')}</button>}
              {versions.length < 2 && <p className="text-[13px] text-rift-400">{t('decks.enregistre_une_deuxieme_version_apres')}</p>}
              {sides.map((st, i) => picked[i] !== 0 && <p key={i} className="text-[13px] text-rift-300">
                {`v${picked[i]} · `}{st ? t('meta.matchs_v_d_n', { n: st.games, win: st.win, loss: st.loss, draw: st.draw }) : t('matchs.aucun_match_enregistre_pour_l_instant')}
                {st && ` · ${st.rate} %`}{st && Number.isFinite(st.from) && ` · ${day(st.from)} – ${day(st.to)}`}
              </p>)}
              {sides[0] && sides[1] && <p className="text-[13px] text-rift-100">{t('decks.ecart_points', { points: `${sides[1].rate >= sides[0].rate ? '+' : ''}${sides[1].rate - sides[0].rate}` })}</p>}
              {diff && (diff.added.length || diff.removed.length
                ? <div className="grid grid-cols-2 gap-2">
                    <div><p className="text-[12px] text-state-ok mb-1">{t('decks.ajoutees')}</p>{diff.added.length ? <DiffList items={diff.added.map(s => line(s, '+'))} /> : <p className="text-[13px] text-rift-400">{t('collection.aucune')}</p>}</div>
                    <div><p className="text-[12px] text-state-bad mb-1">{t('decks.retirees')}</p>{diff.removed.length ? <DiffList items={diff.removed.map(s => line(s, '-'))} /> : <p className="text-[13px] text-rift-400">{t('collection.aucune')}</p>}</div>
                  </div>
                : <p className="text-[14px] text-rift-400">{t('decks.les_deux_listes_sont_identiques')}</p>)}
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}
