import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { usePrefs } from '../../lib/uiPrefs.js';
import { SECTIONS, DEV_SECTION, SectionContent, useSectionStatus, useSectionTone } from '../../components/settings/settingsSections.jsx';
import SettingsGrid, { filterSections } from '../../components/settings/SettingsGrid.jsx';
import { tx } from '../../lib/i18n.js';

/**
 * PC settings — « Hexagones » (maquette maquettes/parties/reglages.html, design 1) :
 * the nine sections as hexagons (5 per line) with their status line and their
 * pastille, search top right; the chosen section below, in a gold frame.
 */
export default function SettingsPage({ batchDefaults, onUpdateDefaults, initialSection = 'sync' }) {
  const status = useSectionStatus();
  const tone = useSectionTone();
  const [section, setSection] = useState(initialSection || 'sync');
  const [q, setQ] = useState('');
  const [prefs] = usePrefs();
  const sections = prefs.devMode ? [...SECTIONS, DEV_SECTION] : SECTIONS;
  const current = sections.find(s => s.id === section) || SECTIONS[0];
  const detailRef = useRef(null);

  // The detail comes into view when a section opens (direct link included)
  useEffect(() => { detailRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [section]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="flex-shrink-0 px-8 pt-7 pb-4 border-b border-gold-500/15 flex items-center gap-4">
        <h1 className="h-title text-[26px] leading-none">{tx('Réglages')}</h1>
        <span className="flex-1" />
        <div className="qbar" style={{ width: 300 }}>
          <Search aria-hidden="true" />
          <span className="sr-only">{tx('Chercher un réglage…')}</span>
          <input type="text" value={q} spellCheck={false} placeholder={tx('Chercher un réglage…')}
            aria-label={tx('Chercher un réglage…')}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const hit = filterSections(sections, status, q)[0];
                if (hit) setSection(hit.id);
              }
            }} />
        </div>
      </header>
      <div className="setp flex-1 min-h-0 overflow-y-auto">
        <nav className="hexgrid" aria-label={tx('Sections des réglages')} data-help="settings.grid">
          <SettingsGrid sections={sections} status={status} tone={tone} open={section} onOpen={setSection} query={q} />
        </nav>
        <div className="panel gold-frame detail" ref={detailRef}>
          <div className="secttl"><current.icon aria-hidden="true" /> {current.label}</div>
          <div className="secsub">{status[current.id]}</div>
          <SectionContent id={current.id} batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults} />
        </div>
      </div>
    </div>
  );
}
