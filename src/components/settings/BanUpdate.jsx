import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Pencil, RefreshCw, Search, X } from 'lucide-react';
import Sheet from '../common/Sheet.jsx';
import Banner from '../common/Banner.jsx';
import DiffList from '../common/DiffList.jsx';
import { Stepper, ProgressRow } from '../common/Progress.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getBanlist } from '../../lib/banlist.js';
import {
  RULES_URL, ANNOUNCEMENT_URL, parseRulesPage, parseBanAnnouncement, buildBanList, diffBans,
  banListProblem, banLayer, editBanList, catalogMatches, normName,
} from '../../lib/banUpdate.js';
import { RIFTHUNT_BAN_URLS, rifthuntBanRules } from '../../lib/rifthunt.js';
import { t, locale } from '../../lib/i18n.js';

/**
 * « Mettre à jour les cartes bannies » (lot 4.4) in the B.6.2 flow:
 * Recherche → Résumé → Installation → Terminé. Nothing changes before « Installer ».
 */
const STEPS = ['Recherche', t('reglages.resume'), 'Installation', t('echanges.termine')];
const FORMAT_LABEL = { standard: t('reglages.standard'), '2v2': '2v2' };
const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);

function Done({ text, onClose }) {
  return (
    <div className="text-center py-4 space-y-3">
      <span className="hex-cut inline-flex w-14 h-14 items-center justify-center bg-gold-400/15 text-gold-400"><CheckCircle2 size={28} /></span>
      <p className="text-[15px] text-rift-100">{text}</p>
      <p className="text-[13px] text-rift-400">{t('reglages.le_telephone_recevra_ces_changements_a')}</p>
      <button onClick={onClose} className="btn-primary text-[14px] py-2 px-4">{t('collection.fermer')}</button>
    </div>
  );
}

/** The three rifthunt searches, read as a rules page; null when rifthunt does not answer. */
async function rifthuntRules(api) {
  try {
    const texts = {};
    for (const [key, url] of Object.entries(RIFTHUNT_BAN_URLS)) {
      const r = await api.content.fetch(url);
      if (r.ok) texts[key] = r.text;
      else if (r.status === 404) texts[key] = '{"object":"error"}'; // no card: rifthunt answers 404
      else return null;
    }
    return rifthuntBanRules(texts);
  } catch (err) {
    console.warn('[bans] rifthunt unreadable, Riot rules page used:', err);
    return null;
  }
}

