import React from 'react';
import { DOMAIN_COLORS, domainLabel, rarityLabel, typeLabel } from '../../../data/sampleCards.js';
import { LEVEL_LABEL } from '../../../lib/cardMatcher.js';
import { rulesTextHtml } from '../../../lib/cardLocale.js';
import { t } from '../../../lib/i18n.js';

/** Expanded card details of a detection: name, properties grid, stats, text, tags, confidence bar. */
export default function CardFacts({ cardData, displayName, displayText, domainStyle, rarityStyle, tone, level, similarity }) {
  return (
            <div className="space-y-3">
              {/* Name and set */}
              <div>
                <h3 className="text-base font-bold text-rift-100">{displayName}</h3>
                {displayName !== cardData.name && (
                  <p className="text-[12px] text-rift-400 italic">{cardData.name}</p>
                )}
                <p className="text-xs text-rift-400">
                  {cardData.setName} ({cardData.set}) · #{cardData.collectorNumber}
                  {cardData.code && <span className="text-rift-400 ml-1">· {cardData.code}</span>}
                </p>
              </div>

              {/* Properties grid */}
              <div className="grid grid-cols-3 gap-2">
                {cardData.domain && (
                  <div className="rounded-xl bg-rift-700/50 p-2.5 text-center">
                    <p className="text-[12px] text-rift-400 uppercase tracking-wider mb-1">
                      {cardData.domains && cardData.domains.length > 1 ? t('collection.domaines') : t('cartes.domaine')}
                    </p>
                    {cardData.domains && cardData.domains.length > 1 ? (
                      <div className="flex items-center justify-center gap-1 min-h-[18px]">
                        {cardData.domains.map((d, i) => {
                          const ds = DOMAIN_COLORS[d] || DOMAIN_COLORS.colorless;
                          return (
                            <div key={i} className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ds.hex }} title={d} />
                              <span className={`text-[12px] font-semibold ${ds.text}`}>{domainLabel(d)}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-1.5 min-h-[18px]">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: domainStyle?.hex }} title={cardData.domain} />
                        <span className={`text-xs font-semibold ${domainStyle?.text || 'text-rift-200'}`}>
                          {domainLabel(cardData.domain)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                <div className="rounded-xl bg-rift-700/50 p-2.5 text-center">
                  <p className="text-[12px] text-rift-400 uppercase tracking-wider mb-1">{t('cartes.rarete')}</p>
                  <div className="min-h-[18px] flex items-center justify-center">
                    <span className={`text-xs font-semibold ${rarityStyle?.color || 'text-rift-200'}`}>
                      {rarityLabel(cardData.rarity)}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl bg-rift-700/50 p-2.5 text-center">
                  <p className="text-[12px] text-rift-400 uppercase tracking-wider mb-1">{t('cartes.type')}</p>
                  <div className="min-h-[18px] flex items-center justify-center">
                    <span className="text-xs font-semibold text-rift-200">
                      {typeLabel(cardData.type)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Energy / Might stats */}
              {(cardData.energy != null || cardData.might != null) && (
                <div className="flex gap-2">
                  {cardData.energy != null && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 px-2.5 py-1.5">
                      <span className="text-[12px] text-cyan-400 uppercase tracking-wider">{t('cartes.energie')}</span>
                      <span className="text-sm font-bold text-cyan-300">{cardData.energy}</span>
                    </div>
                  )}
                  {cardData.might != null && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-red-500/10 border border-red-500/20 px-2.5 py-1.5">
                      <span className="text-[12px] text-red-400 uppercase tracking-wider">{t('cartes.puissance')}</span>
                      <span className="text-sm font-bold text-red-300">{cardData.might}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Card text */}
              {displayText && (
                <div className="rounded-xl bg-rift-700/30 p-3">
                  <p className="text-[12px] text-rift-400 uppercase tracking-wider mb-1">
                    {t('cartes.texte_de_la_carte')}
                    {!displayText.translated && (
                      <span className="normal-case tracking-normal text-amber-400/80 ml-1">{t('cartes.traduction_indisponible')}</span>
                    )}
                  </p>
                  <div className="h-[72px] overflow-y-auto">
                    <p className="text-xs text-rift-200 leading-relaxed" dangerouslySetInnerHTML={{ __html: rulesTextHtml(displayText) }} />
                  </div>
                </div>
              )}

              {/* Tags */}
              {cardData.tags && cardData.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-[52px] overflow-y-auto">
                  {cardData.tags.map((tag, i) => (
                    <span key={i} className="text-[12px] px-2 py-0.5 rounded-full bg-rift-700/50 text-rift-300 border border-rift-600/30">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Illustrator */}
              {cardData.illustrator && (
                <p className="text-[12px] text-rift-400">
                  {t('cartes.illustre_par')} <span className="text-rift-300">{cardData.illustrator}</span>
                </p>
              )}

              {/* Confidence bar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[12px] text-rift-400 uppercase tracking-wider">{t('cartes.confiance')}</span>
                  <span className={`text-xs font-bold ${
                    tone === 'green' ? 'text-green-400' :
                    tone === 'yellow' ? 'text-yellow-400' : 'text-red-400'
                  }`}>
                    {level ? `${LEVEL_LABEL[level]} · ` : ''}{(similarity * 100).toFixed(0)} %
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-rift-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      tone === 'green' ? 'bg-gradient-to-r from-green-500 to-green-400' :
                      tone === 'yellow' ? 'bg-gradient-to-r from-yellow-500 to-yellow-400' :
                      'bg-gradient-to-r from-red-500 to-red-400'
                    }`}
                    style={{ width: `${similarity * 100}%` }}
                  />
                </div>
              </div>
            </div>
  );
}
