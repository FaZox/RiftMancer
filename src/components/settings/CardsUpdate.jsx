import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, RefreshCw } from 'lucide-react';
import Sheet from '../common/Sheet.jsx';
import Banner from '../common/Banner.jsx';
import DiffList from '../common/DiffList.jsx';
import { Stepper, ProgressRow } from '../common/Progress.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { startRecognition } from '../../lib/recognition.js';
import { GALLERY_URL, galleryText } from '../../lib/galleryCards.js';
import { RIFTHUNT_CARDS_URL, RIFTHUNT_SITE, cardSourceChanges } from '../../lib/rifthunt.js';
import { cardImages, cardFeatures, checkParity, paritySample, commonFingerprint } from '../../lib/cardPipeline.js';
import { computeGroups, groupPatches, COMMON_BOTTOM } from '../../lib/artGroups.js';
import { clearNotice } from '../../lib/contentNotices.js';
import { t } from '../../lib/i18n.js';
import { writeNewCards } from '../../lib/news.js';   // PLAN-actus.md § 7.2 (rf_new_cards)
import { frenchFromPrints } from '../../lib/prints.js';

/**
 * « Rechercher de nouvelles cartes » (lot 4.2) in the B.6.2 flow. Nothing is
 * written before « Installer »; the parity of the fingerprints and AI
 * signatures is checked first, or nothing is installed.
 */
const STEPS = ['Recherche', t('reglages.resume'), 'Installation', t('echanges.termine')];
const FIELD_FR = {
  name: 'nom', nameEn: 'nom complet', number: t('cartes.numero_2'), code: 'code', set: 'extension', setName: 'extension',
  domains: 'domaines', rarity: t('reglages.rarete'), type: 'type', superTypes: 'type', energy: t('cartes.energie_2'), might: 'puissance',
  tags: t('reglages.etiquettes'), illustrator: 'illustrateur', text: 'texte', orientation: 'orientation',
};

async function aiEngine() {
  const m = getMatcher();
  if (m.ai.state !== 'ready') await startRecognition();
  if (m.ai.state !== 'ready' || !m.ai.engine) {
    throw new Error(t('reglages.le_moteur_ia_est_necessaire_pour'));
  }
  return m.ai.engine;
}
const imageOf = async (id) => {
  const r = await fetch(`/cards/${id}.webp`);
  if (!r.ok) throw new Error(t('reglages.image_de_introuvable', { id }));
  return new Uint8Array(await r.arrayBuffer());
};