/** Rules page (+ announcement) → summary → install. */
export function BanUpdateSheet({ open, onClose, onManual }) {
  const api = window.riftboundDesktop;
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null); // { text, reason }
  const [result, setResult] = useState(null); // { list, unknown, diff, date }
  const [annUrl, setAnnUrl] = useState('');

  const search = useCallback(async (announcementUrl = '') => {
    setStep(0); setError(null); setResult(null);
    try {
      // rifthunt first (each ban with its date, the ones announced too), Riot's rules page when it does not answer
      let rules = await rifthuntRules(api);
      if (!rules) {
        const page = await api.content.fetch(RULES_URL);
        if (!page.ok) { setError({ text: page.message, reason: page.reason }); return; }
        rules = parseRulesPage(page.text);
      }
      let announcement = null;
      if (announcementUrl) {
        const a = await api.content.fetch(announcementUrl);
        if (!a.ok) { setError({ text: a.message, reason: a.reason }); return; }
        announcement = { ...parseBanAnnouncement(a.text), url: announcementUrl };
      }
      const current = getBanlist();
      const built = buildBanList(current, rules, announcement, getMatcher().cards);
      const problem = banListProblem(current, built.list);
      if (problem) { setError({ text: problem, reason: 'unreadable' }); return; }
      setResult({ ...built, rulesDate: rules.updatedAt, source: rules.source ? { label: 'rifthunt.com', url: rules.source.url } : null, diff: diffBans(current, built.list) });
      setStep(1);
    } catch (err) {
      setError({ text: err.message || t('meta.la_page_a_change_et_n'), reason: 'unreadable' });
    }
  }, [api]);

  useEffect(() => { if (open) { setAnnUrl(''); search(); } }, [open, search]);

  const install = async () => {
    setStep(2);
    try {
      await api.content.install('bannies', banLayer(result.list, result.source || { label: t('reglages.reglement_officiel_des_tournois'), url: RULES_URL }));
      setStep(3);
    } catch (err) {
      setStep(1);
      setError({ text: err.message, reason: 'install' });
    }
  };

  const items = useMemo(() => {
    if (!result) return [];
    const out = [];
    for (const [fmt, d] of Object.entries(result.diff.formats)) {
      for (const n of d.added) out.push({ op: '+', label: n, detail: FORMAT_LABEL[fmt] || fmt });
      for (const n of d.removed) out.push({ op: '-', label: n, detail: `${FORMAT_LABEL[fmt] || fmt} · plus bannie` });
    }
    return out;
  }, [result]);

  const annOk = !annUrl || ANNOUNCEMENT_URL.test(annUrl.trim());
  return (
    <Sheet open={open} onClose={onClose} title={t('reglages.cartes_bannies')}>
      <div className="space-y-4">
        <Stepper steps={STEPS} current={step} />
        {step === 0 && !error && <ProgressRow done={0} total={null} unit={t('reglages.lecture_du_reglement_officiel')} />}
        {error && (
          <Banner tone="bad">
            {error.text}
            <span className="flex flex-wrap gap-2 mt-2">
              {error.reason === 'offline' && <button onClick={() => search(annUrl.trim())} className="btn-secondary text-[13px] py-1.5 px-3"><RefreshCw className="w-4 h-4" /> {t('scanner.reessayer')}</button>}
              {(error.reason === 'refused' || error.reason === 'http') && <a href={RULES_URL} target="_blank" rel="noreferrer" className="btn-secondary text-[13px] py-1.5 px-3"><ExternalLink className="w-4 h-4" /> {t('reglages.ouvrir_dans_mon_navigateur')}</a>}
              <button onClick={onManual} className="btn-ghost text-[13px] py-1.5 px-3"><Pencil className="w-4 h-4" /> {t('reglages.modifier_a_la_main')}</button>
            </span>
          </Banner>
        )}
        {step === 1 && result && (
          <>
            <p className="text-[15px] text-rift-100">
              {result.diff.changed
                ? t('reglages.changement_d_apres_le_reglement_officiel', { n: items.length, day: day(result.rulesDate), v3: result.date !== result.rulesDate ? t('reglages.et_l_annonce_du', { day: day(result.date) }) : '' })
                : t('reglages.votre_liste_est_a_jour_reglement', { day: day(result.rulesDate) })}
            </p>
            <p className="text-[13px] text-rift-400">{result.source ? t('reglages.source_rifthunt_com_listes_officielles') : t('reglages.source_reglement_officiel_des_tournois')}</p>
            {result.diff.changed && <DiffList items={items} />}
            {result.unknown.length > 0 && (
              <Banner tone="warn">
                {t('reglages.absentes_du_catalogue_extension_pas')} {result.unknown.join(', ')}{t('reglages.elles_sont_gardees_par_leur_nom')}
              </Banner>
            )}
            <p className="text-[13px] text-rift-400">
              {t('reglages.le_reglement_est_mis_a_jour')}
            </p>
            <div className="flex gap-2">
              <input value={annUrl} onChange={e => setAnnUrl(e.target.value)} placeholder="https://playriftbound.com/fr-fr/news/…"
                aria-label={t('reglages.adresse_d_une_annonce_de_bannissement')}
                className="flex-1 min-w-0 h-9 bg-rift-800 border border-rift-600/40 text-[13px] text-rift-100 px-2" />
              <button onClick={() => search(annUrl.trim())} disabled={!annUrl || !annOk} className="btn-ghost text-[13px] py-1.5 px-3">{t('reglages.lire')}</button>
            </div>
            {!annOk && <p className="text-[12px] text-state-warn">{t('reglages.seules_les_annonces_de_playriftbound_com')}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={onClose} className="btn-ghost text-[14px] py-2 px-4">{result.diff.changed ? t('collection.annuler') : t('collection.fermer')}</button>
              {result.diff.changed && <button onClick={install} className="btn-primary text-[14px] py-2 px-4">{t('reglages.installer')}</button>}
            </div>
          </>
        )}
        {step === 2 && <ProgressRow done={0} total={null} unit={t('reglages.installation_ne_fermez_pas_l_appli')} />}
        {step === 3 && <Done text={t('reglages.liste_des_cartes_bannies_mise_a')} onClose={onClose} />}
      </div>
    </Sheet>
  );
}

