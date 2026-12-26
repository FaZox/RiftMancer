/** The nine settings sections of B.4 (light: also used by the global search). */
import { RefreshCw, HardDrive, Layers, ScanLine, Euro, Eye, Swords, LifeBuoy, Info, Wrench } from 'lucide-react';
import { t } from '../../lib/i18n.js';

export const SECTIONS = [
  { id: 'sync', label: t('reglages.synchronisation'), icon: RefreshCw },
  { id: 'backup', label: t('reglages.sauvegardes'), icon: HardDrive },
  { id: 'content', label: t('boites.contenu'), icon: Layers },
  { id: 'scan', label: t('nav.scanner'), icon: ScanLine },
  { id: 'price', label: t('collection.prix'), icon: Euro },
  { id: 'display', label: t('reglages.affichage'), icon: Eye },
  { id: 'game', label: t('reglages.jeu'), icon: Swords },
  { id: 'help', label: t('echanges.aide'), icon: LifeBuoy },
  { id: 'about', label: t('commun.a_propos'), icon: Info },
];
export const DEV_SECTION = { id: 'dev', label: t('scanner.developpeur'), icon: Wrench };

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
  game: 'jeu, deck, format, standard, 2v2, objectif, points, compteur, main de départ, mulligan, style de jeu, entre amis, compétition, elo',
  help: 'aide, visites guidées, explications, rapport, diagnostic, raccourcis, problème, tutoriel',
  about: 'à propos, version, nouveautés, crédits, licences, agpl, riot, github',
  dev: 'développeur, dev, banc d’essai, bench, collecte, test',
};
