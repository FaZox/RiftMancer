/**
 * Help on the screens: a guided tour the first time a page is opened (one
 * button at a time, « Suivant » / « Passer »), and a help mode (« ? ») that
 * labels every button of the screen at once. Buttons are marked in the JSX
 * with data-help="<id>"; their texts are in HELP (French keys of tx, English in
 * src/i18n/en.js); the order of each page's tour is in TOURS. The pages seen
 * are kept on the device (Settings → Help → « Revoir les explications »).
 */
import { useEffect } from 'react';
import { tx } from './i18n.js';

/** id → { label: a few words (help mode), title, text (tour) } */
export const HELP = {
  // Collection
  'collection.search': { label: tx('Chercher'), title: tx('Chercher dans la collection'), text: tx('Tapez un nom ou un numéro : la liste ne garde que les cartes qui correspondent.') },
  'collection.sort': { label: tx('Classer'), title: tx('Trier'), text: tx('Classez par extension, nom, rareté, prix, quantité ou ajout récent.') },
  'collection.add': { label: tx('Ajouter une carte'), title: tx('Ajouter'), text: tx('Ajoutez une carte sans la scanner : par son nom ou son numéro, elle rejoint tout de suite la collection.') },
  'collection.filters': { label: tx('Filtres'), title: tx('Filtrer'), text: tx('Domaine, extension, type, rareté, langue, finition (foil, promo) et emplacement : combinez-les, « Effacer » les retire.') },
  'collection.layout': { label: tx('Affichage'), title: tx('Grille ou tableau'), text: tx('La grille montre les cartes ; le tableau permet de modifier langue, état, foil, promo et quantité ligne par ligne.') },
  'collection.io': { label: tx('Importer, exporter'), title: tx('Importer et exporter'), text: tx('Importez un fichier CSV, ou exportez la collection pour Cardmarket, un tableur ou un ami.') },
  'collection.select': { label: tx('Sélection'), title: tx('Sélectionner'), text: tx('Choisissez plusieurs cartes pour les ranger, les déplacer ou les supprimer d’un coup.') },
  'collection.card': { label: tx('Fiche de la carte'), title: tx('Une carte'), text: tx('Touchez une carte pour sa fiche : nombre d’exemplaires, prix, impressions et rulings.') },
  'collection.views': { label: tx('Cartes, progression, souhaits'), title: tx('Trois vues'), text: tx('Mes cartes : ce que vous possédez. Progression : ce qu’il vous manque, extension par extension. Souhaits : les cartes que vous cherchez, avec leur prix.') },
  // Cartes (the whole catalog)
  'cards.search': { label: tx('Chercher'), title: tx('Chercher dans le catalogue'), text: tx('Un nom (français ou anglais), un numéro, ou des clés : t:unité d:esprit e<=3 own:0. Le « ? » donne toute la syntaxe.') },
  'cards.filters': { label: tx('Filtres'), title: tx('Filtres'), text: tx('Domaines, sets, type, énergie, puissance, rareté : chaque filtre écrit sa clé dans la recherche, et une clé tapée allume son filtre.') },
  'cards.grid': { label: tx('Les cartes'), title: tx('Tout le catalogue'), text: tx('×N : vos exemplaires. Cliquez une carte pour sa fiche ; Ctrl ou Maj pour en choisir plusieurs ; le « + » au survol en ajoute un exemplaire.') },
  'cards.actions': { label: tx('Souhaits, export'), title: tx('Manquantes et export'), text: tx('Ajoutez toutes les manquantes affichées à vos souhaits, ou exportez la vue en CSV.') },
  // Progression
  'progress.set': { label: tx('Une extension'), title: tx('Progression par extension'), text: tx('Le nombre de cartes différentes possédées sur le total de l’extension (variantes à part). Ouvrez une extension pour voir ses cartes.') },
  'progress.show': { label: tx('Manquantes, possédées'), title: tx('Quelles cartes'), text: tx('Montrez les cartes manquantes, possédées ou toutes ; « Inclure les variantes » ajoute les illustrations alternatives, signées et promos.') },
  'progress.wishAll': { label: tx('Tout ajouter aux souhaits'), title: tx('Tout ajouter aux souhaits'), text: tx('Ajoute d’un coup toutes les cartes manquantes affichées à votre liste de souhaits.') },
  // Wishes
  'wish.summary': { label: tx('À obtenir'), title: tx('Vos souhaits'), text: tx('Les cartes souhaitées, combien il en reste à obtenir et leur coût estimé au prix Cardmarket.') },
  'wish.cardmarket': { label: tx('Vers Cardmarket'), title: tx('Envoyer vers Cardmarket'), text: tx('Copie les cartes qu’il vous manque pour les coller dans une liste de souhaits Cardmarket.') },
  'wish.wanted': { label: tx('Quantité voulue'), title: tx('Combien en voulez-vous'), text: tx('− et + changent le nombre d’exemplaires voulus ; une carte est « Obtenue » quand vous en possédez assez.') },
  'wish.alert': { label: tx('Alerte prix'), title: tx('Alerte de prix'), text: tx('Fixez un prix : quand la carte passe en dessous sur Cardmarket, un bandeau vert vous prévient.') },
  'wish.empty': { label: tx('Ajouter un souhait'), title: tx('Liste de souhaits'), text: tx('Ouvrez une carte et touchez le cœur pour l’ajouter ici, ou « Tout ajouter aux souhaits » dans Progression.') },
  'wish.filters': { label: tx('Filtres'), title: tx('Le panneau de filtres'), text: tx('Recherche, statut (à obtenir, sous mon prix, sans alerte, obtenues), extensions, domaines et priorité : le statut, les filtres et le tri sont retenus entre deux visites.') },
  'wish.status': { label: tx('Statut'), title: tx('Les statuts'), text: tx('« À obtenir » par défaut ; « Sous mon prix » montre les cartes dont la cote est passée sous ton alerte (liseré vert), « Sans alerte » celles sans prix d’alerte, « Obtenues » celles que tu possèdes assez.') },
  'wish.priority': { label: tx('Priorité'), title: tx('La priorité'), text: tx('★ Un jour, ★★ Bientôt, ★★★ Urgent : le tri « Priorité » les met en premier, et elles se règlent aussi dans l’onglet ♥ Souhait de la carte.') },
  'wish.row': { label: tx('Une ligne'), title: tx('La ligne de souhait'), text: tx('Un clic sur l’image ou le nom ouvre la carte (onglet ♥ Souhait) ; ＋ ouvre le panneau d’ajout, ♥ retire le souhait (avec « Annuler »).') },
  'wish.swipe': { label: tx('Balaie'), title: tx('Actions au doigt'), text: tx('Sur téléphone, balaie une ligne vers la gauche pour révéler « ＋ Obtenue » et « ♥ Retirer » ; touche la ligne pour ouvrir la carte et régler quantité, alerte et priorité.') },
  'wish.basket': { label: tx('Le panier'), title: tx('À acheter dans cette sélection'), text: tx('Le nombre d’exemplaires manquants et leur coût sur les lignes visibles, avec « Copier la liste » et « Envoyer vers Cardmarket ». Sur téléphone, le bouton ouvre le détail du panier.') },
  // Scanner
  'scan.modes': { label: tx('Mode de scan'), title: tx('Mode de scan'), text: tx('Photos : glissez une ou plusieurs photos. Webcam ou caméra : une carte à la fois. Grille : une page de classeur entière.') },
  'scan.place': { label: tx('Où ranger'), title: tx('Ranger dans'), text: tx('Choisissez une boîte ou un deck : les cartes scannées y seront rangées. Un classeur garde aussi la page et la case.') },
  'scan.lang': { label: tx('Langue des cartes'), title: tx('Langue des cartes'), text: tx('La langue imprimée sur les cartes que vous scannez (FR ou EN).') },
  'scan.search': { label: tx('Carte non reconnue'), title: tx('Chercher une carte'), text: tx('Une carte abîmée ou non reconnue ? Cherchez-la par son nom.') },
  'scan.pending': { label: tx('À ajouter'), title: tx('La liste « À ajouter »'), text: tx('Les cartes reconnues attendent ici : vérifiez langue, état, foil ou quantité, puis « Tout ajouter à la collection ».') },
  'scan.grid.mode': { label: tx('Détection des cartes'), title: tx('Grille : auto ou lignes × colonnes'), text: tx('Auto : la caméra repère toutes les cartes qu’elle trouve. Lignes × colonnes : le scan ne part que quand toutes les cases de la grille sont remplies — s’il en manque une, aucune photo n’est prise et la case manquante est indiquée (L·C).') },
  'scan.grid.size': { label: tx('Lignes × colonnes'), title: tx('Régler la grille'), text: tx('Steppers 1–5 lignes et 1–6 colonnes, raccourcis (Classeur 3 × 3, 3 × 4, 2 × 2, 2 × 4, 1 × 5) ; le réglage est retenu d’une session à l’autre. En classeur, la pochette notée vient de cette grille.') },
  'scan.session': { label: tx('Session'), title: tx('La vue Session'), text: tx('La dernière carte scannée se pose en grand sur la pile, avec « nouvelle ! » si vous ne l’aviez pas, les compteurs de session (cartes, valeur ajoutée, justes du 1er coup) et la bande des cartes. Activée d’office avec « Mains libres ».') },
  // Card sheet
  'card.lang': { label: tx('FR / EN'), title: tx('Langue de la fiche'), text: tx('Affichez le nom et le texte en français ou en anglais.') },
  'card.tabs': { label: tx('Infos, prix, exemplaires'), title: tx('Les onglets'), text: tx('Infos (texte, impressions, rulings), Prix (Cardmarket et évolution) et Ma collection (vos exemplaires, promos).') },
  'card.count': { label: tx('Mes exemplaires'), title: tx('Dans ma collection'), text: tx('Le nombre d’exemplaires dans la langue affichée : − en retire un (avec « Annuler »), + en ajoute un.') },
  'card.wish': { label: tx('Souhaits'), title: tx('Liste de souhaits'), text: tx('Ajoutez la carte à vos souhaits ; vous pouvez y fixer un prix d’alerte.') },
  'card.wishtab': { label: tx('♥ Souhait'), title: tx('L’onglet ♥ Souhait'), text: tx('Quantité voulue, prix d’alerte (champ, −10/−20/−30 % ou Aucune), jauge, priorité ★, « Retirer des souhaits », « ＋ J’en ai obtenu une » et Cardmarket. L’onglet Prix montre la ligne verte de ton alerte.') },
  'card.prints': { label: tx('Autres impressions'), title: tx('Impressions et variantes'), text: tx('Toutes les versions de la carte (alternative, signature, promo…) avec leur prix ; touchez-en une pour l’ouvrir.') },
  'card.rulings': { label: tx('Rulings'), title: tx('Rulings'), text: tx('Les questions fréquentes sur la carte : touchez une question pour lire la réponse.') },
  // PC: Salle du trésor, set page, Chronique, card sheet « Reliquaire », Atelier
  'collection.hero': { label: tx('Ta collection'), title: tx('La salle du trésor'), text: tx('Ta pièce maîtresse, les chiffres de ta collection et ta valeur : un clic sur la carte l’ouvre en grand.') },
  'collection.portals': { label: tx('Extensions'), title: tx('Les portails'), text: tx('Chaque portail se remplit d’or selon les cartes que tu possèdes. Un clic ouvre la page de l’extension.') },
  'collection.shelves': { label: tx('Étagères'), title: tx('Les étagères'), text: tx('Tes derniers ajouts, puis une étagère par extension. « Voir tout » ouvre la page de l’extension ou la chronique.') },
  'set.ribbon': { label: tx('Ruban de complétion'), title: tx('Le ruban'), text: tx('Un trait par carte : or si tu l’as, sombre sinon. Clique un trait pour aller à la carte.') },
  'set.grid': { label: tx('Les cartes'), title: tx('Toute l’extension'), text: tx('Les cartes manquantes sont des alvéoles vides : ＋ l’ajoute à ta collection, ♥ à tes souhaits.') },
  'journal.timeline': { label: tx('Frise'), title: tx('La chronique'), text: tx('Tes ajouts jour après jour, avec leur valeur ; clique une barre de l’histogramme pour aller à ce jour.') },
  'card.forge': { label: tx('Ajouter à ma collection'), title: tx('Ajouter à ma collection'), text: tx('Choisis langue, quantité, finition, état et rangement, puis ajoute les exemplaires d’un coup.') },
  'card.nav': { label: tx('Cartes voisines'), title: tx('Changer de carte'), text: tx('Flèches ← →, un clic sur une carte voisine ou un glissé de la carte : la suivante jaillit du portail.') },
  'card.swipe': { label: tx('Balaie'), title: tx('Changer de carte au doigt'), text: tx('Sur la scène de la carte, balaie à gauche ou à droite : la carte suivante jaillit du portail.') },
  'card.sheet': { label: tx('La feuille'), title: tx('Le dossier de la carte'), text: tx('En bas, la feuille du dossier : tire la poignée vers le haut pour lire tous les onglets (Infos, Ma collection, Prix, Impressions, Rulings).') },
  'cards.facets': { label: tx('Filtres'), title: tx('Le panneau de filtres'), text: tx('Extensions, domaines, énergie, puissance, rareté et types en icônes : chaque filtre écrit sa clé dans la recherche.') },
  'cards.filtersheet': { label: tx('Filtres'), title: tx('La feuille de filtres'), text: tx('Possession, boosters, runes, ronds d’énergie, hexagones de puissance, gemmes, types et tri : les filtres s’appliquent en direct, le bouton du bas indique le nombre de résultats.') },
  'cards.size': { label: tx('Taille des cartes'), title: tx('Taille des cartes'), text: tx('Agrandis ou réduis les cartes de la grille ; ton choix est retenu.') },
  'cards.grouped': { label: tx('Impressions'), title: tx('Regrouper les impressions'), text: tx('Une seule tuile par carte avec le nombre d’impressions ; désactivé, chaque impression a sa tuile.') },
  'collection.wish': { label: tx('Souhaits'), title: tx('Vos souhaits'), text: tx('Le cœur en haut de la Collection ouvre ta liste de souhaits (aussi dans « Plus »).') },
  // Decks, value, settings
  'decks.new': { label: tx('Nouveau deck'), title: tx('Créer un deck'), text: tx('Commencez un deck : choisissez la Légende, puis ajoutez des cartes de votre collection ou non.') },
  'value.total': { label: tx('Valeur'), title: tx('Valeur de la collection'), text: tx('La valeur de vos cartes au prix Cardmarket, et son évolution jour après jour.') },
  'value.filters': { label: tx('Filtres'), title: tx('Les filtres de la vitrine'), text: tx('Recherche, « Afficher » (hausses, baisses, prix payé, foils, sans prix), extensions et raretés : la grille ne montre que ce qui correspond. Retenu entre deux visites.') },
  'value.chart': { label: tx('Courbe'), title: tx('La courbe de valeur'), text: tx('La valeur de la collection sur 3 mois ; touchez-la pour la grande courbe (1 / 3 / 6 mois, tout).') },
  'value.tile': { label: tx('Les cartes'), title: tx('Une tuile = une carte et une finition'), text: tx('Prix sur le bord inférieur (« ≈ » = estimé, « sans prix » = inconnu), flèche de variation 7 jours, ×n exemplaires, total et plus-value. Touchez pour ouvrir la fiche.') },
  'value.selection': { label: tx('Sélection'), title: tx('Valeur de la sélection'), text: tx('Ce que valent les cartes actuellement affichées, et leur part dans la collection.') },
  'content.cards': { label: tx('Nouvelles cartes'), title: tx('Cartes'), text: tx('« Rechercher » trouve les nouvelles cartes et impressions ; rien n’est installé sans votre accord.') },
  'content.prices': { label: tx('Prix'), title: tx('Prix Cardmarket'), text: tx('« Actualiser » télécharge les prix tout de suite, sans attendre la mise à jour quotidienne.') },
  // Réglages « Hexagones »
  'settings.grid': { label: tx('Les hexagones'), title: tx('Les sections en hexagones'), text: tx('Chaque réglage est un hexagone avec sa ligne d’état : pastille verte = tout va bien, orange = quelque chose à faire (mise à jour, sauvegarde, appairage…). Touchez pour ouvrir la section.') },
  'settings.search': { label: tx('Chercher'), title: tx('Chercher un réglage'), text: tx('La recherche porte sur le nom des sections, leur état et leurs mots-clés ; Entrée ouvre le premier résultat.') },
  // Boîtes « Étagère »
  'boxes.shelf': { label: tx('L’étagère'), title: tx('Les rangements en objets'), text: tx('Boîtes (3 cartes qui dépassent) et classeurs (couverture colorée), avec le nombre de cartes et leur valeur. Touchez pour ouvrir le contenu.') },
  'boxes.unplaced': { label: tx('Sans emplacement'), title: tx('Les cartes sans rangement'), text: tx('La tuile rose : les exemplaires qui n’ont ni boîte, ni deck, ni prêt. Ouvrez-la pour les ranger.') },
  'boxes.store': { label: tx('Ranger ici'), title: tx('Ranger des cartes'), text: tx('Coche les exemplaires sans emplacement à mettre dans ce rangement ; « Annuler » est proposé après.') },
  // Univers Jeux : QG et changement d'univers (PLAN-jeux-arene.md)
  'qg.hero': { label: tx('Deck du moment'), title: tx('Le deck du moment'), text: tx('Le deck le plus joué ces 14 derniers jours (sinon le dernier modifié) : sa Légende, sa légalité, son bilan, et « Lancer une partie » / « Feuille PDF ».') },
  'qg.pin': { label: tx('Afficher à l’ouverture'), title: tx('Le deck de l’écran d’ouverture'), text: tx('Épingle ce deck : c’est lui que montre le côté Jeux de l’écran de choix au lancement. Sans épingle, le deck du moment ; sans aucun deck, une Légende au hasard.') },
  'qg.next': { label: tx('Prochain match'), title: tx('Le prochain match'), text: tx('Ta prochaine soirée (mémorisée sur cet appareil) : l’adversaire du dernier duel, le compte à rebours, le lieu et le format. « Prévoir une soirée » l’édite.') },
  'qg.legends': { label: tx('Mes Légendes'), title: tx('Tes Légendes les plus jouées'), text: tx('Top 5 par nombre de parties, avec leur taux de victoire en barres inclinées.') },
  'qg.matchups': { label: tx('Matchups'), title: tx('Tes adversaires les plus fréquents'), text: tx('Les 5 Légendes adverses que tu rencontres le plus, avec le bilan contre chacune.') },
  'qg.form': { label: tx('Forme'), title: tx('Tes 10 dernières parties'), text: tx('Une barre par partie : pleine hauteur en cyan pour une victoire, à 38 % en rose pour une défaite.') },
  'universe.switch': { label: tx('Changer d’univers'), title: tx('Collection ⇄ Jeux'), text: tx('Le bouton « JEUX » (en haut à droite, sur PC comme sur téléphone), le bouton « COLLECTION » côté Jeux ou Ctrl+J passent à l’autre univers avec le passage « Volet ». L’app rouvre sur le dernier univers et le dernier onglet vus.') },
  // Jeux — pages du PLAN-jeux-pages.md (maquettes jeux/arene-pages.html / arene-mobile.html)
  'jeux.tournois': { label: tx('Tournois'), title: tx('Organiser une soirée en suisse (Bo3)'), text: tx('Un PC ou un téléphone héberge : appariements suisses, minuteur, saisie des résultats 2-0 / 2-1 / 1-2 / 0-2, classement avec départage OMW%. Chaque résultat est aussi enregistré dans Matchs.') },
  'jeux.meta': { label: tx('Méta'), title: tx('La méta de ton Cercle'), text: tx('Tier list S/A/B/C de tes Légendes (présence, victoires, tendance), matchups et liste type. « COPIER » crée le deck dans Decks, « ♥ MANQUANTES » les envoie aux Souhaits. Le volet « Monde » lit les résultats des tournois publics (RiftAtlas).') },
  'jeux.monde.refresh': { label: tx('Actualiser le monde'), title: tx('Lire les sources en ligne (PC)'), text: tx('Depuis l’app PC, une lecture au plus toutes les 6 h des pages publiques retenues par l’étude (RiftAtlas, site officiel, riftbound.org) — lecture seule, jamais de contournement d’un refus. Le résultat est mis en cache et partagé au téléphone à la synchro.') },
  'jeux.monde.lu': { label: tx('Dernière lecture'), title: tx('Date de la dernière lecture'), text: tx('La date de la dernière lecture des sources « monde » mises en cache dans l’app.') },
  'jeux.salle.host': { label: tx('Héberger une salle'), title: tx('Ce PC héberge le tournoi'), text: tx('Le PC crée la salle (code à 6 caractères + QR avec son adresse LAN) sur son serveur local : appariements suisses Bo3, minuteur, résultats en direct. Les appareils du même Wi-Fi rejoignent en scannant le QR. Rien ne sort du réseau local.') },
  'jeux.salle.scan': { label: tx('Rejoindre une salle'), title: tx('Scanner le QR du PC hôte'), text: tx('Depuis le téléphone, scanne le QR affiché par le PC hôte (ou saisis code + adresse) : ta table, la saisie de ton résultat Bo3 et le classement en direct. À la clôture, tes matchs sont enregistrés dans Matchs.') },
  'jeux.cercle': { label: tx('Cercle'), title: tx('La ligue entre amis'), text: tx('Classement Elo calculé sur chaque appareil à partir des matchs et des sceaux échangés (fichier .rmsceau ou QR), matrice des rivalités, némésis. L’Elo se remet à zéro à la main.') },
  'jeux.actus': { label: tx('Actus'), title: tx('Banlist, officiels, monde, Cercle'), text: tx('Un fil filtrable lu en ligne en lecture seule (rien n’est envoyé) : annonces officielles, spoilers, résultats de tournois (sources « monde » lues depuis le PC) + les nouvelles du Cercle, avec les pastilles « te concerne », le calendrier et les sources.') },
  'jeux.codex': { label: tx('Codex'), title: tx('Mots-clés, rulings, arbitrage'), text: tx('Les mots-clés des vraies cartes avec leur texte de rappel, les rulings FR/EN cherchables, et l’arbitrage express : deux cartes → les rulings qui les concernent. 100 % local.') },
  'jeux.codex.regles': { label: tx('Règles officielles'), title: tx('Les documents de règles de Riot'), text: tx('L’onglet « Règles officielles » liste le Rules Hub de playriftbound.com (Core Rules, Tournament Rules, légalité) avec la date de révision ; les PDF s’ouvrent dans le navigateur. Lu depuis l’app PC (couche « monde »), partagé au téléphone à la synchro.') },
};

