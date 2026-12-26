import { toastMsg as setMsg } from '../../lib/notify.js';
import { asButton } from '../../lib/a11yProps.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { getMatcher } from '../../lib/cardMatcher.js';
import { allCards } from '../../lib/catalog.js';
import { getLocalizedName, getLocalizedText, displayLanguage } from '../../lib/cardLocale.js';
import { rulingsEntryFr } from '../../lib/rulingsFr.js';
import { parseRulesHub, useMonde } from '../../lib/worldSources.js';
import {
  MIN_RULES, parseRules, indexRules, searchRules, chapterOf, depthOf, excerpt, segments, ruleText,
  rulesLayer, coreRulesLink, readPins, togglePin, relatedCards, rulingsOfCards,
} from '../../lib/regles.js';
import { copyText } from '../../lib/cardmarket.js';
import { t, locale } from '../../lib/i18n.js';
import { thumbOf, Chip, H } from './bits.jsx';

/**
 * Codex › Règles (archive/maquettes/PLAN-regles-codex.md, maquette A « La
 * recherche d'abord ») : les règles de base officielles en français, lues par
 * le PC dans le PDF de Riot puis servies au téléphone avec le catalogue.
 */

export const FR_RULES_HUB = 'https://playriftbound.com/fr-fr/rules-hub/';
// mots du jeu : volontairement en français, comme le texte des règles
const QUICK = [['Étourdissement', 'étourdi'], ['Flux', 'flux'], ['Mulligan', 'mulligan'], ['Chaîne', 'chaîne'], ['Combat', 'combat'], ['Caché', 'caché']];

const rulesOf = () => getMatcher().regles || null;

function useRegles() {
  const [data, setData] = useState(rulesOf);
  useEffect(() => {
    const update = () => setData(rulesOf());
    window.addEventListener('rb:catalog', update);
    const off = window.riftboundDesktop?.content?.onChanged?.(update);
    update();
    return () => { window.removeEventListener('rb:catalog', update); off?.(); };
  }, []);
  return data;
}

/** PC : lit le Rules Hub français, puis le PDF des règles de base, et installe la couche « regles ». */
async function readRules(api) {
  const hub = await api.content.fetch(FR_RULES_HUB);
  if (!hub.ok) throw new Error(hub.message || t('codex.les_regles_n_ont_pas_pu'));
  const url = coreRulesLink(parseRulesHub(hub.text));
  if (!url) throw new Error(t('codex.le_pdf_des_regles_de_base'));
  const pdf = await api.content.rulesPdf(url);
  if (!pdf.ok) throw new Error(pdf.message || t('codex.les_regles_n_ont_pas_pu'));
  const parsed = parseRules(pdf.lines);
  if (parsed.rules.length < MIN_RULES) throw new Error(t('codex.le_pdf_des_regles_n_a'));
  await api.content.install('regles', rulesLayer(parsed, url));
  return parsed.rules.length;
}

const dateOf = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });

function Text({ text, q, index, onRef }) {
  return text.split('\n').map((p, i) => (
    <p key={i}>
      {segments(p, q, index).map((s, j) => (
        s.ref ? <button type="button" className="rg-ref" key={j} onClick={(e) => { e.stopPropagation(); onRef(s.ref); }}>{s.s}</button>
          : s.mark ? <mark key={j}>{s.s}</mark> : <React.Fragment key={j}>{s.s}</React.Fragment>
      ))}
    </p>
  ));
}

