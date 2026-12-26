import React, { useLayoutEffect, useState } from 'react';
import { t } from '../../lib/i18n.js';
import { writePlayStyle, writeStyleChoiceSeen } from '../../lib/playStyle.js';

export default function PlayStyleChoice({ mobile = false, onDone }) {
  const [style,setStyle]=useState('amis');
  const [blocked, setBlocked] = useState(false);
  useLayoutEffect(() => {
    const update = () => setBlocked(!!document.querySelector('[data-rescue-screen]'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const close=()=>{writePlayStyle(style);writeStyleChoiceSeen();onDone?.(style);};
  if (blocked) return null;
  return <div className={`psc-veil${mobile?' mobile':''}`} role="dialog" aria-modal="true" aria-labelledby="psc-title"><div className="psc-box"><h2 id="psc-title">{t('codex.comment_tu_joues')}</h2><p>{t('codex.tu_pourras_changer_dans_reglages_jeux')}</p><div className="psc-options"><button className={style==='amis'?'on':''} onClick={()=>setStyle('amis')}><b>☺ {t('codex.entre_amis')}</b><span>{t('codex.je_joue_avec_mes_potes_je')}</span><small>{t('codex.decouvrir_les_legendes_et_leurs_decks')}</small></button><button className={style==='compet'?'on':''} onClick={()=>setStyle('compet')}><b>⚔ {t('nav.competition')}</b><span>{t('codex.je_prepare_des_tournois')}</span><small>{t('codex.meta_du_monde_elo_scores_attendus')}</small></button></div><footer><button onClick={close}>{t('codex.c_est_parti')}</button></footer></div></div>;
}
