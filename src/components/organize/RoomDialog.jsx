import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import ModalFrame from '../common/ModalFrame.jsx';
import { useBackHandler } from '../../lib/backButton.js';
import { t } from '../../lib/i18n.js';

/**
 * Fenêtre des boîtes : l'objet à gauche (en haut sur téléphone, `aside`), les choix à
 * droite, les boutons en bas (`footer`). Plein écran sur téléphone.
 */
export default function RoomDialog({ title, hint, aside, footer, onClose, children }) {
  useBackHandler(true, () => { onClose(); return true; });
  return createPortal(
    <ModalFrame onClose={onClose} label={title} className="z-[60] rd" backdropClassName="rd-back" panelClassName="rd-panel">
      <div className="rd-aside">{aside}</div>
      <div className="rd-main">
        <header>
          <div><h2>{title}</h2>{hint && <p>{hint}</p>}</div>
          <button type="button" className="btn-ghost rd-x" aria-label={t('collection.fermer')} onClick={onClose}><X size={20} /></button>
        </header>
        <div className="rd-body">{children}</div>
        <footer>{footer}</footer>
      </div>
    </ModalFrame>,
    document.body,
  );
}
