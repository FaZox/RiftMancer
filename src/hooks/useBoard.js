/**
 * Annotations de la planche d'un deck (PLAN-planche-deck.md § 4, collection
 * synchronisée `boards`) : lecture + écriture différée (750 ms après la
 * dernière modification, pas à chaque point).
 *
 * boardId = "deck:<id du deck>" (mes decks), "world:<slug rfr>" (deck de tournoi) ou
 * "meta:<id de Légende>" (liste type du Cercle).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { BOARDS, loadRecords, putRecords, onExternalChange } from '../lib/collectionDB.js';
import { sanitizeBoard } from '../lib/boardAnnotations.js';

export function boardRef(boardId) {
  const [kind, id] = String(boardId || '').split(':');
  if (kind === 'world') return { kind, slug: id };
  return { kind: kind === 'meta' ? kind : 'deck', id };
}

// Liste vide stable : DeckBoard recharge ses annotations quand `items` change, un `[]` neuf à
// chaque rendu le ferait boucler (traits effacés aussitôt, mini-carte jamais peinte).
const NO_ITEMS = [];

export default function useBoard(boardId) {
  const [rec, setRec] = useState(null);
  const recRef = useRef(null);
  recRef.current = rec;

  useEffect(() => {
    let alive = true;
    const reload = async () => {
      try {
        const all = await loadRecords(BOARDS);
        if (alive) setRec(all.find(r => r.id === boardId) || null);
      } catch (err) {
        console.error('[boards] Load failed:', err);
      }
    };
    reload();
    const off = onExternalChange(reload);
    return () => { alive = false; off(); };
  }, [boardId]);

  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Écrit la fiche `boards` 750 ms après le dernier appel. */
  const save = useCallback((items, layoutKey) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const now = Date.now();
      const cur = recRef.current;
      putRecords(BOARDS, [{
        id: boardId,
        ref: boardRef(boardId),
        v: 1,
        items,
        layoutKey,
        createdAt: cur?.createdAt || now,
        updatedAt: now,
        deleted: false,
      }]).catch(err => console.error('[boards] Save failed:', err));
    }, 750);
  }, [boardId]);

  const clean = useMemo(() => (rec ? sanitizeBoard(rec) : null), [rec]);
  return { rec: clean, items: clean?.items || NO_ITEMS, save };
}
