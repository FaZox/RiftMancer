import { useRef, useState } from 'react';
import { useDialog } from '../common/Dialog.jsx';
import { deckListKey, resolvePlayedVersion, saveVersion, withDeckVersion } from '../../lib/deckVersions.js';
import { t } from '../../lib/i18n.js';

export function capturePlayedVersion(deck) {
  const played = resolvePlayedVersion(deck);
  return played.state === 'dirty' ? { ...played, listKey: deckListKey(deck) } : played;
}

export default function usePlayedMatch(decks, commit) {
  const { ask, inform } = useDialog();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);

  const save = async (match, options = {}) => {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    try {
      const { original, retrospective } = options;
      const deck = decks.byId.get(match.deckId);
      let played = options.played ?? capturePlayedVersion(deck);
      if (!retrospective && played.state === 'dirty') {
        const sameList = deck && deckListKey(deck) === played.listKey;
        const choice = await ask({
          title: t('matchs.version_du_deck'),
          message: sameList ? t('matchs.cette_liste_a_change_depuis_sa') : t('matchs.la_liste_jouee_a_change_depuis'),
          confirmLabel: sameList ? t('matchs.sauvegarder_une_version') : t('matchs.jouer_sans_version'),
          alternativeLabel: sameList ? t('matchs.jouer_sans_version') : undefined,
        });
        if (!choice) return false;
        if (sameList && choice === true) {
          const saved = await decks.saveConfirmed(saveVersion(deck), deck);
          played = resolvePlayedVersion(saved);
        } else played = { state: 'none' };
      }
      if (original && original.deckId !== match.deckId && options.selectedVersion != null) {
        if (!(await ask({ title: t('matchs.version_du_deck'), message: t('matchs.attribuer_la_version_choisie_au_nouveau') }))) return false;
      }
      options.onVersionResolved?.(played);
      const record = await commit(withDeckVersion(match, decks, { ...options, played }), original);
      options.onSaved?.(record);
      return true;
    } catch (error) {
      console.error('Match save failed:', error);
      await inform({ title: t('reglages.enregistrement_impossible'), message: t('echanges.reessaie_apres_avoir_verifie_le_deck') });
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return { save, busy };
}