/** La règle ouverte, dans son chapitre, avec les cartes et rulings liés. */
function RuleView({ data, index, n, q, compact, onSelect, onOpenCard, pins, onPin }) {
  const box = useRef(null);
  const chapter = useMemo(() => chapterOf(index, n), [index, n]);
  const title = chapter?.head.t || '';
  const cards = useMemo(() => relatedCards(allCards(), title, (c) => getLocalizedText(c, 'French')?.text ?? ''), [title]);
  const rulings = useMemo(() => {
    const data = getMatcher().rulings;
    return rulingsOfCards(cards, data).flatMap((e) => {
      const fr = rulingsEntryFr(e, getMatcher().cards || []);
      return (fr?.rulings || e.rulings).map(r => ({ id: r.id, card: e.name, question: r.questionFr || r.question, html: r.htmlFr || r.html }));
    }).slice(0, 3);
  }, [cards]);

  useEffect(() => {
    setMsg(null);
    const el = box.current?.querySelector('.rg-rule.on');
    const list = box.current?.querySelector('.rg-text');
    if (list) list.scrollTop = el ? Math.max(0, el.offsetTop - list.offsetTop - 40) : 0;
    // téléphone : c'est la page qui défile ; une règle loin dans son chapitre est amenée à l'écran
    if (compact) (chapter?.rules.findIndex(r => r.n === n) > 1 ? el : box.current)?.scrollIntoView({ block: 'center' });
  }, [n, chapter, compact]);

  if (!chapter) return null;
  const discord = async () => {
    const ok = await copyText(`**${t('codex.regle', { n })}** · ${title}\n${ruleText(index, n)}`.slice(0, 1900));
    if (!ok) { setMsg(t('valeur.copie_impossible')); return; }
    setMsg(t('codex.regle_copiee_collez_la_dans_discord'));
    await window.riftboundDesktop?.openDiscord?.();
  };

  return (
    <div className="a-card rg-view" ref={box}>
      <H>{chapter.head.n} · {title} {chapter.part && <span>{chapter.part.t}</span>}</H>
      <div className="rg-text">
        {chapter.rules.length === 0 && <p className="a-where">{t('codex.titre_de_partie_choisissez_un_chapitre')}</p>}
        {chapter.rules.map(r => (
          <div key={r.n} className={`rg-rule d${depthOf(r.n)}${r.n === n ? ' on' : ''}`} {...asButton(() => onSelect(r.n))}>
            <b>{r.n}</b>
            <div><Text text={r.t} q={q} index={index} onRef={onSelect} /></div>
          </div>
        ))}
        {cards.length > 0 && (
          <>
            <H>{t('codex.cartes_qui_en_parlent')} <span>· {cards.length}</span></H>
            <div className="rg-cards">
              {cards.slice(0, 8).map(c => (
                <img key={c.id} src={thumbOf(c.id)} alt={getLocalizedName(c, displayLanguage())} title={getLocalizedName(c, displayLanguage())} onClick={() => onOpenCard?.(c.id)} />
              ))}
            </div>
          </>
        )}
        {rulings.length > 0 && <H>{t('codex.rulings_de_ces_cartes')}</H>}
        {rulings.map((r, i) => (
          <details className="rg-ruling" key={`${r.id}-${i}`}>
            <summary><b>{r.card}</b> — {r.question}</summary>
            <div dangerouslySetInnerHTML={{ __html: r.html }} />
          </details>
        ))}
      </div>
      <div className="rg-actions">
        <button type="button" className={`a-btn${pins.includes(n) ? ' ghost' : ''}`} onClick={() => onPin(n)}><span className="a-unskew">{pins.includes(n) ? t('codex.epinglee') : t('codex.epingler')}</span></button>
        <button type="button" className="a-btn ghost" onClick={discord}><span className="a-unskew">➤ Discord</span></button>
        <a className="a-btn ghost" href={data.url} target="_blank" rel="noreferrer"><span className="a-unskew">{t('codex.pdf_officiel')}</span></a>
      </div>
    </div>
  );
}

function ResultList({ items, q, index, sel, onSelect }) {
  return items.map(r => {
    const head = r.chapter != null && r.chapter !== r.i ? index.items[r.chapter] : null;
    return (
      <button type="button" key={r.n} className={`rg-hit${sel === r.n ? ' on' : ''}${r.l ? ' head' : ''}${r.l === 1 ? ' part' : ''}`} onClick={() => onSelect(r.n)}>
        <b>{r.n}</b>
        <span>
          {head && <small>{head.t}</small>}
          {segments(excerpt(r.t, q), q).map((s, j) => (s.mark ? <mark key={j}>{s.s}</mark> : <React.Fragment key={j}>{s.s}</React.Fragment>))}
        </span>
      </button>
    );
  });
}

