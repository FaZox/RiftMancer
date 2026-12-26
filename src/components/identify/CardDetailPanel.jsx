import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, CheckSquare, Square } from 'lucide-react';
import { DOMAIN_COLORS, RARITY_STYLES, isFoilOnly } from '../../data/sampleCards.js';
import { getCardImageUrl, getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, getLocalizedText, DEFAULT_LANGUAGE } from '../../lib/cardLocale.js';
import { t } from '../../lib/i18n.js';
import CardFacts from './detail/CardFacts.jsx';
import MatchPicker from './detail/MatchPicker.jsx';
import AddControls from './detail/AddControls.jsx';

/**
 * Build a card data object directly from the match entry.
 * The match entry now contains all card metadata from the JSON.
 */
function resolveCardData(activeMatch) {
  if (!activeMatch) return null;

  return {
    id: activeMatch.id,
    name: activeMatch.name,
    collectorNumber: activeMatch.collectorNumber || String(activeMatch.number || ''),
    code: activeMatch.code,
    set: activeMatch.set,
    setName: activeMatch.setName,
    domain: activeMatch.domain,
    domains: activeMatch.domains,
    rarity: activeMatch.rarity,
    type: activeMatch.type,
    energy: activeMatch.energy,
    might: activeMatch.might,
    tags: activeMatch.tags,
    illustrator: activeMatch.illustrator,
    text: activeMatch.text,
  };
}

