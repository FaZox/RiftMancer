import React, { useState } from 'react';
import { Search, ArrowLeft } from 'lucide-react';
import { usePrefs } from '../../lib/uiPrefs.js';
import { useBackHandler } from '../../lib/backButton.js';
import { SECTIONS, DEV_SECTION, SectionContent, useSectionStatus, useSectionTone } from './settingsSections.jsx';
import SettingsGrid, { filterSections } from './SettingsGrid.jsx';
import { t } from '../../lib/i18n.js';

/**
 * Phone settings — « Hexagones » (maquette maquettes/parties/mobile.html, R1 / R2) :
 * in « Plus › Réglages », the sections as hexagons on 3 columns with their status
 * line and pastille, plus a search; touching one opens the section on its own page
 * (‹ to come back, Android back button too).
 */
export default function SettingsTab({ batchDefaults, onUpdateDefaults, hideTitle, onClose, initialOpen = null }) {
  const [prefs] = usePrefs();
  const [open, setOpen] = useState(initialOpen);
  useBackHandler(!!open, () => setOpen(null));
  const status = useSectionStatus();
  const tone = useSectionTone();
  const sections = prefs.devMode ? [...SECTIONS, DEV_SECTION] : SECTIONS;
  const [q, setQ] = useState('');
  const current = sections.find(s => s.id === open);

  if (current) {
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="mh flex-shrink-0">
          <button type="button" className="bk" onClick={() => setOpen(null)} aria-label={t('reglages.retour_aux_reglages')}><ArrowLeft className="w-5 h-5" /></button>
          <h2 className="h-title" style={{ fontSize: 20 }}>{t('nav.reglages')}</h2>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="sechead">
            <span className="h"><span className="hin"><current.icon aria-hidden="true" /></span></span>
            <div>
              <b>{current.label}</b>
              <small className={tone[current.id] || ''}>{status[current.id]}</small>
            </div>
          </div>
          <div className="secbody">
            <SectionContent id={current.id} batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults} />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {!hideTitle && (
        <div className="mh flex-shrink-0">
          {onClose && <button type="button" className="bk" onClick={onClose} aria-label={t('collection.retour')}><ArrowLeft className="w-5 h-5" /></button>}
          <h2 className="h-title" style={{ fontSize: 20 }}>{t('nav.reglages')}</h2>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="searchm">
          <Search aria-hidden="true" />
          <span className="sr-only">{t('reglages.chercher_un_reglage')}</span>
          <input type="text" value={q} spellCheck={false} placeholder={t('reglages.chercher_un_reglage')}
            aria-label={t('reglages.chercher_un_reglage')}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { const hit = filterSections(sections, status, q)[0]; if (hit) setOpen(hit.id); } }}
            className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-rift-100 placeholder:text-rift-500" />
        </div>
        <nav aria-label={t('reglages.sections_des_reglages')} className="hexg">
          <SettingsGrid sections={sections} status={status} tone={tone} open={null} onOpen={setOpen} query={q} />
        </nav>
        <p className="setnote">
          {t('reglages.pastille_verte_tout_va_bien_orange')}
          {' '}{t('reglages.developpeur_appui_long_sur_a_propos')}
        </p>
      </div>
    </div>
  );
}