/** Fallback: add or remove cards by hand, with the date typed by the user. */
export function BanEditSheet({ open, onClose }) {
  const api = window.riftboundDesktop;
  const [format, setFormat] = useState('standard');
  const [list, setList] = useState(null);
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(today());
  const [step, setStep] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setList(getBanlist()); setQuery(''); setDate(today()); setStep(null); setError(null); } }, [open]);

  const results = useMemo(() => {
    const q = normName(query);
    if (q.length < 2) return [];
    const seen = new Set();
    return getMatcher().cards.filter(c => {
      const k = normName(c.nameEn || c.name);
      if (!k.includes(q) && !normName(c.nameFr).includes(q)) return false;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 8);
  }, [query]);

  if (!list) return null;
  const banned = list.formats?.[format]?.banned || [];
  const addCard = (c) => {
    const name = c.nameEn || c.name;
    const prints = catalogMatches(name, getMatcher().cards);
    setList(l => editBanList(l, { format, date, add: [{ name, ids: prints.some(p => p.name !== name) ? prints.map(p => p.id) : undefined, battlefield: c.type === 'battlefield', legend: c.type === 'legend' }] }));
    setQuery('');
  };
  const remove = (name) => setList(l => editBanList(l, { format, date, remove: [name] }));
  const diff = diffBans(getBanlist(), list);
  const install = async () => {
    setStep('install'); setError(null);
    try {
      await api.content.install('bannies', banLayer(list, { label: t('reglages.modification_a_la_main') }));
      setStep('done');
    } catch (err) { setStep(null); setError(err.message); }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('reglages.modifier_la_liste_a_la_main')}>
      {step === 'done' ? <Done text={t('reglages.liste_des_cartes_bannies_modifiee')} onClose={onClose} /> : (
        <div className="space-y-4">
          <div className="seg" role="tablist" aria-label={t('tournois.format')}>
            {Object.keys(list.formats || { standard: 1 }).map(f => (
              <button key={f} role="tab" aria-selected={format === f} onClick={() => setFormat(f)}>{FORMAT_LABEL[f] || f}</button>
            ))}
          </div>
          <ul className="max-h-56 overflow-y-auto divide-y divide-rift-700/60">
            {banned.map(e => {
              const name = typeof e === 'string' ? e : e.name;
              return (
                <li key={name} className="flex items-center gap-2 py-1.5">
                  <span className="flex-1 text-[14px] text-rift-100">{name}{e.battlefield ? <span className="text-rift-400"> {t('reglages.champ_de_bataille')}</span> : ''}</span>
                  <button onClick={() => remove(name)} aria-label={`Retirer ${name}`} className="btn-ghost min-h-[32px] px-1"><X size={16} /></button>
                </li>
              );
            })}
          </ul>
          <label className="block">
            <span className="text-[13px] text-rift-300">{t('collection.ajouter_une_carte')}</span>
            <span className="relative block mt-1">
              <Search size={16} className="absolute left-2 top-2.5 text-rift-400" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('reglages.nom_de_la_carte')}
                className="w-full h-9 bg-rift-800 border border-rift-600/40 text-[14px] text-rift-100 pl-8 pr-2" />
            </span>
          </label>
          {results.length > 0 && (
            <ul className="border border-rift-700">
              {results.map(c => (
                <li key={c.id}><button onClick={() => addCard(c)} className="w-full text-left px-3 py-1.5 text-[14px] text-rift-100 hover:bg-rift-800">
                  {c.nameEn || c.name}{c.nameFr ? <span className="text-rift-400"> · {c.nameFr}</span> : ''}
                </button></li>
              ))}
            </ul>
          )}
          <label className="flex items-center gap-2 text-[13px] text-rift-300">
            {t('reglages.date_d_effet')}
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="h-9 bg-rift-800 border border-rift-600/40 text-[14px] text-rift-100 px-2" />
          </label>
          {diff.changed && <DiffList items={Object.entries(diff.formats).flatMap(([f, d]) => [
            ...d.added.map(n => ({ op: '+', label: n, detail: FORMAT_LABEL[f] || f })),
            ...d.removed.map(n => ({ op: '-', label: n, detail: FORMAT_LABEL[f] || f })),
          ])} />}
          {error && <Banner tone="bad">{error}</Banner>}
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="btn-ghost text-[14px] py-2 px-4">{t('collection.annuler')}</button>
            <button onClick={install} disabled={!diff.changed || step === 'install'} className="btn-primary text-[14px] py-2 px-4">{t('reglages.installer')}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
