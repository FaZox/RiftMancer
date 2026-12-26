import React from 'react';
import { Search, X } from 'lucide-react';
import { DOMAIN_COLORS } from '../../../data/sampleCards.js';
import { getLocalizedName } from '../../../lib/cardLocale.js';
import { t } from '../../../lib/i18n.js';

/** Alternatives of a detection: manual-search button, top-3 matches, manual selection and search panel. */
export default function MatchPicker({
  cardData, top3, searchOpen, setSearchOpen, manualCard, setManualCard, selectedMatchIdx, handleSelectMatch,
  localLanguage, searchInputRef, searchQuery, setSearchQuery, searchResults, handleSearchSelect,
}) {
  return (
    <>
          {/* Search button when there's only 1 match */}
          {top3.length <= 1 && !searchOpen && !manualCard && cardData && (
            <button
              onClick={() => setSearchOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] text-rift-400 hover:text-rift-200 bg-rift-700/30 hover:bg-rift-700/50 border border-transparent hover:border-rift-600/30 transition-all"
            >
              <Search className="w-3 h-3" />
              {t('cartes.mauvaise_carte_rechercher_manuellement')}
            </button>
          )}

          {/* Top 3 matches + search */}
          {top3.length > 1 && !searchOpen && !manualCard && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[12px] text-rift-400 uppercase tracking-wider">
                  {t('cartes.meilleures_correspondances_choisissez_en')}
                </p>
                <button
                  onClick={() => setSearchOpen(true)}
                  className="text-[12px] text-rift-400 hover:text-rift-200 flex items-center gap-1 transition-colors"
                >
                  <Search className="w-3 h-3" />
                  {t('reglages.rechercher')}
                </button>
              </div>
              <div className="space-y-1.5">
                {top3.map((match, i) => {
                  const isActive = i === selectedMatchIdx;
                  return (
                    <button
                      key={i}
                      onClick={() => handleSelectMatch(i)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl transition-all text-left ${
                        isActive
                          ? 'bg-gold-400/10 border border-gold-400/30'
                          : 'bg-rift-700/30 border border-transparent hover:bg-rift-700/50'
                      }`}
                    >
                      <span className={`text-[12px] font-mono w-4 ${isActive ? 'text-gold-400' : 'text-rift-500'}`}>
                        #{i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs truncate ${isActive ? 'text-gold-300 font-semibold' : 'text-rift-200'}`}>
                            {getLocalizedName(match, localLanguage)}
                          </span>
                          <span className="text-[12px] text-rift-500">[{match.set}]</span>
                        </div>
                        <div className="h-1 rounded-full bg-rift-700 overflow-hidden mt-0.5">
                          <div
                            className={`h-full rounded-full ${isActive ? 'bg-gold-400/70' : 'bg-rift-400/40'}`}
                            style={{ width: `${match.sim}%` }}
                          />
                        </div>
                      </div>
                      <span className={`text-[12px] font-mono flex-shrink-0 w-10 text-right ${
                        isActive ? 'text-gold-400 font-bold' : 'text-rift-400'
                      }`}>
                        {match.sim}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Manual card selected — show reset link */}
          {manualCard && !searchOpen && (
            <div className="flex items-center justify-between">
              <p className="text-[12px] text-amber-400">
                {t('cartes.selection_manuelle')}
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSearchOpen(true)}
                  className="text-[12px] text-rift-400 hover:text-rift-200 flex items-center gap-1 transition-colors"
                >
                  <Search className="w-3 h-3" />
                  {t('cartes.nouvelle_recherche')}
                </button>
                <button
                  onClick={() => setManualCard(null)}
                  className="text-[12px] text-rift-400 hover:text-rift-200 transition-colors"
                >
                  {t('cartes.reinitialiser')}
                </button>
              </div>
            </div>
          )}

          {/* Search panel */}
          {searchOpen && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-rift-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('cartes.rechercher_une_carte_2')}
                    className="w-full h-8 pl-8 pr-3 text-xs bg-rift-700 border border-rift-600/40 rounded-lg text-rift-100 placeholder-rift-400 focus:outline-none focus:border-gold-500/60"
                  />
                </div>
                <button
                  onClick={() => { setSearchOpen(false); setSearchQuery(''); }}
                  aria-label={t('collection.fermer')}
                  className="w-10 h-10 lg:w-8 lg:h-8 rounded-lg bg-rift-700 border border-rift-600/40 flex items-center justify-center text-rift-400 hover:text-rift-200 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {searchResults.length > 0 && (
                <div className="max-h-[120px] sm:max-h-[200px] overflow-y-auto space-y-1 rounded-lg bg-rift-700/30 p-1.5">
                  {searchResults.map((card) => {
                    const ds = DOMAIN_COLORS[card.domain] || DOMAIN_COLORS.colorless;
                    // Extract collector number with variant suffix (e.g. "119a", "227-star")
                    // so regular + alt-art entries that share a name are distinguishable.
                    const codeStr = (card.code || '').split('/')[0];
                    const num = codeStr.includes('-')
                      ? codeStr.split('-').slice(1).join('-')
                      : String(card.number).padStart(3, '0');
                    return (
                      <button
                        key={card.id}
                        onClick={() => handleSearchSelect(card)}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left bg-rift-800/50 hover:bg-rift-600/50 transition-colors"
                      >
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: ds.hex }} />
                        <span className="text-xs text-rift-100 truncate flex-1">{getLocalizedName(card, localLanguage)}</span>
                        <span className="text-[12px] text-rift-400 flex-shrink-0 font-mono">{card.set} · #{num}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {searchQuery.length >= 2 && searchResults.length === 0 && (
                <p className="text-[12px] text-rift-400 text-center py-2">{t('cartes.aucune_carte_trouvee')}</p>
              )}
              {searchQuery.length < 2 && (
                <p className="text-[12px] text-rift-400 text-center py-2">{t('cartes.tapez_au_moins_2_caracteres')}</p>
              )}
            </div>
          )}
    </>
  );
}
