import React, { useCallback, useEffect, useState } from 'react';
import { Ban, BellRing, BookOpen, FileUp, FolderInput, Languages, Layers, Pencil, RefreshCw, RotateCcw } from 'lucide-react';
import { RULINGS_URL, parseRulings, buildRulings, rulingsLayer } from '../../lib/rulings.js';
import { RIFTHUNT_CARDS_URL, parseRifthuntCards } from '../../lib/rifthunt.js';
import { BanEditSheet, BanUpdateSheet } from './BanUpdate.jsx';
import TranslationsSheet from './TranslationsUpdate.jsx';
import CardsUpdateSheet from './CardsUpdate.jsx';
import PricesCard from './PricesCard.jsx';
import PacksRow from './PackUpdate.jsx';
import { useContentNotices, clearNotice } from '../../lib/contentNotices.js';
import { SectionCard } from '../common/SectionCard.jsx';
import Banner from '../common/Banner.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { isDesktop, getMeta } from '../../lib/collectionDB.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { banSummary, getBanlist } from '../../lib/banlist.js';
import { t, locale } from '../../lib/i18n.js';
import { getPrefs, setPrefs } from '../../lib/uiPrefs.js';
import { Field } from '../common/SectionCard.jsx';

/**
 * Réglages → Contenu (lot 4, B.6.1): the cards, French translations and banned
 * cards the app uses, where they come from and when. PC: updates and « Revenir
 * au contenu d’origine »; phone: read only (the content comes from the PC).
 */

