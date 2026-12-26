import React from 'react';

/**
 * État vide unique de l'application (L13a) : une icône, une phrase et UNE action principale.
 * Props : icon (composant lucide), title (déjà traduit), hint (optionnel), actionLabel + onAction (optionnels).
 * Les styles (.rf-empty) n'utilisent que des tokens : même structure dans les deux univers.
 */
export default function EmptyState({ icon: Icon, title, hint, actionLabel, onAction, children, className = "" }) {
  return (
    <div className={`rf-empty ${className}`.trim()} role="status">
      {Icon && <span className="rf-empty-ic" aria-hidden="true"><Icon className="w-7 h-7" /></span>}
      <p className="rf-empty-t">{title}</p>
      {hint && <p className="rf-empty-h">{hint}</p>}
      {children}
      {actionLabel && onAction && <button type="button" className="btn-secondary rf-empty-a" onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}
