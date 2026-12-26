import React from 'react';
import { t } from '../../../lib/i18n.js';
import ErrataNote from '../../common/ErrataNote.jsx';
import { rulesTextHtml } from '../../../lib/cardLocale.js';
import { domainIcon, rarityIcon, typeIcon } from '../../../lib/symbols.js';
import { domainLabel, typeLabel } from '../../../data/sampleCards.js';
import { Fact, maskStyle } from './shared.jsx';

/** « Infos » tab of the Reliquary: rules text, language switch, fact grid, recycle cost, tags. */
export default function InfosTab({ cardData, text, language, setLanguage, domains, mainDomain, dc, rarityLbl }) {
  return (
  <>
    <div className="relative border border-gold-500/25 px-5 py-[18px] text-[15px] leading-[1.7] text-rift-100" style={{ background: 'linear-gradient(180deg,#111c2ef0,#0d1626f0)' }}>
      <span className="absolute -left-px -top-px w-[18px] h-[18px] border-l-2 border-t-2 border-gold-400" aria-hidden="true" />
      <span className="absolute -right-px -bottom-px w-[18px] h-[18px] border-r-2 border-b-2 border-gold-400" aria-hidden="true" />
      {text ? (
        <ErrataNote cardData={cardData} text={text} language={language}>
          <div dangerouslySetInnerHTML={{ __html: rulesTextHtml(text, { gold: true }) }} />
        </ErrataNote>
      ) : <i className="text-rift-500">{t('collection.cette_carte_n_a_pas_de')}</i>}
    </div>
    <div className="flex justify-between items-center mt-2 mb-[18px] text-[12px] text-rift-500">
      <span>{!text ? '' : text.unofficial ? t('collection.traduction_francaise_non_officielle') : !text.translated ? t('collection.traduction_indisponible_texte_anglais') : language === 'French' ? t('collection.texte_officiel_francais') : t('collection.texte_officiel_anglais')}</span>
      <div className="flex border border-rift-600" role="group" aria-label={t('collection.langue')}>
        {['French', 'English'].map(l => (
          <button key={l} type="button" onClick={() => setLanguage(l)} aria-pressed={language === l}
            className={`px-2.5 py-[3px] text-[12px] font-bold ${language === l ? 'bg-gold-500/20 text-gold-400' : 'text-rift-400'}`}>{l === 'French' ? t('matchs.fr') : t('collection.en')}</button>
        ))}
      </div>
    </div>
    <div className="grid grid-cols-3 gap-2.5 mb-4">
      <Fact k={t('cartes.type')}>{typeIcon(cardData.type) && <span className="block w-4 h-4" style={maskStyle(typeIcon(cardData.type))} aria-hidden="true" />}{typeLabel(cardData.type)}</Fact>
      <Fact k={t('cartes.domaine')}>{domains.length ? domains.map(d => <span key={d} className="inline-flex items-center gap-1.5">{domainIcon(d) && <img src={domainIcon(d)} alt="" className="w-4 h-4" />}{domainLabel(d)}</span>) : '—'}</Fact>
      <Fact k={t('cartes.rarete')}>{rarityIcon(cardData.rarity) && <img src={rarityIcon(cardData.rarity)} alt="" className="w-4 h-4 object-contain" />}{rarityLbl}</Fact>
      <Fact k={t('collection.extension')}>{cardData.setName}</Fact>
      <Fact k={t('cartes.numero')}>{cardData.code || cardData.collectorNumber}</Fact>
      <Fact k={t('collection.illustration')}><span className="text-[12.5px]">{cardData.illustrator || '—'}</span></Fact>
    </div>
    {cardData.power > 0 && (
      <p className="flex items-center gap-2 text-[13px] text-rift-300 mb-3" title={t('collection.cout_de_recyclage_rune_s', { n: cardData.power, domain: domainLabel(mainDomain) })}>
        {t('collection.cout_de_recyclage')}
        <span className="flex">{Array.from({ length: cardData.power }, (_, i) => (domainIcon(mainDomain) ? <img key={i} src={domainIcon(mainDomain)} alt="" className="w-6 h-6" /> : <span key={i} className="w-5 h-5 rounded-full" style={{ background: dc }} />))}</span>
        {t('collection.rune_s', { n: cardData.power })}
      </p>
    )}
    {cardData.tags?.length > 0 && (
      <div className="flex gap-1.5 flex-wrap">{cardData.tags.map(t => <span key={t} className="text-[12px] border border-rift-600 px-[9px] py-0.5 text-rift-400">{t}</span>)}</div>
    )}
  </>
  );
}