/** Page → the order of its tour (ids missing on screen are skipped). */
export const TOURS = {
  collection: ['collection.hero', 'collection.portals', 'collection.shelves', 'collection.wish', 'collection.views', 'collection.add', 'collection.search', 'collection.sort', 'collection.filters', 'collection.card', 'collection.layout', 'collection.io', 'collection.select', 'universe.switch'],
  cards: ['cards.search', 'cards.facets', 'cards.filtersheet', 'cards.grouped', 'cards.size', 'cards.filters', 'cards.grid', 'cards.actions'],
  set: ['set.ribbon', 'set.grid'],
  journal: ['journal.timeline'],
  progress: ['progress.set', 'progress.show', 'progress.wishAll'],
  wishlist: ['wish.filters', 'wish.status', 'wish.priority', 'wish.summary', 'wish.wanted', 'wish.alert', 'wish.row', 'wish.basket', 'wish.cardmarket', 'wish.swipe', 'wish.empty'],
  scan: ['scan.modes', 'scan.place', 'scan.lang', 'scan.search', 'scan.pending', 'scan.grid.mode', 'scan.grid.size', 'scan.session'],
  card: ['card.forge', 'card.nav', 'card.swipe', 'card.sheet', 'card.count', 'card.tabs', 'card.lang', 'card.prints', 'card.rulings', 'card.wish', 'card.wishtab'],
  decks: ['decks.new'],
  value: ['value.total', 'value.filters', 'value.chart', 'value.tile', 'value.selection'],
  settings: ['settings.grid', 'settings.search'],
  boxes: ['boxes.shelf', 'boxes.unplaced', 'boxes.store'],
  content: ['content.cards', 'content.prices'],
  qg: ['universe.switch', 'qg.hero', 'qg.pin', 'qg.next', 'qg.legends', 'qg.matchups', 'qg.form'],
  tournois: ['jeux.tournois', 'jeux.salle.host', 'jeux.salle.scan'],
  meta: ['jeux.meta', 'jeux.monde.refresh', 'jeux.monde.lu'],
  cercle: ['jeux.cercle'],
  actus: ['jeux.actus'],
  codex: ['jeux.codex', 'jeux.codex.regles'],
};