const day = (d) => (d ? new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const n = (x) => (x ?? 0).toLocaleString(locale());
const SHIPPED = t('reglages.contenu_livre_avec_l_appli');

const SOURCE_LABEL = { 'galerie officielle Riot': t('reglages.galerie_officielle_riot'), 'dossier importé': t('reglages.dossier_importe'), 'règlement officiel des tournois': t('reglages.reglement_officiel_des_tournois') };
function sourceLine(layer, fallback) {
  if (!layer) return t('reglages.source', { fallback });
  // labels written by the app in French (« galerie officielle Riot », « dossier importé »): shown in the app's language
  return t('reglages.source_installee_le', { v0: layer.source?.label ? (SOURCE_LABEL[layer.source.label] || layer.source.label) : t('reglages.mise_a_jour'), day: day(layer.createdAt) });
}
const layerStatus = (layer) => (layer ? <span className="text-state-ok">{t('reglages.mis_a_jour')}</span> : <span>{t('reglages.d_origine')}</span>);

/** The three cards (B.6.1); `actions[kind]` adds buttons (PC). */
export function ContentCards({ info, actions = {}, cardsStatus = null }) {
  const L = info.layers || {};
  return (
    <>
      <SectionCard icon={Layers} title={t('nav.cartes')} status={cardsStatus || layerStatus(L.cartes)}>
        <p className="text-[14px] text-rift-200">{n(info.cards)} {t('collection.cartes')}{info.lastSet ? t('reglages.derniere_extension', { lastSet: info.lastSet }) : ''}</p>
        <p className="text-[13px] text-rift-400 mt-0.5">{info.base && !info.base.cards && !L.cartes ? t('reglages.aucune_carte_livree_avec_l_appli') : sourceLine(L.cartes, t('reglages.galerie_officielle_riot_2', { SHIPPED, day: day(info.base?.generatedAt) }))}</p>
        {info.errata > 0 && <p className="text-[13px] text-state-info mt-0.5">{n(info.errata)} {t('collection.carte')}{info.errata > 1 ? 's' : ''} {t('reglages.au_texte_modifie_par_une_mise')}</p>}
        {actions.cartes}
      </SectionCard>
      <SectionCard icon={Languages} title={t('reglages.traductions_francaises')} status={layerStatus(L.traductions)}>
        <p className="text-[14px] text-rift-200">{n(info.namesFr)} {t('reglages.noms')} {n(info.textsFr)} {t('reglages.textes_riftboundfr_fr_merci_a_eux')}</p>
        <p className="text-[13px] text-rift-400 mt-0.5">{sourceLine(L.traductions, SHIPPED)}</p>
        {actions.traductions}
      </SectionCard>
      <SectionCard icon={Ban} title={t('reglages.cartes_bannies')} status={info.banlist?.updatedAt ? `au ${day(info.banlist.updatedAt)}` : null}>
        <p className="text-[14px] text-rift-200">{banSummary(info.banlist).text}</p>
        <p className="text-[13px] text-rift-400 mt-0.5">{sourceLine(L.bannies, t('reglages.reglement_officiel_des_tournois_2', { SHIPPED }))}</p>
        {actions.bannies}
      </SectionCard>
      <SectionCard icon={BookOpen} title={t('collection.rulings')} status={info.rulings ? <span className="text-state-ok">{t('reglages.installes')}</span> : null}>
        <p className="text-[14px] text-rift-200">
          {info.rulings
            ? t('reglages.rulings_sur_cartes', { count: n(info.rulings.count), cards: n(info.rulings.cards) })
            : t('reglages.les_questions_et_reponses_de_riftbound')}
        </p>
        <p className="text-[13px] text-rift-400 mt-0.5">
          {t('reglages.riftbound_faq_riftboundfaq_com_christian')}
        </p>
        {info.rulingsFrMissing > 0 && (
          <p className="text-[13px] text-state-warn mt-0.5">
            {t('reglages.ruling_s_en_anglais_sans_traduction', { n: info.rulingsFrMissing })}
          </p>
        )}
        {actions.rulings}
      </SectionCard>
    </>
  );
}

/** « Vérifier chaque semaine » (lot 4.2 / 4.3, on by default). */
function WeeklyToggle({ api, kind, info, setInfo }) {
  const c = info.checks?.[kind] || { weekly: true };
  return (
    <label className="flex items-center gap-2 mt-2 text-[13px] text-rift-300">
      <input type="checkbox" className="toggle" checked={c.weekly} onChange={async e => setInfo(await api.content.setWeekly(kind, e.target.checked))} />
      {t('reglages.verifier_chaque_semaine')}{c.lastCheck ? t('reglages.verifie_le', { day: day(c.lastCheck) }) : ''}
    </label>
  );
}

function PcContent() {
  const api = window.riftboundDesktop;
  const { ask } = useDialog();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [sheet, setSheet] = useState(null); // 'cards' | 'cardsPending' | 'bans' | 'bansManual' | 'fr' | 'frImport' | 'frPending'
  const notices = useContentNotices();
  const load = useCallback(async () => setInfo(await api.content.status()), [api]);
  useEffect(() => {
    load();
    return api.content.onChanged(load);
  }, [api, load]);

  const run = async (fn) => {
    setError(null);
    try { setInfo(await fn()); } catch (err) { setError(err.message); }
  };
  const reset = () => run(async () => {
    if (!await ask({
      title: t('reglages.revenir_au_contenu_d_origine'),
      message: t('reglages.les_cartes_traductions_et_listes_de'),
      confirmLabel: t('reglages.revenir_au_contenu_d_origine_2'), destructive: true,
    })) return info;
    return api.content.reset();
  });
  const importFolder = () => run(async () => (await api.content.importFolder()) || info);
  // Rulings: rifthunt's file, the cards found through its printings (by name when its card file does not answer)
  const [rulingsMsg, setRulingsMsg] = useState(null);
  const updateRulings = () => run(async () => {
    setRulingsMsg(t('reglages.lecture_des_rulings'));
    try {
      const r = await api.content.fetch(RULINGS_URL);
      if (!r.ok) throw new Error(r.message || t('meta.les_rulings_n_ont_pas_pu'));
      let printings = null;
      const c = await api.content.fetch(RIFTHUNT_CARDS_URL);
      if (c.ok) { try { printings = parseRifthuntCards(c.text); } catch { /* by name */ } }
      const { data, unknown } = buildRulings(parseRulings(r.text), getMatcher().cards, printings);
      const s = await api.content.install('rulings', rulingsLayer(data));
      const count = data.cards.reduce((k, e) => k + e.rulings.length, 0);
      setRulingsMsg(t('reglages.rulings_installes_sur_cartes', { count, cards: data.cards.length }) + (unknown.length ? ` ${t('reglages.cartes_de_la_faq_absentes_du', { n: unknown.length })}` : ''));
      return s;
    } catch (err) {
      setRulingsMsg(null);
      throw err;
    }
  });
  const restoreBans = () => run(async () => {
    if (!await ask({ title: t('reglages.restaurer_la_liste_precedente'), message: t('reglages.la_liste_des_cartes_bannies_installee'), confirmLabel: t('reglages.restaurer') })) return info;
    return api.content.restorePrevious('bannies');
  });

  if (!info) return <p className="text-[13px] text-rift-400">{t('codex.chargement')}</p>;
  if (info.error) return <Banner tone="bad">{t('reglages.le_contenu_n_a_pas_pu')} {info.error}</Banner>;
  const hasLayers = Object.values(info.layers || {}).some(Boolean);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 min-w-[240px] text-[13px] text-rift-400">{t('reglages.le_telephone_recoit_ce_contenu_a')}</p>
        <button onClick={reset} disabled={!hasLayers} className="btn-ghost text-[13px] py-2 px-3"><RotateCcw className="w-4 h-4" /> {t('reglages.revenir_au_contenu_d_origine_2')}</button>
      </div>
      {info.messages?.map((m, i) => <Banner key={i} tone={m.tone}>{m.text}</Banner>)}
      {error && <Banner tone="bad">{error}</Banner>}
      {notices.reminder && (
        <Banner tone="info" action={{ label: t('reglages.importer_des_fichiers'), onClick: () => setSheet('frImport') }} onClose={() => clearNotice('reminder')}>{notices.reminder.text}</Banner>
      )}
      <ContentCards info={info}
        cardsStatus={notices.cartes && <span className="text-gold-400 font-semibold">◆ {notices.cartes.added ? t('reglages.nouvelle_carte', { n: notices.cartes.added }) : t('reglages.carte_a_mettre_a_jour', { n: notices.cartes.count })}</span>}
        actions={{
        cartes: (
          <>
            <WeeklyToggle api={api} kind="cartes" info={info} setInfo={setInfo} />
            <div className="flex flex-wrap justify-end gap-2 mt-3">
              <button onClick={() => setSheet('cards')} className="btn-secondary text-[13px] py-2 px-3"><RefreshCw className="w-4 h-4" /> {t('reglages.rechercher')}</button>
              <button onClick={importFolder} className="btn-ghost text-[13px] py-2 px-3"><FolderInput className="w-4 h-4" /> {t('reglages.importer_un_dossier')}</button>
              {notices.cartes && <button onClick={() => setSheet('cardsPending')} className="btn-primary text-[13px] py-2 px-3">{t('reglages.installer')} {notices.cartes.added ? `les ${notices.cartes.added}` : 'les corrections'}</button>}
            </div>
          </>
        ),
        traductions: (
          <>
            {notices.traductions && (
              <Banner tone="ok" className="mt-3" action={{ label: t('reglages.voir_et_installer'), onClick: () => setSheet('frPending') }}>
                {notices.traductions.count} {t('reglages.traduction')}{notices.traductions.count > 1 ? 's' : ''} {t('reglages.nouvelle')}{notices.traductions.count > 1 ? 's' : ''} {t('reglages.ou_modifiee')}{notices.traductions.count > 1 ? 's' : ''}.
              </Banner>
            )}
            <WeeklyToggle api={api} kind="traductions" info={info} setInfo={setInfo} />
            <div className="flex flex-wrap justify-end gap-2 mt-3">
              <button onClick={() => setSheet('fr')} className="btn-secondary text-[13px] py-2 px-3"><RefreshCw className="w-4 h-4" /> {t('collection.mettre_a_jour')}</button>
              <button onClick={() => setSheet('frImport')} className="btn-ghost text-[13px] py-2 px-3"><FileUp className="w-4 h-4" /> {t('reglages.importer_des_fichiers')}</button>
            </div>
          </>
        ),
        bannies: (
          <div className="flex flex-wrap justify-end gap-2 mt-3">
            {info.previous?.bannies && <button onClick={restoreBans} className="btn-ghost text-[13px] py-2 px-3 mr-auto"><RotateCcw className="w-4 h-4" /> {t('reglages.restaurer_la_liste_precedente_2')}</button>}
            <button onClick={() => setSheet('bans')} className="btn-secondary text-[13px] py-2 px-3"><RefreshCw className="w-4 h-4" /> {t('collection.mettre_a_jour')}</button>
            <button onClick={() => setSheet('bansManual')} className="btn-ghost text-[13px] py-2 px-3"><Pencil className="w-4 h-4" /> {t('reglages.modifier_a_la_main')}</button>
          </div>
        ),
        rulings: (
          <>
            {rulingsMsg && <p className="text-[13px] text-state-ok mt-2">{rulingsMsg}</p>}
            <div className="flex flex-wrap justify-end gap-2 mt-3">
              <button onClick={updateRulings} className="btn-secondary text-[13px] py-2 px-3"><RefreshCw className="w-4 h-4" /> {info.rulings ? t('collection.mettre_a_jour') : t('reglages.installer')}</button>
            </div>
          </>
        ),
      }} />
      <PricesCard />
      <BanUpdateSheet open={sheet === 'bans'} onClose={() => setSheet(null)} onManual={() => setSheet('bansManual')} />
      <BanEditSheet open={sheet === 'bansManual'} onClose={() => setSheet(null)} />
      <PacksRow info={info} />
      <CardsUpdateSheet open={sheet === 'cards' || sheet === 'cardsPending'} onClose={() => setSheet(null)}
        pageText={sheet === 'cardsPending' ? notices.cartes?.page : null}
        validators={sheet === 'cardsPending' ? notices.cartes?.validators : null} />
      <TranslationsSheet open={sheet === 'fr' || sheet === 'frImport' || sheet === 'frPending'} onClose={() => setSheet(null)}
        mode={sheet === 'frImport' ? 'import' : 'download'}
        files={sheet === 'frPending' ? notices.traductions?.files : null}
        validators={sheet === 'frPending' ? notices.traductions?.validators : null} />
    </div>
  );
}

