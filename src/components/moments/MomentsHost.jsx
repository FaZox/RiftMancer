import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { onRequest, requestOpen, takeRequest } from '../../lib/navRequest.js';

const MysteryCard = lazy(() => import('./MysteryCard.jsx'));
const Retrospective = lazy(() => import('./Retrospective.jsx'));
const CardTour = lazy(() => import('./CardTour.jsx'));
const BoosterRoom = lazy(() => import('../boosters/BoosterRoom.jsx'));

export const openMystery = () => requestOpen({ kind: 'mystery' });
export const openRetrospective = () => requestOpen({ kind: 'retro' });
export const openTour = () => requestOpen({ kind: 'tour' });

/** Fenêtres « Moments » (carte mystère, rétrospective, visite, boosters), ouvertes de partout par requestOpen ; chargées à l'usage. */
export default function MomentsHost({ copies, matches }) {
  const [open, setOpen] = useState(null);
  useEffect(() => onRequest((r) => {
    if (r.kind === 'mystery' || r.kind === 'retro' || r.kind === 'boosters' || r.kind === 'tour') { takeRequest(r.kind); setOpen(r.kind); }
  }), []);
  const close = useCallback(() => setOpen(null), []);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      {open === 'mystery' ? <MysteryCard onClose={close} /> : open === 'boosters' ? <BoosterRoom onClose={close} /> : open === 'tour' ? <CardTour copies={copies} onClose={close} /> : <Retrospective copies={copies} matches={matches} onClose={close} />}
    </Suspense>
  );
}
