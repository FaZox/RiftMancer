import React, { useMemo, useState } from 'react';

import { getMatcher, getCardImageUrl } from '../../lib/cardMatcher.js';

import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { canonicalLegend, legendName } from '../../components/matches/MatchesView.jsx';

import { deckOfTheMoment, form, legendRecords, matchupRecords, countdown, readNextEvent, writeNextEvent, readPinnedDeck, writePinnedDeck } from '../../lib/arena.js';

import { validateDeck } from '../../lib/deckRules.js';

import { computeStats } from '../../lib/matchStats.js';

import Dialog from '../../components/common/Dialog.jsx';

import { tx, locale } from '../../lib/i18n.js';

/** « Jinx, Loose Cannon » → « Jinx » (comme shortN de la maquette). */
const shortName = (id) => {
  const n = id ? legendName(id) : '';
  return n ? n.split(/\s[,–—-]\s/)[0].trim() : '—';
};

const nameOf = (id) => {
  const c = id ? getMatcher().getCardData(id) : null;
  return c ? getLocalizedName(c, displayLanguage()) : '—';
};

const artOf = (id) => (id ? `url(${getCardImageUrl(id)})` : 'none');

/**
 * QG de l'univers Jeux, PC (PLAN-jeux-arene.md § 5.1, maquette
 * archive/maquettes/jeux/identites.html#A → arene()) : grille 6 colonnes,
 * héros « deck du moment » (4 col), « prochain match » (2 col), puis trois
 * panneaux de 2 col : Mes Légendes, Matchups, Forme.
 */
