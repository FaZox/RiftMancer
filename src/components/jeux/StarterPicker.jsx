import React, { useEffect, useState } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { loadStarters, starterCopyEntries, starterToDeck } from '../../lib/starterDecks.js';
import { offerUndo } from '../../lib/undo.js';
import { getPrefs } from '../../lib/uiPrefs.js';
import { t } from '../../lib/i18n.js';

const getCard = id => getMatcher().getCardData(id);

/** « J'ai ce starter » : collection + deck affecté aux exemplaires, en une seule opération annulable. */
export default function StarterPicker({ org, collection, notify }) {
  const [starters, setStarters] = useState([]);
  useEffect(() => { let on = true; loadStarters(getCard).then(list => { if (on) setStarters(list); }); return () => { on = false; }; }, []);
  if (!collection || !starters.length) return null;

  const adopt = starter => {
    const saved = org.decks.save({ name: starter.name, ...starterToDeck(starter), note: '', format: getPrefs().gameFormat || 'standard' });
    const added = collection.addEntries(starterCopyEntries(starter, saved.id).map(e => ({ ...e, source: 'starter' })));
    notify?.(t('codex.starter_ajoute_a_ta_collection_avec', { name: starter.name }), 'success');
    offerUndo({
      message: t('codex.starter_ajoute', { name: starter.name }),
      run: () => { collection.deleteCopies(added.map(c => c.id)); org.decks.remove(saved.id); },
    });
  };

  return (
    <section className="a-card starter-picker">
      <h3>{t('codex.j_ai_un_deck_de_demarrage')}</h3>
      <ul>
        {starters.map(s => <li key={s.id}>
          <span>{s.name}{s.set ? ` · ${s.set}` : ''}</span>
          <button type="button" className="a-btn" onClick={() => adopt(s)}>{t('codex.j_ai_ce_starter')}</button>
        </li>)}
      </ul>
    </section>
  );
}
