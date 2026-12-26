// Textes français : les 18 domaines réunis en { 'domaine.clé': texte }.
import { flatten } from '../flatten.js';
import nav from './nav.js';
import collection from './collection.js';
import cartes from './cartes.js';
import souhaits from './souhaits.js';
import valeur from './valeur.js';
import boites from './boites.js';
import echanges from './echanges.js';
import scanner from './scanner.js';
import decks from './decks.js';
import matchs from './matchs.js';
import tournois from './tournois.js';
import meta from './meta.js';
import codex from './codex.js';
import cercle from './cercle.js';
import reglages from './reglages.js';
import commun from './commun.js';
import moments from './moments.js';
import boosters from './boosters.js';

export default flatten({ nav, collection, cartes, souhaits, valeur, boites, echanges, scanner, decks, matchs, tournois, meta, codex, cercle, reglages, commun, moments, boosters });
