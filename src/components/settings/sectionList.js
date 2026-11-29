/** The nine settings sections of B.4 (light: also used by the global search). */
import { RefreshCw, HardDrive, Layers, ScanLine, Euro, Eye, Swords, LifeBuoy, Info, Wrench } from 'lucide-react';
import { tx } from '../../lib/i18n.js';

export const SECTIONS = [
  { id: 'sync', label: tx('Synchronisation'), icon: RefreshCw },
  { id: 'backup', label: tx('Sauvegardes'), icon: HardDrive },
  { id: 'content', label: tx('Contenu'), icon: Layers },
  { id: 'scan', label: tx('Scanner'), icon: ScanLine },
  { id: 'price', label: tx('Prix'), icon: Euro },
  { id: 'display', label: tx('Affichage'), icon: Eye },
  { id: 'game', label: tx('Jeu'), icon: Swords },
  { id: 'help', label: tx('Aide'), icon: LifeBuoy },
  { id: 'about', label: tx('À propos'), icon: Info },
];
export const DEV_SECTION = { id: 'dev', label: tx('Développeur'), icon: Wrench };

/**
 * Mots-clés de la recherche dans les réglages (par section) : la recherche porte
 * sur le nom, la ligne d'état et ces mots — sans rendre tout le contenu.
 */
export const SECTION_KEYWORDS = {
  sync: 'synchro, sync, pc, ordinateur, téléphone, appairer, appairage, qr code, wifi, réseau, appairé',
  backup: 'sauvegarde, backup, restaurer, restauration, dossier, copie de sécurité',
  content: 'cartes, catalogue, mise à jour, mises à jour, traductions, modèles, ia, bannies, liste bannie',
  scan: 'scanner, caméra, webcam, reconnaissance, langue, foil, sons, apprentissage, corrections, lumière, lampe',
  price: 'prix, cardmarket, tendance, moyenne 7 jours, prix bas, alerte, alertes, état, pays, vendeur, liens',
  display: 'langue, langue des cartes, texte, taille, grand, animations, français, anglais, app, interface',
  game: 'jeu, deck, format, standard, 2v2, objectif, points, compteur, main de départ, mulligan',
  help: 'aide, visites guidées, explications, rapport, diagnostic, raccourcis, problème, tutoriel',
  about: 'à propos, version, nouveautés, crédits, licences, agpl, riot, github',
  dev: 'développeur, dev, banc d’essai, bench, collecte, test',
};
