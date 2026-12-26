import React, { useState } from 'react';

import { t } from '../../lib/i18n.js';

import { useCercle, FriendDuels, RivalMatrix, NemesisCard, RivalWall, SceauBox, EloResetButton, SidePanel, MoreMenu } from './cercleViews.jsx';

import { useSeason, SeasonLadder, SeasonHero, PastSeasons, Challenges, EloSwitch } from './saisonViews.jsx';

import { Tabs } from './bits.jsx';

import QGMatchFeed from './QGMatchFeed.jsx';
import { deckOfTheMoment } from '../../lib/arena.js';
import { readPlayStyle } from '../../lib/playStyle.js';
import { navLabelNow } from '../../lib/navLabels.js';

/**
 * Cercle. PC (`wide`) : affiche de la némésis en tête, puis classement et onglets côte à côte.
 * Téléphone : classement, puis les onglets. Sous-onglets Rivalités · Duels · Défis · Saisons ; le sceau s'ouvre dans un panneau
 * (« ⇄ Échanger »), Elo et remise à zéro sont dans le menu « ⋯ ».
 */
export function CercleLayout({ org, scannedCards, wishlist, showNotification, max, title, extra, wide = false }) {
  const c = useCercle(org, scannedCards, wishlist);
  const s = useSeason(c);
  const [tab, setTab] = useState('riv');
  const [swap, setSwap] = useState(false);
  const moment = deckOfTheMoment(org.decks.items, org.matches.items);
  const poster = <NemesisCard c={c} fallbackLegend={moment?.legendId} teaser={wide} />;
  const ladder = <>
    <SeasonHero c={c} s={s} />
    <SeasonLadder c={c} s={s} max={max} notify={showNotification} />
  </>;
  const tabs = <>
    <Tabs ariaLabel={navLabelNow('cercle')} value={tab} onChange={setTab} tabs={[['riv', t('cercle.rivalites')], ['duel', t('cercle.duels')], ['def', t('cercle.defis')], ['sea', t('cercle.saisons')]]} />
    <div className="cc-tab">
      {tab === 'riv' && <>
        {!wide && poster}
        <RivalWall c={c} max={max} />
        {(!wide || c.rows.length > 2) && <RivalMatrix rows={c.rows} byId={c.byId} all={c.all} max={max} />}
        {wide && <QGMatchFeed matches={org.matches.items.filter(m => m.oppName && (!m.mode || m.mode === '1v1'))} decks={org.decks.items} limit={6} />}
      </>}
      {tab === 'duel' && <FriendDuels byId={c.byId} all={c.all} max={max === Infinity ? 12 : max} />}
      {tab === 'def' && <Challenges c={c} s={s} limit={max === Infinity ? Infinity : 4} />}
      {tab === 'sea' && <PastSeasons c={c} s={s} notify={showNotification} />}
    </div>
  </>;
  return (
    <div className={`jp cc-root${wide ? ' wide' : ''}`}>
      <div className="cc-bar">
        {title || <span />}
        <button type="button" className="a-btn cc-swap" onClick={() => setSwap(true)}><span className="a-unskew">⇄ {t('cercle.echanger')}</span></button>
        <MoreMenu>
          <EloSwitch s={s} />
          <EloResetButton notify={showNotification} />
        </MoreMenu>
      </div>
      {extra}
      {wide ? <>{poster}<div className="cc-cols"><div>{ladder}</div><div>{tabs}</div></div></> : <>{ladder}{tabs}</>}
      {readPlayStyle() === 'compet' && <p style={{ margin: 0, fontSize: 12, color: '#7f8694' }}>{t('cercle.le_cercle_vit_a_cote_d')}</p>}
      <SidePanel open={swap} title={t('cercle.echanger')} onClose={() => setSwap(false)}>
        <SceauBox org={org} scannedCards={scannedCards} wishlist={wishlist} playerName={c.myName} byId={c.byId} all={c.all} resetAt={c.resetAt} notify={showNotification} />
      </SidePanel>
    </div>
  );
}

export default function CercleTab(props) {
  return <CercleLayout {...props} max={5} extra={null}
    title={<h2 className="jp-h" style={{ fontSize: 18, margin: 0 }}>{t('cercle.le_cercle')}</h2>} />;
}
