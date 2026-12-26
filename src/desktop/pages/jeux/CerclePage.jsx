import React from 'react';

import { readPlayStyle } from '../../../lib/playStyle.js';
import { t } from '../../../lib/i18n.js';

import { CercleLayout } from '../../../components/jeux/CercleTab.jsx';

/**
 * Cercle, PC : affiche de la némésis, classement et sous-onglets côte à côte,
 * sceau dans un panneau « ⇄ Échanger », Elo et remise à zéro dans « ⋯ ».
 * Tout est recalculé sur chaque appareil à partir des matchs et des sceaux reçus.
 */
export default function CerclePage(props) {
  return <CercleLayout {...props} max={Infinity} wide
    title={<h2 className="jp-h" style={{ fontSize: 18, margin: 0 }}>{t('cercle.le_cercle')} <span>· {readPlayStyle() === 'compet' ? <>{t('cercle.elo_calcule_sur')} <b>{t('cercle.chaque_appareil')}</b> {t('cercle.a_partir_des_sceaux_echanges_aucun')}</> : t('cercle.classement_amical')}</span></h2>} />;
}
