/**
 * Vue « Session » du scanner (maquette scanner.html #d3 PC, mobile.html S3) :
 * la dernière carte scannée se pose en grand sur une pile (les 2 précédentes
 * en dessous, inclinées, assombries), nom en Cinzel + extension · numéro · prix
 * + « tu en as n » / « nouvelle ! », actions rapides, compteurs de session
 * (cartes, valeur ajoutée, justes du 1er coup), bande des cartes de la session
 * et pied « Terminer et ajouter (n) ». Activée d'office avec « Mains libres ».
 * Données : la liste « À ajouter » (pendingCards) + les stats du scanner.
 */
import React, { useEffect, useRef, useState } from 'react';

import { Volume2, VolumeX, Search, AlertTriangle, Sparkles } from 'lucide-react';

import CardImage from '../common/CardImage.jsx';

import CardPicker from '../organize/CardPicker.jsx';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

import { DOMAIN_COLORS, LANGUAGES } from '../../data/sampleCards.js';

import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { getScanStats } from '../../lib/scanStats.js';

import { euro, unitPrice, usePrices } from '../../lib/prices.js';

import { tx } from '../../lib/i18n.js';

export default function ScanSession({
  pendingCards, onUpdatePending, onConfirmAll, batchDefaults, onUpdateDefaults, org, owned,
  autoScanEnabled, onToggleAutoScan, handsFree, scanSounds, onToggleSounds,
  onSnapScan, onManualAdd, onZoom, camera,
}) {
  const [searching, setSearching] = useState(false);
  const prices = usePrices();
  const [stats, setStats] = useState(getScanStats);
  useEffect(() => {
    const t = setInterval(() => setStats(getScanStats()), 1000);
    return () => clearInterval(t);
  }, []);

  // La dernière carte de la liste = la dernière scannée ; la pile montre les 3 dernières
  const last = pendingCards[pendingCards.length - 1];
  const stack = pendingCards.slice(-3);
  const lastKey = last ? `${last.cardData.id}-${last.scanTimestamp}` : 'none';

  const s = stats.session;
  const newCards = pendingCards.filter(c => !(owned.get(c.cardData.id)?.quantity > 0)).length;

  // Petite vignette caméra en haut à droite (PC) : même flux que la caméra principale
  const miniRef = useRef(null);
  useEffect(() => {
    const main = camera?.videoRef?.current;
    const mini = miniRef.current;
    if (!main || !mini) return undefined;
    mini.srcObject = main.srcObject;
    return () => { mini.srcObject = null; };
  }, [camera?.videoRef, camera?.isActive, lastKey]);

  const lang = displayLanguage(batchDefaults.language);
  const setLast = (patch) => { if (last) onUpdatePending(pendingCards.length - 1, patch); };

  const placeOptions = [
    { value: '', label: tx('Aucun emplacement') },
    ...(org?.boxes.items || []).map(b => ({ value: `box:${b.id}`, label: b.name })),
    ...(org?.decks.items || []).map(d => ({ value: `deck:${d.id}`, label: d.name })),
  ];

  const dc = last ? (DOMAIN_COLORS[last.cardData.domain]?.hex || '#e8c973') : '#e8c973';
  const price = last ? euro(unitPrice(prices, last.cardData.id, !!last.foil)) : null;
  const ownedN = last ? (owned.get(last.cardData.id)?.quantity || 0) : 0;

  return (
    <div className="pile">
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="stage" style={{ '--dc': dc }}>
          {camera?.isActive && (
            <video ref={miniRef} playsInline muted autoPlay
              aria-hidden="true"
              style={{ position: 'absolute', top: 12, right: 12, width: 96, aspectRatio: '3/4', objectFit: 'cover', border: '1px solid #c8a84e55', zIndex: 6, background: '#000' }} />
          )}
          {last ? (
            <>
              <div className="stack" key={lastKey}>
                {stack.map((c, i) => (
                  <div className="c" key={`${c.cardData.id}-${c.scanTimestamp}-${i}`}><CardImage cardData={c.cardData} /></div>
                ))}
              </div>
              <div className="nm">
                <b>{getLocalizedName(last.cardData, lang)}</b>
                <small>
                  {last.cardData.setName} · {last.cardData.collectorNumber} · {price}
                  {' · '}
                  {ownedN > 0 ? tx('tu en as {n}', { n: ownedN }) : <span className="up">{tx('nouvelle !')}</span>}
                </small>
              </div>
              <div className="acts">
                <button className="btn" onClick={() => setSearching(true)}>
                  <AlertTriangle className="w-4 h-4" /> {tx('Pas la bonne carte')}
                </button>
                <button className={`btn ${last.foil ? 'on' : ''}`} style={last.foil ? { borderColor: 'var(--g4)', color: 'var(--g4)' } : undefined} onClick={() => setLast({ foil: !last.foil })} aria-pressed={!!last.foil}>
                  <Sparkles className="w-4 h-4" /> ✦ {tx('Foil')}
                </button>
                <span className="lng" style={{ gap: 4 }}>
                  {LANGUAGES.map(l => (
                    <button key={l.value} className={last.language === l.value ? 'on' : ''} style={{ width: 40, height: 44, fontSize: 12 }} onClick={() => setLast({ language: l.value })}>{l.short}</button>
                  ))}
                </span>
                {!handsFree?.enabled && (
                  <button className="btn p" onClick={onSnapScan}><Search className="w-4 h-4" /> {tx('Scanner la suivante')} ▶</button>
                )}
              </div>
            </>
          ) : (
            <p style={{ color: 'var(--r5)', fontSize: 14, textAlign: 'center', padding: '0 24px' }}>
              {tx('Scannez une carte : elle se pose ici, en grand, sur la pile.')}
            </p>
          )}
        </div>
        <div className="strip">
          {[...pendingCards].reverse().map((c, i) => (
            <img key={`${c.cardData.id}-${c.scanTimestamp}-${i}`} src={thumbSrc(c.cardData.id)} alt="" title={c.cardData.name}
              onError={(e) => handleImageError(e, c.cardData.id)}
              onClick={() => onZoom?.(c.cardData.id)} />
          ))}
        </div>
      </div>

      <aside className="sside">
        <div>
          <div className="cap">{tx('Langue des cartes')}</div>
          <div className="lng">
            {LANGUAGES.map(l => (
              <button key={l.value} className={batchDefaults.language === l.value ? 'on' : ''}
                onClick={() => onUpdateDefaults({ ...batchDefaults, language: l.value })}>{l.short}</button>
            ))}
          </div>
        </div>
        <div className="optrow"><span>{tx('Scan automatique')}</span><button className={`tg ${autoScanEnabled ? 'on' : ''}`} onClick={onToggleAutoScan} aria-label={tx('Scan automatique')} aria-pressed={autoScanEnabled} /></div>
        {handsFree && (
          <div className="optrow"><span>{tx('Mains libres (la carte suivante se scanne seule)')}</span><button className={`tg ${handsFree.enabled ? 'on' : ''}`} onClick={handsFree.toggle} aria-label={tx('Mains libres')} aria-pressed={handsFree.enabled} /></div>
        )}
        <div className="optrow"><span>{tx('Sons du scan')}</span><button className={`tg ${scanSounds ? 'on' : ''}`} onClick={onToggleSounds} aria-label={tx('Sons du scan')} aria-pressed={scanSounds}>{scanSounds ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}</button></div>
        <div>
          <div className="cap">{tx('Ranger les cartes scannées dans')}</div>
          <select className="sel" style={{ width: '100%' }} value={batchDefaults.target || ''} onChange={e => onUpdateDefaults({ ...batchDefaults, target: e.target.value })}>
            {placeOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="panel">
          <div className="cap" style={{ marginBottom: 6 }}>{tx('Session')}</div>
          <div style={{ fontSize: 13, color: 'var(--r4)', lineHeight: 1.7 }}>
            {pendingCards.length} {tx('reconnues')} · {s.corrected} {tx('corrigées')} · {s.undone} {tx('annulées')}<br />
            {tx('dont')} <b className="up">{newCards} {tx('nouvelles cartes')}</b>
          </div>
        </div>
        <button className="btn p" style={{ justifyContent: 'center', height: 44 }} onClick={onConfirmAll} disabled={!pendingCards.length}>
          {tx('Terminer et ajouter ({n})', { n: pendingCards.reduce((n, c) => n + c.quantity, 0) })}
        </button>
        <button className="btn sm" style={{ justifyContent: 'center' }} onClick={onManualAdd}>{tx('Ajouter une carte à la main')}</button>
      </aside>
      {searching && last && (
        <CardPicker
          title={tx('Quelle est la bonne carte ?')}
          initialQuery={last.cardData.name}
          ownedByCard={new Map()}
          onPick={(c) => { setSearching(false); onUpdatePending(pendingCards.length - 1, { cardData: c, similarity: 1 }); }}
          onClose={() => setSearching(false)}
        />
      )}
    </div>
  );
}