export default function CardsUpdateSheet({ open, onClose, pageText = null, validators = null }) {
  const api = window.riftboundDesktop;
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState(null); // { label, done, total }
  const [skippedNames, setSkipped] = useState([]);

  const analyse = useCallback((text) => {
    const r = cardSourceChanges(text, getMatcher().cards);
    setResult(r);
    setStep(1);
  }, []);

  const search = useCallback(async () => {
    setStep(0); setError(null); setResult(null);
    try {
      // rifthunt first (all printings, structured data), Riot's gallery when it does not answer
      const rh = await api.content.fetch(RIFTHUNT_CARDS_URL);
      if (rh.ok) {
        try { analyse(rh.text); return; } catch (err) { console.warn('[cards] rifthunt unreadable, Riot gallery used:', err); }
      }
      const page = await api.content.fetch(GALLERY_URL);
      if (!page.ok) { setError({ text: page.message, reason: page.reason }); return; }
      analyse(page.text);
    } catch (err) {
      setError({ text: err.message, reason: 'unreadable' });
    }
  }, [api, analyse]);

  useEffect(() => {
    if (!open) return;
    if (pageText) {
      setStep(0); setError(null);
      try { analyse(pageText); } catch (err) { setError({ text: err.message, reason: 'unreadable' }); }
    } else search();
  }, [open, pageText, search, analyse]);

  const install = async () => {
    setStep(2); setError(null);
    try {
      const m = getMatcher();
      const cards = [], files = {}, skipped = [];
      if (result.added.length) {
        const engine = await aiEngine();
        // 1. Parity on 50 cards of the shipped catalog: or nothing is installed.
        // (First launch without cards, NoCards.jsx: no card to compare with.)
        const sample = paritySample(m.cards);
        setProgress({ label: t('reglages.verification_des_empreintes'), done: 0, total: sample.length });
        const parity = sample.length ? await checkParity(sample, async (c) => cardFeatures(await imageOf(c.id), c.artBottom ?? 0.55, engine),
          (done, total) => setProgress({ label: t('reglages.verification_des_empreintes'), done, total })) : { ok: true };
        if (!parity.ok) throw new Error(t('reglages.les_empreintes_recalculees_ne_sont_pas', { length: parity.failures.length, cards: parity.cards }));
        // 2. Images, thumbnails, fingerprints, AI signatures of the new cards.
        for (let i = 0; i < result.added.length; i++) {
          const { card, imageUrl } = result.added[i];
          setProgress({ label: t('reglages.nouvelles_cartes'), done: i, total: result.added.length });
          const img = imageUrl ? await api.content.fetchImage(imageUrl) : { ok: false, message: t('reglages.image_introuvable') };
          // one picture missing does not stop the others (it will be proposed again next time)
          if (!img.ok) { skipped.push(`${card.name} : ${img.message}`); continue; }
          const { card: webp, thumb } = await cardImages(img.bytes);
          const feats = await cardFeatures(webp, card.artBottom, engine);
          cards.push({ ...card, ...feats });
          files[`cards/${card.id}.webp`] = webp;
          files[`cards/thumbs/${card.id}.webp`] = thumb;
        }
      }
      // 3. Reprint groups with the new cards.
      const patches = new Map(result.changed.map(({ card, fields }) => [card.id, Object.fromEntries([['id', card.id], ...fields.map(k => [k, card[k] ?? null])])]));
      // Prints of one card (rifthunt): written with the changes, not listed
      for (const l of result.links || []) patches.set(l.id, { ...patches.get(l.id), ...l });
      if (result.added.length && !cards.length && skipped.length) throw new Error(t('reglages.aucune_image_n_a_pu_etre', { first: skipped[0] }));
      if (cards.length) {
        const all = [...m.cards.filter(c => !result.manualOfficial.includes(c.id) && !cards.some(n => n.id === c.id)), ...cards];
        const newBytes = new Map(cards.map(c => [c.id, files[`cards/${c.id}.webp`]]));
        const common = [];
        for (let i = 0; i < all.length; i++) {
          if (i % 25 === 0) setProgress({ label: t('reglages.groupes_de_reeditions'), done: i, total: all.length });
          const id = all[i].id;
          try { common.push(await commonFingerprint(newBytes.get(id) || await imageOf(id), COMMON_BOTTOM)); } catch { common.push(null); }
        }
        const groups = computeGroups(all, common);
        for (const p of groupPatches(all, groups)) {
          const fresh = cards.find(c => c.id === p.id);
          if (fresh) { if (p.artGroup) fresh.artGroup = p.artGroup; else delete fresh.artGroup; } else patches.set(p.id, { ...patches.get(p.id), id: p.id, artGroup: p.artGroup });
        }
      }
      setProgress({ label: t('reglages.enregistrement'), done: 0, total: null });
      // French of another printing of the same card, at once (riftboundfr.fr does not list promos)
      const withFrench = frenchFromPrints(cards, m.cards, result.links || []);
      cards.splice(0, cards.length, ...withFrench);
      await api.content.installCards({
        createdAt: new Date().toISOString(),
        source: result.source === 'rifthunt' ? { label: 'rifthunt.com', url: RIFTHUNT_SITE } : { label: 'galerie officielle Riot', url: GALLERY_URL },
        count: cards.length + patches.size,
        data: { cards, patches: [...patches.values()], removed: result.manualOfficial },
      }, files);
      writeNewCards(result.added.map(a => a.card.id));   // § 7.2 : cartes INSTALLÉES (pour « Pour toi »)
      if (validators) await api.content.saveValidators('cartes', validators);
      clearNotice('cartes');
      setSkipped(skipped);
      setStep(3);
    } catch (err) {
      setStep(1);
      setError({ text: err.message, reason: 'install' });
    } finally {
      setProgress(null);
    }
  };

  const items = useMemo(() => {
    if (!result) return [];
    return [
      ...result.added.map(({ card }) => ({ op: '+', label: card.nameEn || card.name, detail: card.setName || card.set })),
      ...result.changed.map(({ card, fields }) => ({ op: '~', label: card.nameEn || card.name, cardId: card.id, detail: [...new Set(fields.map(f => FIELD_FR[f] || f))].join(', ') })),
      ...result.manualOfficial.map(id => ({ op: '-', label: id, detail: t('reglages.ajout_manuel_remplace_par_la_carte') })),
    ];
  }, [result]);
  const nothing = result && !items.length && !result.links?.length;

  return (
    <Sheet open={open} onClose={step === 2 ? undefined : onClose} title={t('nav.cartes')}>
      <div className="space-y-4">
        <Stepper steps={STEPS} current={step} />
        {step === 0 && !error && <ProgressRow done={0} total={null} unit={t('reglages.lecture_de_la_liste_des_cartes')} />}
        {error && (
          <Banner tone="bad">
            {error.text}
            <span className="flex flex-wrap gap-2 mt-2">
              {error.reason === 'offline' && <button onClick={search} className="btn-secondary text-[13px] py-1.5 px-3"><RefreshCw className="w-4 h-4" /> {t('scanner.reessayer')}</button>}
              {['refused', 'unavailable', 'http'].includes(error.reason) && <a href={GALLERY_URL} target="_blank" rel="noreferrer" className="btn-secondary text-[13px] py-1.5 px-3"><ExternalLink className="w-4 h-4" /> {t('reglages.ouvrir_dans_mon_navigateur')}</a>}
            </span>
          </Banner>
        )}
        {step === 1 && result && (
          <>
            <p className="text-[15px] text-rift-100">{galleryText(result)}</p>
            <p className="text-[13px] text-rift-400">{result.source === 'rifthunt' ? t('reglages.source_rifthunt_com_donnees_de_riot') : t('reglages.source_galerie_officielle_riot')}</p>
            {result.links?.length > 0 && <p className="text-[13px] text-rift-400">{t('reglages.carte_reliee_a_ses_autres_impressions', { n: result.links.length })}</p>}
            {items.length > 0 && <DiffList items={items} />}
            {result.added.length > 0 && (
              <p className="text-[13px] text-rift-400">
                {t('reglages.leurs_prix_arrivent_a_la_prochaine')} {result.added.length} {t('reglages.image')}{result.added.length > 1 ? 's' : ''} {t('reglages.quelques_minutes')}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={onClose} className="btn-ghost text-[14px] py-2 px-4">{nothing ? t('collection.fermer') : t('collection.annuler')}</button>
              {!nothing && <button onClick={install} className="btn-primary text-[14px] py-2 px-4">{t('reglages.installer')}</button>}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <ProgressRow done={progress?.done ?? 0} total={progress?.total ?? null} unit={progress?.label || t('reglages.installation')} />
            <p className="text-[13px] text-rift-400">{t('reglages.ne_fermez_pas_l_appli')}</p>
          </>
        )}
        {step === 3 && (
          <div className="text-center py-4 space-y-3">
            <span className="hex-cut inline-flex w-14 h-14 items-center justify-center bg-gold-400/15 text-gold-400"><CheckCircle2 size={28} /></span>
            <p className="text-[15px] text-rift-100">{galleryText(result)}</p>
            {skippedNames.length > 0 && <p className="text-[13px] text-state-warn">{t('reglages.image_n_a_pas_pu_etre', { n: skippedNames.length })}</p>}
            <p className="text-[13px] text-rift-400">{t('reglages.le_telephone_recevra_ces_changements_a')}</p>
            <button onClick={onClose} className="btn-primary text-[14px] py-2 px-4">{t('collection.fermer')}</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