/** Le volet « Règles » du Codex. `documents` : la liste des documents officiels (RulesDocs). */
export function RulesSearch({ compact = false, onOpenCard, documents }) {
  const data = useRegles();
  const monde = useMonde();
  const index = useMemo(() => (data?.rules ? indexRules(data.rules) : null), [data]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [pinned, setPinned] = useState(false);
  const [docs, setDocs] = useState(false);
  const [pins, setPins] = useState(() => readPins());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const api = window.riftboundDesktop;
  const canRead = !!api?.content?.rulesPdf;

  const update = async () => {
    setBusy(true);
    setError(null);
    try { await readRules(api); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const found = useMemo(() => (index && q.trim() ? searchRules(index, q) : null), [index, q]);
  const list = useMemo(() => {
    if (!index) return [];
    if (found) return found.list;
    if (pinned) return pins.map(n => index.items[index.byNumber.get(n)]).filter(Boolean);
    return index.items.filter(r => r.l);
  }, [index, found, pinned, pins]);

  if (!index) {
    return (
      <div className="a-empty" style={{ gridColumn: '1 / -1' }}>
        <span className="a-tag"><span className="a-unskew">{t('matchs.regles')}</span></span>
        <h2>{t('codex.les_regles_du_jeu_cherchables')}</h2>
        <p>{canRead
          ? t('codex.l_app_lit_le_pdf_officiel')
          : t('codex.les_regles_sont_lues_depuis_l')}</p>
        {canRead && <button type="button" className="a-btn" disabled={busy} onClick={update}><span className="a-unskew">{busy ? t('codex.lecture_des_regles') : t('codex.lire_les_regles_officielles')}</span></button>}
        {error && <p className="a-where" role="alert">{error}</p>}
        {documents}
      </div>
    );
  }

  const latest = monde?.rules?.find(s => /core rules/i.test(s.title))?.updatedAt;
  const newer = latest && data.updatedAt && latest > data.updatedAt;
  const select = (n) => { setSel(n); setDocs(false); };
  const search = (v) => { setQ(v); setSel(null); setPinned(false); setDocs(false); };
  // à l'ouverture, la première règle lisible (un titre de partie n'a pas de texte)
  const current = sel || (compact ? null : (list.find(r => r.l !== 1) || list[0])?.n) || null;
  const showList = !compact || !sel;

  return (
    <div className={`rg${compact ? ' compact' : ''}`}>
      <div className="rg-bar">
        <div className="srch rg-q">⌕
          <input className="input-field" value={q} onChange={(e) => search(e.target.value)} placeholder={t('codex.un_mot_ou_un_numero_de')} aria-label={t('codex.chercher_dans_les_regles')} />
          {found && <span>{t('codex.regles', { n: found.total })}</span>}
        </div>
        <div className="rg-chips">
          {QUICK.map(([label, w]) => <button type="button" key={w} aria-pressed={q === w} onClick={() => search(q === w ? '' : w)}>{label}</button>)}
          <button type="button" aria-pressed={pinned} disabled={!pins.length} onClick={() => { search(''); setPinned(!pinned); }}>{t('codex.epinglees', { n: pins.length })}</button>
          <span className="rg-grow" />
          {data.updatedAt && <Chip>{t('codex.regles_du', { d: dateOf(data.updatedAt) })}</Chip>}
          {newer && <Chip c>{t('codex.nouvelle_version')}</Chip>}
          <button type="button" aria-pressed={docs} onClick={() => setDocs(!docs)}>{t('codex.documents')}</button>
          {canRead && <button type="button" disabled={busy} onClick={update}>{busy ? t('codex.lecture_des_regles') : t('collection.mettre_a_jour')}</button>}
        </div>
        {error && <p className="a-where" role="alert">{error}</p>}
      </div>
      {docs ? <div className="rg-docs">{documents}</div> : (
        <div className="rg-cols">
          {showList && (
            <div className="rg-list">
              {!found && !pinned && <H>{t('codex.sommaire')}</H>}
              <ResultList items={list} q={q} index={index} sel={current} onSelect={select} />
              {found && found.total === 0 && <p className="a-where">{t('codex.aucune_regle_pour_cette_recherche')}</p>}
              {found && found.total > found.list.length && <p className="a-where">{t('codex.les_premieres_sont_affichees_precisez_la', { n: found.list.length })}</p>}
            </div>
          )}
          {compact && sel && <button type="button" className="rg-back" onClick={() => setSel(null)}>‹ {found ? t('codex.resultats') : t('codex.sommaire')}</button>}
          {current && (
            <RuleView data={data} index={index} n={current} q={q} compact={compact} onSelect={select} onOpenCard={onOpenCard}
              pins={pins} onPin={(n) => setPins(togglePin(n))} />
          )}
        </div>
      )}
    </div>
  );
}
