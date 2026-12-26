import React, { useState } from 'react';
import { Download, Package, Settings } from 'lucide-react';
import CardsUpdateSheet from '../settings/CardsUpdate.jsx';
import TranslationsSheet from '../settings/TranslationsUpdate.jsx';
import { PackSheet } from '../settings/PackUpdate.jsx';
import { useCardCount } from './NoCards.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { isDesktop } from '../../lib/collectionDB.js';
import { t, getLang } from '../../lib/i18n.js';

/**
 * Premier lancement de la version Public (lot L3) : le catalogue des cartes est absent. Un écran plein
 * explique pourquoi (droits de Riot Games) et propose de télécharger les cartes ou d'importer un pack
 * (.rbpack). Rien d'autre n'est accessible tant que le catalogue manque, sauf Réglages.
 */
export default function ContentOnboarding({ page, onSettings }) {
  const cards = useCardCount();
  const [sheet, setSheet] = useState(null); // 'cards' | 'fr' | 'pack'
  if (!isDesktop || (cards > 0 && !sheet) || page === 'settings') return null;
  const closeCards = () => {
    const m = getMatcher();
    setSheet(m.cards.length && getLang() === 'fr' && !m.cards.some(c => c.nameFr) ? 'fr' : null);
  };
  return (
    <div className="fixed inset-0 z-40 bg-rift-900 flex items-center justify-center p-6" role="dialog" aria-label={t('reglages.recuperez_les_cartes')}>
      {cards === 0 && (
        <div className="max-w-[560px] space-y-4">
          <h1 className="font-display text-2xl font-bold text-gold-400">{t('reglages.recuperez_les_cartes')}</h1>
          <p className="text-[15px] text-rift-200">{t('reglages.les_images_et_les_textes_des')}</p>
          <p className="text-[15px] text-rift-200">{t('reglages.telechargez_les_depuis_la_galerie')}</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setSheet('cards')} className="btn-primary text-[14px] py-2 px-3"><Download className="w-4 h-4" /> {t('reglages.telecharger_les_cartes')}</button>
            <button onClick={() => setSheet('pack')} className="btn-secondary text-[14px] py-2 px-3"><Package className="w-4 h-4" /> {t('reglages.importer_un_pack')}</button>
            <button onClick={onSettings} className="btn-ghost text-[14px] py-2 px-3"><Settings className="w-4 h-4" /> {t('nav.reglages')}</button>
          </div>
        </div>
      )}
      <CardsUpdateSheet open={sheet === 'cards'} onClose={closeCards} />
      <TranslationsSheet open={sheet === 'fr'} onClose={() => setSheet(null)} mode="download" />
      <PackSheet open={sheet === 'pack'} onClose={() => setSheet(null)} />
    </div>
  );
}