function PhoneContent() {
  const [received, setReceived] = useState(null);
  useEffect(() => { getMeta('catalogReceivedAt').then(setReceived).catch(() => {}); }, []);
  const m = getMatcher();
  const ci = m.contentInfo || {};
  const cards = m.cards || [];
  const bl = getBanlist();
  const info = {
    cards: cards.length,
    namesFr: cards.filter(c => c.nameFr).length,
    textsFr: cards.filter(c => c.textFr).length,
    errata: cards.filter(c => c.errata?.length).length,
    lastSet: cards.at(-1)?.setName || null,
    base: { generatedAt: ci.generatedAt },
    banlist: { updatedAt: bl.updatedAt, formats: bl.formats },
    layers: ci.content || {},
    rulings: m.rulings ? { cards: m.rulings.cards.length, count: m.rulings.cards.reduce((k, e) => k + e.rulings.length, 0) } : null,
  };
  return (
    <div className="space-y-4">
      <Banner tone="info">{t('reglages.le_contenu_se_met_a_jour')}</Banner>
      {received && m.catalogInfo?.source === 'downloaded' && <p className="text-[13px] text-rift-400">{t('reglages.recu_du_pc_le')} {day(received)}.</p>}
      {m.catalogInfo?.ignored && <Banner tone="warn">{t('reglages.catalogue_du_pc_ignore')}{m.catalogInfo.ignored}{t('reglages.celui_de_l_appli_est_utilise')}</Banner>}
      <ContentCards info={info} />
      <PricesCard />
    </div>
  );
}

/** Réglages → Contenu. `title`: phone heading (the PC page has its own). */
/** Interrupteur « Notifier les nouvelles banlists et règles » (PLAN-actus.md § 6.10, activé par défaut). */
function ActusNotifyToggle() {
  const [on, setOn] = useState(() => getPrefs().actusNotify !== false);
  return (
    <SectionCard icon={BellRing} title={t('commun.actus')}>
      <Field label={t('reglages.notifier_les_nouvelles_banlists_et')}
        help={isDesktop
          ? t('reglages.pc_une_notification_a_chaque_nouvelle')
          : t('reglages.une_notification_quand_la_synchro_avec')}>
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setPrefs({ actusNotify: e.target.checked }); }} className="w-4 h-4 accent-[#c8aa6e]" />
      </Field>
    </SectionCard>
  );
}

export default function ContentSection({ title = false }) {
  return (
    <div className="space-y-3">
      {title && <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2"><Layers className="w-4 h-4 text-gold-400" /> {t('boites.contenu')}</h2>}
      {isDesktop ? <PcContent /> : <PhoneContent />}
      <ActusNotifyToggle />
    </div>
  );
}