export default function ArenaQG({ org, onLaunch, onPdf, onCreateDeck, onRecordMatch, cols = false }) {
  const decks = org.decks.items;
  const matches = org.matches.items;
  const legendOf = canonicalLegend;

  const deck = useMemo(() => deckOfTheMoment(decks, matches), [decks, matches]);
  const stats = useMemo(() => computeStats(matches, { legendOf }), [matches, legendOf]);
  const legends = useMemo(() => legendRecords(matches, legendOf, 5), [matches, legendOf]);
  const matchups = useMemo(() => matchupRecords(matches, legendOf, 5), [matches, legendOf]);
  const last = useMemo(() => form(matches, 10), [matches]);

  const [ev, setEv] = useState(() => readNextEvent());
  const [editing, setEditing] = useState(false);
  // Deck affiché sur l'écran d'ouverture (PLAN-mobile-univers.md § 4.2)
  const [pin, setPin] = useState(() => readPinnedDeck());

  const deckRec = deck ? stats.byDeck.find(r => r.key === deck.id) : null;
  const wins = deckRec?.win || 0;
  const losses = deckRec?.loss || 0;
  const draws = deckRec?.draw || 0;
  const n = deckRec?.n || 0;
  const wr = deckRec?.winrate;
  const legal = deck ? validateDeck(deck).ok : true;

  // Le prochain adversaire : la Légende du dernier duel joué
  const lastDuel = useMemo(() => {
    const duels = matches.filter(m => !m.deleted && (!m.mode || m.mode === '1v1') && m.oppLegendId)
      .sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0));
    return duels[0] || null;
  }, [matches]);

  const cd = ev?.dateIso ? countdown(ev.dateIso) : null;
  const clock = cd && !cd.past ? [
    [String(cd.d).padStart(2, '0'), tx('JOURS')],
    [String(cd.h).padStart(2, '0'), tx('H')],
    [String(cd.m).padStart(2, '0'), tx('MIN')],
    [String(cd.s).padStart(2, '0'), tx('S')],
  ] : null;

  if (!deck) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className={cols ? 'a-main cols' : 'a-main'}>
          <div className="a-empty">
            <span className="a-tag">{tx('QG')}</span>
            <h2>{tx('Bienvenue dans l’arène')}</h2>
            <p>{tx('Aucun deck pour l’instant : créez un deck, jouez un match, et ce QG se remplira (deck du moment, forme, légendes…).')}</p>
            <div className="a-cta" style={{ justifyContent: 'center' }}>
              <button type="button" className="a-btn" onClick={onCreateDeck}>{tx('Créer un deck')}</button>
              <button type="button" className="a-btn ghost" onClick={onRecordMatch}>{tx('Enregistrer un match')}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-hidden">
      <div className={cols ? 'a-main cols' : 'a-main'}>
        {/* Héros : deck du moment */}
        <section className="a-hero" data-help="qg.hero" style={{ '--art': artOf(deck.legendId) }}>
          <div className="a-hero-in">
            <span className="a-tag"><span className="a-unskew">{tx('DECK DU MOMENT')}</span></span>
            <h1>{deck.name}</h1>
            <div className="a-sub">
              {shortName(deck.legendId)} · {deck.format || 'standard'} · {legal ? `✓ ${tx('légal')}` : `✗ ${tx('illégal')}`}
            </div>
            <div className="a-bug">
              <div><small>{tx('VICTOIRES')}</small><b>{wr == null ? '—' : `${Math.round(wr * 100)}`}<i>%</i></b></div>
              <div><small>{tx('BILAN')}</small><b>{wins}-{losses}{draws ? `-${draws}` : ''}</b></div>
              <div><small>{tx('PARTIES')}</small><b>{n}</b></div>
            </div>
            <div className="a-cta">
              <button type="button" className="a-btn" onClick={() => onLaunch(deck)}>▶ {tx('LANCER UNE PARTIE')}</button>
              <button type="button" className="a-btn ghost" onClick={() => onPdf(deck)}>{tx('FEUILLE PDF')}</button>
              <button type="button" className={`a-btn ghost a-pin${pin === deck.id ? ' on' : ''}`} data-help="qg.pin" aria-pressed={pin === deck.id}
                onClick={() => { const next = pin === deck.id ? null : deck.id; writePinnedDeck(next); setPin(next); }}>
                {pin === deck.id ? `✓ ${tx('AFFICHÉ À L’OUVERTURE')}` : `📌 ${tx('AFFICHER À L’OUVERTURE')}`}
              </button>
            </div>
          </div>
        </section>

        {/* Prochain match */}
        <section className="a-vs" data-help="qg.next">
          <span className="a-tag pink"><span className="a-unskew">{tx('PROCHAIN MATCH')}</span></span>
          {clock ? (
            <>
              <div className="a-vsrow">
                <div className="a-pl me" style={{ '--art': artOf(deck.legendId) }}><b>{tx('TOI')}</b><small>{shortName(deck.legendId)}</small></div>
                <div className="a-vsx">VS</div>
                <div className="a-pl op" style={{ '--art': artOf(lastDuel?.oppLegendId) }}>
                  <b>{lastDuel?.oppName ? lastDuel.oppName.toUpperCase() : '?'}</b>
                  <small>{lastDuel?.oppLegendId ? shortName(lastDuel.oppLegendId) : tx('adversaire')}</small>
                </div>
              </div>
              <div className="a-clock" role="timer" aria-label={tx('Compte à rebours')}>
                {clock.map(([n2, u]) => <div key={u}><b>{n2}</b><small>{u}</small></div>)}
              </div>
              <div className="a-where">
                {ev.name} · {new Date(ev.dateIso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })} {new Date(ev.dateIso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })} · {ev.place}<br />
                {ev.format}
              </div>
              <button type="button" className="a-btn ghost" style={{ alignSelf: 'flex-start', padding: '8px 14px', fontSize: 12 }} onClick={() => setEditing(true)}>{tx('Modifier la soirée')}</button>
            </>
          ) : (
            <>
              <p className="a-where" style={{ color: '#f2f4f7' }}>{tx('Aucune soirée prévue pour l’instant.')}</p>
              <button type="button" className="a-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing(true)}>{tx('Prévoir une soirée')}</button>
            </>
          )}
        </section>

        {/* Mes Légendes : top 5 jouées, taux de victoire en barres inclinées */}
        <section className="a-card" data-help="qg.legends">
          <h3>{tx('MES LÉGENDES')} <span>{tx('TOP 5')}</span></h3>
          {legends.length === 0 && <p className="a-where">{tx('Aucun match enregistré pour l’instant.')}</p>}
          {legends.map((r, k) => (
            <div className="a-rk" key={r.key}>
              <b>{k + 1}</b>
              <span className="pic" style={{ '--art': artOf(r.key) }} aria-hidden="true" />
              <span className="nm">{nameOf(r.key)}</span>
              <span className="a-bar" aria-hidden="true"><i style={{ width: `${Math.round((r.winrate ?? 0) * 100)}%` }} /></span>
              <span className="e">{r.winrate == null ? '—' : `${Math.round(r.winrate * 100)}%`}</span>
            </div>
          ))}
        </section>

        {/* Matchups : Légendes adverses les plus rencontrées, avec le bilan */}
        <section className="a-card" data-help="qg.matchups">
          <h3>{tx('MATCHUPS')} <span>{tx('TOP 5')}</span></h3>
          {matchups.length === 0 && <p className="a-where">{tx('Aucun duel enregistré pour l’instant.')}</p>}
          {matchups.map((r, k) => (
            <div className="a-rk" key={r.key}>
              <b>{k + 1}</b>
              <span className="pic" style={{ '--art': artOf(r.key) }} aria-hidden="true" />
              <span className="nm">{nameOf(r.key)}</span>
              <span className="a-bar" aria-hidden="true"><i style={{ width: `${Math.round((r.winrate ?? 0) * 100)}%` }} /></span>
              <span className="e">{r.win}-{r.loss}</span>
            </div>
          ))}
        </section>

        {/* Forme : 10 dernières parties en barres inclinées */}
        <section className="a-card" data-help="qg.form">
          <h3>{tx('FORME')} <span>{tx('10 DERNIERS')}</span></h3>
          {last.length === 0 ? (
            <p className="a-where">{tx('Aucune partie pour l’instant.')}</p>
          ) : (
            <>
              <div className="a-form" aria-hidden="true">
                {last.map((r, i) => <i key={i} className={r} />)}
              </div>
              <div className="a-formlab">
                <span>{last.filter(r => r === 'w').length} V</span>
                <span>{last.filter(r => r === 'l').length} D{last.some(r => r === 'd') ? ` · ${last.filter(r => r === 'd').length} N` : ''}</span>
              </div>
            </>
          )}
        </section>
      </div>

      {editing && <EventDialog ev={ev} onClose={() => setEditing(false)} onSave={(v) => { writeNextEvent(v); setEv(v); setEditing(false); }} />}
    </div>
  );
}

