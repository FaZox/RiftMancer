import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { t } from '../../lib/i18n.js';
import { offerUndo } from '../../lib/undo.js';
import { SAVED_KEY, readSaved, saveSearch, renameSearch, deleteSearch, viewPatch, missingSets } from '../../lib/savedSearches.js';

/** Menu « Recherches favorites » : enregistrer la vue courante, l'appliquer, la renommer, la supprimer. */
export default function SavedSearches({ b, setCodes = [] }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(readSaved);
  const [warn, setWarn] = useState('');
  const refresh = () => setList(readSaved());
  const [edit, setEdit] = useState(null); // { id: null (nouvelle) | id, text } : saisie du nom, sans fenêtre système
  const remove = (s) => {
    const at = readSaved().findIndex(x => x.id === s.id);
    deleteSearch(s.id); refresh();
    offerUndo({ message: t('cartes.recherche_supprimee', { name: s.name }), run: () => {
      const next = readSaved().filter(x => x.id !== s.id);
      next.splice(Math.max(0, at), 0, s);
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
      refresh();
    } });
  };
  const commit = () => {
    if (!edit) return;
    const ok = edit.id ? renameSearch(edit.id, edit.text) : saveSearch(b.view, edit.text);
    if (ok) { refresh(); setEdit(null); }
  };
  return <div className="relative">
    <button type="button" className="chip !h-9" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <Star className="w-4 h-4" aria-hidden="true" /> {t('cartes.favoris')}
    </button>
    {open && <div role="menu" className="absolute right-0 top-10 z-30 w-[280px] bg-rift-800 border border-gold-500/40 shadow-xl py-1 text-[13px]">
      {edit ? <form className="flex items-center gap-1 px-2 py-1" onSubmit={(e) => { e.preventDefault(); commit(); }}>
        <input autoFocus className="input-field flex-1 min-h-[40px]" maxLength={60} value={edit.text} aria-label={edit.id ? t('cartes.nouveau_nom') : t('cartes.nom_de_cette_recherche')}
          onChange={(e) => setEdit({ ...edit, text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEdit(null); } }} />
        <button type="submit" className="btn-secondary min-h-[40px] px-2">OK</button>
      </form> : <button role="menuitem" type="button" className="w-full px-3 h-10 text-left" onClick={() => setEdit({ id: null, text: b.view.query.slice(0, 40) })}>{t('cartes.enregistrer_la_recherche_actuelle')}</button>}
      {list.length === 0 && <p className="px-3 py-2 text-rift-400">{t('cartes.aucune_recherche_enregistree')}</p>}
      {list.map(s => <div key={s.id} className="flex items-center gap-1 px-2">
        <button role="menuitem" type="button" className="flex-1 min-h-[40px] text-left px-1" onClick={() => {
          const gone = missingSets(s, setCodes);
          setWarn(gone.length ? t('cartes.extension_absente_du_catalogue', { sets: gone.join(', ') }) : '');
          b.setView(viewPatch(s)); b.setQuery(s.query); if (!gone.length) setOpen(false);
        }}>{s.name}</button>
        <button type="button" className="btn-ghost min-h-[40px] px-2" aria-label={`${t('cartes.renommer')} ${s.name}`} onClick={() => setEdit({ id: s.id, text: s.name })}>✎</button>
        <button type="button" className="btn-ghost min-h-[40px] px-2" aria-label={`${t('collection.supprimer')} ${s.name}`} onClick={() => remove(s)}>✕</button>
      </div>)}
      {warn && <p role="status" className="px-3 py-2 text-gold-400">{warn}</p>}
    </div>}
  </div>;
}
