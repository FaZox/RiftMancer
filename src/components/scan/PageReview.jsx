import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Loader2, Search } from 'lucide-react';

import DetectionCanvas from '../identify/DetectionCanvas.jsx';
import { PageNumber } from './PageSetup.jsx';
import { cardMatches } from '../../lib/boxes.js';
import { displayName } from '../../lib/cardLocale.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { handleImageError, thumbSrc } from '../../lib/nativeAssets.js';
import { isAcceptedDetection, resolveMatchCardData } from '../../lib/photoScan.js';
import { t } from '../../lib/i18n.js';
import '../../styles/scanner-page.css';

// vert : reconnue ou choisie à la main ; orange : à vérifier
const OK = { r: 127, g: 214, b: 164 };
const ASK = { r: 255, g: 184, b: 77 };
const isSure = (det) => !!det.activeCardId || isAcceptedDetection(det);
const colorOf = (det) => (isSure(det) ? OK : ASK);

/** Choisir la bonne carte : les trois plus proches en images, ou une recherche. */
function Fix({ det, onPick, onEmpty }) {
  const [query, setQuery] = useState('');
  const cards = useMemo(() => {
    const m = getMatcher();
    if (query.trim().length > 1) return m.cards.filter(c => cardMatches(c, query, displayName(c))).slice(0, 12);
    return (det.matchResult?.top3 || []).map(x => m.getCardData(x.id)).filter(Boolean);
  }, [query, det]);
  return (
    <div className="pv-fix">
      <label className="bl-find"><Search className="w-4 h-4" aria-hidden="true" />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('scanner.quelle_est_cette_carte')} aria-label={t('scanner.quelle_est_cette_carte')} spellCheck={false} />
      </label>
      <div className="pv-cards">
        {cards.map(c => (
          <button key={c.id} type="button" onClick={() => onPick(c.id)} title={displayName(c)}>
            <img src={thumbSrc(c.id)} alt="" onError={e => handleImageError(e, c.id)} /><span>{displayName(c)}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn-ghost" onClick={onEmpty}>{t('scanner.ne_pas_ajouter_cette_carte')}</button>
    </div>
  );
}

/**
 * Vérifier la page prise en photo, puis la ranger : la photo à gauche, les cartes case par
 * case à droite. Une carte douteuse se corrige en images avant de ranger.
 *   box, binder ({ page, setPage, already }) : classeur choisi (null : ajout simple)
 *   onNext : ranger puis page suivante ; onDone : ranger et finir ; onRetake.
 */
export default function PageReview({ photo, box, binder, expected, onNext, onDone, onRetake }) {
  const { detections, isProcessing, uploadedImage, checkedIndices, selectedDetection, setSelectedDetection } = photo;
  const [removed, setRemoved] = useState(() => new Set());
  useEffect(() => { setRemoved(new Set()); }, [uploadedImage]);
  const doubts = detections.filter((d, i) => !isSure(d) && !removed.has(i)).length;
  const n = checkedIndices.size;
  const empty = expected ? expected.rows * expected.cols - new Set(detections.map(d => d.slot)).size : 0;
  const drop = (i) => { setRemoved(s => new Set(s).add(i)); if (checkedIndices.has(i)) photo.toggleCheck(i); setSelectedDetection(null); };
  const pick = (i, id) => {
    photo.handleMatchChange(i, id);
    if (!checkedIndices.has(i)) photo.toggleCheck(i);
    setRemoved(s => { const x = new Set(s); x.delete(i); return x; });
    setSelectedDetection(null);
  };
  const title = box ? (binder ? t('scanner.page_de_classeur', { n: binder.page, name: box.name }) : box.name) : t('scanner.page_prise');

  return (
    <div className="pv">
      <div className="pv-photo">
        {uploadedImage && <DetectionCanvas image={uploadedImage} detections={detections} selectedIndex={selectedDetection} onSelectDetection={setSelectedDetection} onCornersChange={photo.handleCornersChange} colorOf={colorOf} />}
        {isProcessing && <p className="pv-busy" role="status"><Loader2 className="w-5 h-5 animate-spin" /> {t('scanner.detection_des_cartes_2')}</p>}
      </div>
      <div className="pv-side">
        <header>
          <div>
            <h2>{title}</h2>
            {!isProcessing && <p>{detections.length ? `${t('scanner.cartes_trouvees', { n: detections.length })}${doubts ? `, ${t('scanner.a_verifier', { n: doubts })}` : ''}` : t('scanner.aucune_carte_detectee_dans_cette_image')}</p>}
          </div>
          <button type="button" className="btn-secondary" onClick={onRetake}><Camera className="w-4 h-4" /> {t('scanner.reprendre_la_photo')}</button>
        </header>
        <ol>
          {detections.map((det, i) => {
            const card = resolveMatchCardData(det);
            const shown = card && getMatcher().getCardData(card.id);
            const out = removed.has(i) || (isSure(det) && !checkedIndices.has(i));
            const name = shown ? displayName(shown) : t('scanner.carte_inconnue');
            const open = selectedDetection === i;
            return (
              <li key={det.slot ?? i} className={`${isSure(det) ? 'sure' : 'ask'} ${out ? 'out' : ''} ${open ? 'open' : ''}`}>
                <button type="button" className="pv-row" aria-expanded={open} onClick={() => setSelectedDetection(open ? null : i)}>
                  <i>{det.slot ?? i + 1}</i>
                  {card ? <img src={thumbSrc(card.id)} alt="" onError={e => handleImageError(e, card.id)} /> : <span />}
                  <b>{name}</b>
                  <em>{out ? t('scanner.pas_ajoutee') : isSure(det) ? t('scanner.bien_reconnue') : t('scanner.incertaine')}</em>
                  <u>{t('scanner.corriger')}</u>
                </button>
                {open && <Fix det={det} onPick={id => pick(i, id)} onEmpty={() => drop(i)} />}
              </li>
            );
          })}
        </ol>
        {!isProcessing && empty > 0 && detections.length > 0 && <p className="pv-note">{t('scanner.cases_vides', { n: empty })}</p>}
        <footer>
          {binder && <PageNumber binder={binder} />}
          {doubts > 0 && <p className="pv-note warn">{t('scanner.verifie_les_cartes_orange')}</p>}
          <div>
            <button type="button" className="btn-secondary" disabled={isProcessing || !n || doubts > 0} onClick={onDone}>{box ? t('scanner.ranger_et_finir') : t('scanner.ajouter_et_finir')}</button>
            <button type="button" className="btn-primary" disabled={isProcessing || !n || doubts > 0} onClick={onNext}>{binder ? t('scanner.ranger_puis_page', { n: binder.page + 1 }) : t('scanner.ajouter_puis_page_suivante')}</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
