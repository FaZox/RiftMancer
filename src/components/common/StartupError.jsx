import React from 'react';
import RescueScreen from './RescueScreen.jsx';
import { t } from '../../lib/i18n.js';

/**
 * Start-up error (lot 5.2, B.6.10): the rescue screen naming the step that
 * failed, with « Réessayer ». The scanner (detector) is not needed for the
 * rest of the app: « Continuer sans le scanner ».
 */
const STEP = {
  detector: { title: t('reglages.le_scanner_n_a_pas_pu'), where: t('reglages.demarrage_detecteur') },
  catalog: { title: t('reglages.le_contenu_des_cartes_n_a'), where: t('reglages.demarrage_catalogue') },
  db: { title: t('reglages.votre_collection_n_a_pas_pu'), where: t('reglages.demarrage_base') },
};

export default function StartupError({ error, onContinue }) {
  const step = STEP[error.stage] || { title: t('reglages.l_appli_n_a_pas_pu'), where: t('reglages.demarrage') };
  return (
    <RescueScreen
      title={step.title}
      message={error.stage === 'detector'
        ? t('reglages.vos_cartes_ne_sont_pas_perdues')
        : t('reglages.vos_cartes_ne_sont_pas_perdues_2')}
      error={error.error}
      where={step.where}
      primary={{ label: t('scanner.reessayer'), onClick: () => location.reload() }}
      extra={error.stage === 'detector' && (
        <button onClick={onContinue} className="btn-secondary w-full text-[14px] py-2.5">{t('reglages.continuer_sans_le_scanner')}</button>
      )}
    />
  );
}
