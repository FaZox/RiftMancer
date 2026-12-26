import React, { useMemo } from 'react';
import { t, locale } from '../../lib/i18n.js';
import { latestSession } from '../../lib/playerReview.js';
import { openLegendTips } from '../../lib/legendTipsNav.js';
import { tagFrequencies, tagLabel } from '../../lib/matchTags.js';

export default function SessionReview({ matches, nameOf }) {
  const session = useMemo(() => latestSession(matches), [matches]);
  const tags = useMemo(() => tagFrequencies(matches), [matches]);
  const frequencies = tags.length > 0 && <p className="play-box panel p-3 text-sm"><b>{t('matchs.ce_qui_revient')}</b> {tags.map(r => `${tagLabel(r.tag)} ${t('matchs.match_s', { n: r.n })} (${t('matchs.defaite', { n: r.losses })})`).join(' · ')}</p>;
  if (!session) return frequencies || null;
  return <><details className="play-box panel p-3 text-sm">
    <summary className="cursor-pointer py-2">{t('matchs.derniere_session_estimee')} · {new Date(session.date).toLocaleDateString(locale())} · {t('matchs.match_s', { n: session.n })}</summary>
    <p>{t('matchs.victoire_s_defaite_s_nul_s', { w: t('matchs.victoire', { n: session.win }), l: t('matchs.defaite', { n: session.loss }), d: t('matchs.nul', { n: session.draw }) })}</p>
    <p>{t('matchs.matchs_du_meme_evenement_espaces_de')}</p>
    {session.opponent && <button type="button" className="btn-secondary mt-2 min-h-[44px] px-3" onClick={() => openLegendTips(session.opponent)}>
      {t('matchs.revoir_rencontres', { name: nameOf(session.opponent), n: session.count })}
    </button>}
  </details>{frequencies}</>;
}
