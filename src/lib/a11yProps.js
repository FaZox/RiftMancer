// @ts-check
/** Props d'un conteneur cliquable qui ne peut pas être un <button> (contient d'autres boutons) : rôle, Tab, Entrée/Espace. */
export function asButton(onActivate) {
  return {
    role: 'button',
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate(e); }
    },
  };
}