/** Petite boîte de dialogue « Prévoir une soirée » (stockage local rf_next_event). */
function EventDialog({ ev, onClose, onSave }) {
  const [f, setF] = useState(() => {
    const d = ev?.dateIso ? new Date(ev.dateIso) : null;
    return {
      name: ev?.name || '',
      date: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '',
      time: d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '20:00',
      place: ev?.place || '',
      format: ev?.format || '',
    };
  });
  const set = (patch) => setF(x => ({ ...x, ...patch }));
  const ok = !!(f.name.trim() && f.date);
  return (
    <Dialog open title={tx('Prévoir une soirée')}
      confirmLabel={tx('Enregistrer')} cancelLabel={tx('Annuler')}
      onConfirm={() => ok && onSave({ name: f.name.trim(), dateIso: `${f.date}T${f.time || '20:00'}`, place: f.place.trim(), format: f.format.trim() })}
      onCancel={onClose}>
      <div className="grid gap-2.5 text-[14px]">
        <label className="grid gap-1"><span>{tx('Nom')}</span>
          <input className="input-field" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={tx('Soirée du Cercle #7')} autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="grid gap-1"><span>{tx('Date')}</span>
            <input type="date" className="input-field" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="grid gap-1"><span>{tx('Heure')}</span>
            <input type="time" className="input-field" value={f.time} onChange={(e) => set({ time: e.target.value })} />
          </label>
        </div>
        <label className="grid gap-1"><span>{tx('Lieu')}</span>
          <input className="input-field" value={f.place} onChange={(e) => set({ place: e.target.value })} placeholder={tx('chez Hugo')} />
        </label>
        <label className="grid gap-1"><span>{tx('Format')}</span>
          <input className="input-field" value={f.format} onChange={(e) => set({ format: e.target.value })} placeholder={tx('Suisse · 3 rondes · Bo1')} />
        </label>
      </div>
    </Dialog>
  );
}