export default function CardDetailPanel({
  detection,
  index,
  onAddToScanner,
  isChecked,
  onToggleCheck,
  onMatchChange,
  color,
  isSelected,
  onSelect,
  onRemove,
  quantity,
  language = DEFAULT_LANGUAGE,
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Auto-expand when selected from canvas click
  useEffect(() => {
    if (isSelected) setIsExpanded(true); // no-op when already expanded
  }, [isSelected]);
  const [cropSrc, setCropSrc] = useState(null);
  const [selectedMatchIdx, setSelectedMatchIdx] = useState(0);
  const [localQuantity, setLocalQuantity] = useState(1);
  const [localFoil, setLocalFoil] = useState(false);
  const [localPromo, setLocalPromo] = useState(false);
  const [localLanguage, setLocalLanguage] = useState(language);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [manualCard, setManualCard] = useState(null);
  const searchInputRef = useRef(null);

  const matchResult = detection.matchResult;
  const hasMatch = !!matchResult?.card && matchResult.recognized !== false;
  const top3 = matchResult?.top3 || [];

  // The active match is the one selected by the user, or a manually searched card
  const activeMatch = manualCard || top3[selectedMatchIdx] || top3[0];
  const similarity = activeMatch ? activeMatch.similarity : 0;
  const activeCardId = activeMatch?.id;
  // Matcher's verdict (score + margin) for its own best guess; a card picked by the user is sure.
  const level = manualCard ? 'sure' : (activeMatch === top3[0] ? (matchResult?.level || null) : null);
  const tone = level === 'uncertain' ? 'red' : level === 'sure' || similarity >= 0.9 ? 'green' : similarity >= 0.6 ? 'yellow' : 'red';

  // Convert cropCanvas to data URL
  useEffect(() => {
    if (detection.cropCanvas) {
      setCropSrc(detection.cropCanvas.toDataURL('image/jpeg', 0.85));
    }
  }, [detection.cropCanvas]);

  // Notify parent when selected match changes (the parent passes a new function
  // on every render: read it from a ref, or the effect would run each render).
  const onMatchChangeRef = useRef(onMatchChange);
  onMatchChangeRef.current = onMatchChange;
  useEffect(() => {
    if (activeCardId && onMatchChangeRef.current) {
      onMatchChangeRef.current(index, activeCardId);
    }
  }, [activeCardId, index]);

  // Follow the scan-language toggle until the user overrides it on this card
  useEffect(() => {
    setLocalLanguage(language);
  }, [language]);

  // Resolve card data directly from match entry (contains all metadata)
  const cardData = resolveCardData(activeMatch);
  const displayName = cardData ? getLocalizedName(cardData, localLanguage) : null;
  const displayText = cardData ? getLocalizedText(cardData, localLanguage) : null;
  const foilOnly = cardData ? isFoilOnly(cardData) : false;

  // Reset foil and promo state when active match changes (cardData is rebuilt
  // on every render: the effect only follows the card id).
  const cardDataRef = useRef(cardData);
  cardDataRef.current = cardData;
  useEffect(() => {
    if (cardDataRef.current) {
      setLocalFoil(isFoilOnly(cardDataRef.current));
      setLocalPromo(false);
    }
  }, [activeCardId]);

  // Get local card image URL from card ID
  const originalImageUrl = activeMatch?.id ? getCardImageUrl(activeMatch.id) : null;

  const domainStyle = cardData?.domain ? (DOMAIN_COLORS[cardData.domain] || DOMAIN_COLORS.colorless) : null;
  const rarityStyle = cardData?.rarity ? (RARITY_STYLES[cardData.rarity] || RARITY_STYLES.common) : null;

  const confidenceColor = tone === 'green' ? 'text-green-400 bg-green-400/10'
    : tone === 'yellow' ? 'text-yellow-400 bg-yellow-400/10'
    : 'text-red-400 bg-red-400/10';

  const handleSelectMatch = (matchIdx) => {
    setManualCard(null);
    setSelectedMatchIdx(matchIdx);
  };

  const handleSearchSelect = (card) => {
    setManualCard(card);
    setSearchOpen(false);
    setSearchQuery('');
  };

  // Compute search results (filter all cards by English or French name)
  const normalizedQuery = searchQuery.toLowerCase();
  const searchResults = searchOpen && searchQuery.length >= 2
    ? getMatcher().cards
        .filter(c => c.name.toLowerCase().includes(normalizedQuery)
          || (c.nameFr || '').toLowerCase().includes(normalizedQuery))
        .slice(0, 8)
    : [];

  // Auto-focus search input when opened and scroll into view
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
      // Small delay to let the mobile keyboard appear, then scroll
      setTimeout(() => {
        searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
    }
  }, [searchOpen]);

  // Build color style from prop
  const colorStyle = color
    ? { backgroundColor: `rgb(${color.r}, ${color.g}, ${color.b})` }
    : { backgroundColor: '#888' };
  const borderColorStyle = color
    ? `rgba(${color.r}, ${color.g}, ${color.b}, ${isSelected ? 0.7 : 0.3})`
    : 'rgba(136, 136, 136, 0.3)';

  return (
    <div
      className={`rounded-2xl border-2 transition-all duration-200 overflow-hidden ${
        isExpanded
          ? 'bg-rift-800/80'
          : 'bg-rift-800/50'
      }`}
      style={{ borderColor: borderColorStyle }}
    >
      {/* Collapsed header - always visible, tap anywhere to expand */}
      <div
        className="flex items-center cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        {/* Color indicator (clickable to match canvas) */}
        {color && (
          <button
            onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
            className="w-3 self-stretch flex-shrink-0 transition-opacity hover:opacity-80"
            style={colorStyle}
            title={t('cartes.detection_n_cliquez_pour_la_reperer', { v0: index + 1 })}
          />
        )}

        {/* Checkbox */}
        {hasMatch && onToggleCheck && (
          <button
            onClick={(e) => { e.stopPropagation(); onToggleCheck(); }}
            className="pl-2 pr-1 py-3 flex-shrink-0"
          >
            {isChecked ? (
              <CheckSquare className="w-4 h-4 text-gold-400" />
            ) : (
              <Square className="w-4 h-4 text-rift-500" />
            )}
          </button>
        )}

        <div
          className={`flex-1 flex items-center gap-3 p-3 ${(!color || !hasMatch || !onToggleCheck) ? 'pl-4' : 'pl-1'}`}
        >
          {/* Thumbnails: detected crop + original card */}
          <div className="flex gap-1.5 flex-shrink-0">
            {cropSrc && (
              <div className="w-9 h-12 rounded-lg overflow-hidden bg-rift-700 border border-rift-600/30">
                <img src={cropSrc} alt={t('cartes.detectee')} className="w-full h-full object-cover" />
              </div>
            )}
            {originalImageUrl && (
              <div className="w-9 h-12 rounded-lg overflow-hidden bg-rift-700 border border-gold-400/40">
                <img src={originalImageUrl} alt={t('cartes.originale')} className="w-full h-full object-cover" />
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-rift-100 truncate">
              {displayName || t('cartes.detection_n', { v0: index + 1 })}
            </p>
            {cardData && (
              <p className="text-[12px] text-rift-400 truncate">
                {cardData.set} · #{cardData.collectorNumber}
              </p>
            )}
          </div>

          {/* Quantity badge */}
          {quantity > 1 && (
            <span className="text-[12px] font-mono text-rift-300 bg-rift-700/50 px-1.5 py-0.5 rounded-md flex-shrink-0">
              x{quantity}
            </span>
          )}

          {/* Confidence badge */}
          {activeMatch && (
            <span className={`text-xs font-bold px-2 py-0.5 rounded-lg flex-shrink-0 ${confidenceColor}`}>
              {activeMatch.sim}%
            </span>
          )}

          <ChevronDown className={`w-4 h-4 text-rift-400 transition-transform flex-shrink-0 ${
            isExpanded ? 'rotate-180' : ''
          }`} />
        </div>
      </div>

      {/* Expanded content */}
      {isExpanded && (
        <div className="px-4 pb-4 space-y-4 fade-in">
          {/* Side-by-side: detected crop vs original card */}
          <div className="flex items-start justify-center gap-4">
            {cropSrc && (
              <div className="flex flex-col items-center gap-1.5">
                <p className="text-[12px] text-rift-400 uppercase tracking-wider">{t('cartes.detectee')}</p>
                <div className="rounded-xl overflow-hidden border border-rift-600/30 shadow-lg w-[180px] aspect-[744/1039] bg-rift-700">
                  <img src={cropSrc} alt="" className="w-full h-full object-cover" />
                </div>
              </div>
            )}
            {originalImageUrl && (
              <div className="flex flex-col items-center gap-1.5">
                <p className="text-[12px] text-rift-400 uppercase tracking-wider">{t('cartes.originale')}</p>
                <div className="rounded-xl overflow-hidden border border-gold-400/30 shadow-lg w-[180px] aspect-[744/1039] bg-rift-700">
                  <img src={originalImageUrl} alt="" className="w-full h-full object-cover" />
                </div>
              </div>
            )}
          </div>

          {/* Card details */}
          {cardData && (
            <CardFacts cardData={cardData} displayName={displayName} displayText={displayText} domainStyle={domainStyle} rarityStyle={rarityStyle} tone={tone} level={level} similarity={similarity} />
          )}

          <MatchPicker cardData={cardData} top3={top3} searchOpen={searchOpen} setSearchOpen={setSearchOpen} manualCard={manualCard} setManualCard={setManualCard} selectedMatchIdx={selectedMatchIdx} handleSelectMatch={handleSelectMatch} localLanguage={localLanguage} searchInputRef={searchInputRef} searchQuery={searchQuery} setSearchQuery={setSearchQuery} searchResults={searchResults} handleSearchSelect={handleSearchSelect} />

          <AddControls cardData={cardData} localQuantity={localQuantity} setLocalQuantity={setLocalQuantity} localFoil={localFoil} setLocalFoil={setLocalFoil} foilOnly={foilOnly} localPromo={localPromo} setLocalPromo={setLocalPromo} localLanguage={localLanguage} setLocalLanguage={setLocalLanguage} onAddToScanner={onAddToScanner} onRemove={onRemove} />

          {/* No match message */}
          {!hasMatch && (
            <div className="text-center py-2">
              <p className="text-xs text-rift-400">
                {t('cartes.aucune_correspondance_fiable_pour_cette')}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
