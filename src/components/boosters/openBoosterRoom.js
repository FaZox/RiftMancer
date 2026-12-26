import { requestOpen } from '../../lib/navRequest.js';

/** Ouvre la salle des boosters, de partout (hôte : MomentsHost). */
export const openBoosterRoom = () => requestOpen({ kind: 'boosters' });