const SEEN_KEY = 'rb.helpSeen';
function readSeen() {
  try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export const tourSeen = (page) => readSeen().includes(page);
export function markTourSeen(page) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), page])])); } catch { /* private mode */ }
}
/** Settings → Help → « Revoir les explications ». */
export function resetTours() {
  try { localStorage.removeItem(SEEN_KEY); } catch { /* ignore */ }
  emit();
}

// ─── Current page (a stack: the card sheet sits on top of its page) ──────
let stack = [];
const listeners = new Set();
function emit() { for (const l of listeners) l(); }
export const currentHelpPage = () => stack.at(-1) || null;
export function onHelpChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** The page shown now (DesktopApp, App, CardZoom). */
export function useHelpPage(page) {
  useEffect(() => {
    if (!page) return undefined;
    const entry = page;
    stack = [...stack, entry];
    emit();
    return () => {
      const i = stack.lastIndexOf(entry);
      if (i >= 0) stack = [...stack.slice(0, i), ...stack.slice(i + 1)];
      emit();
    };
  }, [page]);
}

// ─── Requests from the « ? » buttons ──────────────────────────────────────
const requests = new Set();
/** 'mode' (label every button) or 'tour' (the page's tour). */
export function requestHelp(kind) { for (const r of requests) r(kind); }
export function onHelpRequest(fn) { requests.add(fn); return () => requests.delete(fn); }

/** Visible elements marked for `ids` (in that order), or every marked one. */
export function helpTargets(ids = null) {
  if (typeof document === 'undefined') return [];
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  };
  const all = [...document.querySelectorAll('[data-help]')].filter(el => HELP[el.dataset.help] && visible(el));
  if (!ids) {
    const seen = new Set();
    return all.filter(el => !seen.has(el.dataset.help) && seen.add(el.dataset.help));
  }
  return ids.map(id => all.find(el => el.dataset.help === id)).filter(Boolean);
}
