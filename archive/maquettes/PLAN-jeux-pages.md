# Jeux : pages Méta, Tournois, Cercle, Actus, Codex (PC + téléphone)

> Préparé le 2026-11-29. **Implémenté le 2026-11-30** (hôte téléphone : serveur Java, testé sur téléphone, écran éteint 5 min ; reste la persistance de la salle et les fixtures `worldSources`, voir `ETUDE-hebergement-telephone.md` § 7 quater) : navigation + les 5 pages (PC : onglets Arène ; téléphone : depuis « Plus » côté Jeux), fidèles aux maquettes citées, sur données locales (Codex 100 % local, Cercle/Elo/sceau, Tournois suisses Bo3 en local, Actus banlist + contenu + Cercle, Méta « Mon Cercle »). « Monde » est branché sur les sources retenues par l'étude § 2 (rapport `ETUDE-sources-jeux.md`, 2026-11-30 : riftatlas.com, playriftbound.com, riftbound.org — lecture seule via le process main PC, cache 6 h, partagé au téléphone à la synchro) ; la salle Wi-Fi est câblée côté PC (§ 5 : hébergement sur le serveur local, QR rejoindre) ; l'hébergement par un téléphone reste l'étude du § 5.
> Ces pages complètent l'univers Jeux (identité Arène, déjà implémentée : `ArenaShell`, QG, Table, Volet).
>
> Maquettes :
> - PC : `archive/maquettes/jeux/arene-pages.html` (#meta, #tournois, #cercle, #actus, #codex) ;
> - téléphone : `archive/maquettes/jeux/arene-mobile.html`.
>
> **Décisions de l'utilisateur (2026-11-29)** :
> - **Tournois en Bo3** ;
> - **un téléphone peut héberger** une soirée, comme un PC ;
> - **Elo remis à zéro à la main**, pas de saisons ;
> - **le Cercle vit à côté d'« Échanges et amis »**, il ne le remplace pas ;
> - **design d'abord, vraies données ensuite** : trouver les sources en ligne (méta Monde, actus) est une **étape d'étude** de ce plan (§ 2). En attendant, les pages tournent sur des données locales ou de démo.
>
> **Contrainte permanente : aucun serveur.** Lecture en ligne autorisée (lecture seule). Entre amis, on échange par fichier, QR ou Wi-Fi local.

---

## 0. Démarrage rapide

Lancer depuis la racine du projet :

```powershell
python -m http.server 5181 --bind 127.0.0.1
```

Puis ouvrir `http://localhost:5181/archive/maquettes/jeux/arene-pages.html` (PC) et `.../arene-mobile.html` (téléphone).

- Sous chaque page PC : ce que fait la page, d'où viennent les données, et les questions restantes.
- Les données de démo (`jeux.js` : `META`, `CIRCLE`, `H2H`, `SWISS`, `MYEVENTS`, `NEWS`, `KEYWORDS`) sont **simulées** : à **traduire** en vraie logique, pas à copier.

---

## 1. Navigation

| Interface | Où vivent les pages |
|---|---|
| PC | Nouveaux onglets dans `src/desktop/ArenaShell.jsx` (`TABS`) : QG · Decks · Matchs · **Tournois · Méta · Actus · Codex · Cercle**. |
| Téléphone | La barre du bas reste QG · Decks · Table · Matchs · Plus. Les 5 pages s'ouvrent depuis **Plus côté Jeux** (`MoreTab.jsx` : remplacer « Méta, tournois… bientôt côté Jeux » par la liste de la maquette, premier téléphone). |
| Univers | `src/lib/universe.js` : ajouter `meta`, `tournois`, `actus`, `codex`, `cercle` à `TABS_PC.jeux` (et au tri par univers), pour que `tabUniverse()` et la navigation globale (Ctrl K, `navRequest`) basculent au bon univers. |

Chaque page est faite en lots indépendants (§ 3 à 7), dans l'ordre du § 8.

---

## 2. Étape d'étude : les sources de données en ligne

> À faire **avant** de brancher Méta « Monde » et Actus. Le reste du plan n'en dépend pas.

### 2.1 Ce qu'il faut trouver
| Besoin | Pour | Exemples à évaluer |
|---|---|---|
| Résultats de tournois publics : listes, Légendes, classements | Méta « Monde » (présence, victoires, tendance, matchups, listes types) | sites de résultats et decklists Riftbound, exports communautaires, API publiques s'il en existe |
| Annonces officielles (banlist, règles, sorties) | Actus | site officiel Riftbound, déjà lu pour la banlist (`src/lib/banUpdate.js`, `RULES_URL`, `ANNOUNCEMENT_URL`) |
| Spoilers de la prochaine extension | Actus | pages d'annonce officielles, galeries de cartes |
| Calendrier (tournois boutique, sorties) | Actus | sites officiels, organisateurs locaux |

### 2.2 Critères pour retenir une source
- **Lecture seule**, sans compte et sans clé privée.
- Conditions d'utilisation qui permettent la lecture automatique (vérifier `robots.txt` et les CGU). Sinon, la source est écartée.
- Format stable : JSON de préférence, sinon une page HTML analysable (comme `banUpdate.js`).
- Fréquence raisonnable : une lecture au plus toutes les 6 heures, avec un cache sur l'appareil.

### 2.3 Livrables de l'étude
- Un court rapport `archive/maquettes/ETUDE-sources-jeux.md` : sources trouvées, exemples de réponses, limites, recommandation.
- Pour chaque source retenue :
  - son hôte ajouté à la liste autorisée (`electron/csp.cjs` → `connect-src`, et l'équivalent réseau Android) ;
  - un module de lecture testable sous Node avec des pages enregistrées (`tests/fixtures/`), sur le modèle de `banUpdate.test.mjs`.
- **Si aucune source ne convient** : la Méta reste en mode « Mon Cercle » seul, et Actus se limite aux sources officielles déjà lues (banlist) et aux nouvelles du Cercle.

### 2.4 Révision des sources (2026-11-30, 2ᵉ étude — rapport `ETUDE-sources-jeux.md` §§ 5 à 8)

Tests réels sur 9 sites (lecture, extraction, fixtures à enregistrer). **La première livraison utilise riftatlas.com et riftbound.org ; cette révision est implémentée le 2026-11-30** (fixtures réelles `tests/fixtures/monde/`, voir `SPEC-sources-monde.md`).

| Besoin | Source principale | Secours / complément | Méthode |
|---|---|---|---|
| Actus officielles | playriftbound.com `/en-us/news/` | — | JSON `__NEXT_DATA__` (137 articles : titre, date, catégorie, résumé) ; garder les chemins `/en-us/news/…`, **ignorer les liens externes** |
| Actus FR + guides | riftboundfrance.fr `/articles` | riftbound.org `/news` (spoilers, produits) | HTML serveur ; JSON-LD `datePublished` sur riftbound.org |
| Tournois (liste, Top 8, méta par Légende) | riftboundfrance.fr `/tournois/<slug>` | openrift.app `/api/v1/meta/events` (JSON), riftatlas.com `/events` | JSON-LD `Event` + HTML ; OpenRift : paginer et **filtrer côté client** `country` / `tier` |
| Decklists | riftboundfrance.fr `/decks/deck-…` (cartes, quantités, cartes bannies) | OpenRift (non vérifié) | HTML ; **« COPIER » du § 7** s'appuie dessus |
| Win rate par Légende | riftatlas.com `/events/<slug>` (déjà calculé) | calcul local depuis les W-L-D d'OpenRift | regex sur texte aplati (fragile) — **soumis à la décision § 10** |
| Catalogue, prix, règles | openrift.app `/api/v1/catalog`, `/prices`, `/rules` (API documentée, sans clé) | — | hors lot Jeux : pistes pour Valeur et Codex |
| Europe / États-Unis | OpenRift (`country` par événement) | riftboundfrance (lieu en texte à mapper) | Europe = 1 seul grand tournoi dans riftboundfrance → OpenRift pour le volume |

**Écartées** : riftdecks.com (interdit les bots IA), piltoverarchive.com (SPA, cartes non extraites), riftbound.gg (méta en JS, anti-IA), mobalytics.gg (403), topdeck.gg (clé API obligatoire + crédit ; seulement en option avancée). Aucun contournement de refus.

Spécification technique détaillée (formats exacts, champs, regex `ALLOWED`, modèle de données, tests) : **`SPEC-sources-monde.md`**.

Règles communes : UA `RiftMancer/<version> (+contact)` (demandé par OpenRift), 1 lecture / 6 h / source avec cache, liste blanche de chemins dans `contentFetch.cjs`, crédits affichés (« Données : OpenRift, Riftbound France »), parseurs purs dans `src/lib/worldSources.js` avec fixtures.

---

## 3. Codex (100 % local) — premier lot

**Données** : catalogue (`card-hashes.json` : textes et mots-clés), `src/lib/rulings.js` et `rulingsFr.js` (rulings FR / EN), `card-texts-fr.json`.
- `src/lib/codex.js` (pur) :
  - `keywords(cards)` : liste des mots-clés `[Mot-clé]` trouvés dans les textes, avec leur nombre de cartes, leur texte de rappel (premier texte entre parenthèses trouvé) et des cartes d'exemple. Même logique que `KEYWORDS` de `jeux.js`, en ignorant les cartes de variante (`groupKey`).
  - `rulingsFor(cardA, cardB)` : les rulings qui citent l'une ou les deux cartes, ou leurs mots-clés communs, triés par pertinence.
- **PC** (`src/desktop/pages/CodexPage.jsx`) : recherche, grille de mots-clés (parallélogrammes), fiche du mot-clé (texte de rappel FR, cartes concernées qui ouvrent le Reliquaire), et **arbitrage express** (deux emplacements de carte → rulings trouvés, sinon « aucun ruling officiel sur ce cas »).
- **Téléphone** (`src/components/jeux/CodexTab.jsx`) : la même chose en colonne. Accessible aussi depuis la **Table** (bouton §, déjà prévu dans la maquette du compteur).
- **L'arbitrage express cite seulement des rulings existants**, sans explication inventée. Point ouvert n° 3.

## 4. Cercle (local + sceau) — deuxième lot

**Données** : tes matchs (`org.matches`), et les **sceaux** reçus de tes amis.
- **Sceau** : `src/lib/sceau.js` (pur).
  - Format versionné, dérivé de `friendLists.js` (`LIST_FORMAT`), extension de fichier `.rmsceau` :
    `{ format:'riftmancer-sceau', version:1, id, name, color, matches:[{date, me, opp, myLegend, oppLegend, result, bo3:[...] }], decks:[publics], doubles, wishes, eloReset:{at} }`.
  - Export par **fichier** (même mécanisme que l'export de liste d'amis) et par **QR** (QR multiples si le contenu est trop gros, ou lien vers le fichier). Import par fichier ou en scannant le QR.
  - Dédoublonnage des matchs vus par les deux joueurs (même date, mêmes joueurs, même résultat).
- **Elo** : `src/lib/elo.js` (pur, **déterministe**, pour que chaque appareil calcule le même classement).
  - K = 32, départ à 1500, matchs triés par date puis par identifiant.
  - Courbe des 12 derniers points, séries en cours.
  - **Remise à zéro manuelle** : bouton « ↺ Remettre l'Elo à zéro », avec une confirmation. Il enregistre `eloReset.at` ; seuls les matchs postérieurs comptent. La date de remise à zéro voyage dans le sceau, et chacun applique la plus récente reçue (point ouvert n° 1).
- **Matrice des rivalités** et **némésis** (adversaire contre qui ton bilan est le pire, au moins 3 matchs).
- **Lien avec « Échanges et amis »** : le Cercle **ne le remplace pas**. Les personnes du Cercle et les amis d'Échanges sont la même liste de personnes (`org.people`). Le sceau complète simplement la liste d'amis.
- **PC** : `CerclePage.jsx` (3 colonnes : classement, rivalités, némésis et sceau). **Téléphone** : `CercleTab.jsx` (colonne).

## 5. Tournois (Wi-Fi local, Bo3) — troisième lot

**Logique pure** — `src/lib/swiss.js` :
- appariements suisses : premier tour au hasard (graine), puis par points, sans revanche si possible, un bye pour un nombre impair ;
- **Bo3** : résultats 2-0, 2-1, 1-2, 0-2 (et 1-1 ou nul si le temps est écoulé) ;
- points 3 / 1 / 0 ; départage par OMW% (avec un minimum de 33 %), puis GW% ;
- nombre de rondes proposé selon le nombre de joueurs (point ouvert n° 2).

**Héberger** (PC **ou téléphone**) :
- **PC** : étendre le serveur local déjà présent pour la synchro (`electron/server.cjs` et `electron/mdns.cjs`) avec une « salle de tournoi » : appariements, minuteur, résultats, mise à jour en direct (WebSocket ou interrogation régulière).
- **Téléphone** : il faut un **serveur local sur Android** (plugin Capacitor : serveur HTTP / WebSocket sur le Wi-Fi, ou un autre mécanisme équivalent). **C'est le point technique le plus risqué** : faire une petite étude (plugin existant ou plugin natif à écrire), puis un prototype, avant le reste du lot.
- **Rejoindre** : un QR qui contient l'adresse locale et un code de salle. Pas de compte ni de serveur extérieur.

**Résultats** : chaque match terminé est enregistré dans **Matchs** de chaque joueur (format Bo3 de `matchStats.js`), ce qui alimente aussi le Cercle.

**Pages** :
- PC `TournoisPage.jsx` (onglets Organiser / Mes tournois / Préparer, comme la maquette) ;
- téléphone `TournoiTab.jsx` (ta table, minuteur, saisie du résultat, classement).

« Préparer » réutilise `deckSheet.js` (feuille PDF) et la règle de légalité (`deckRules.js`).

## 6. Actus — quatrième lot (après l'étude § 2)

- `src/lib/news.js` (pur) :
  - fusion des éléments venant de chaque source (`{ id, kind:'ban'|'spo'|'res'|'off'|'cer', title, text, date, cards, url }`) ;
  - étiquettes « te concerne » : deck touché par la banlist, cartes possédées, cartes souhaitées ;
  - dédoublonnage et tri par date.
- **Sources** :
  - dès maintenant : banlist et règles officielles (déjà lues par `banUpdate.js`), nouvelles du Cercle (sceaux reçus) ;
  - ensuite : celles retenues par l'étude.
- **Fonctions** :
  - ♥ sur les spoilers (vers Souhaits, dès que la carte est au catalogue) ;
  - calendrier (soirées du Cercle de `rf_next_event`, plus les dates des sources) ;
  - interrupteurs pour choisir les sources.
- Le bandeau « En direct » du QG lit aussi `news.js`.

## 7. Méta — cinquième lot

- **Mon Cercle** (sans réseau, faisable tout de suite) : `src/lib/metaStats.js` (pur), calculé à partir des matchs et des sceaux.
  - Pour chaque Légende : présence, victoires, tendance sur 7 jours, matchups.
  - Liste type : deck le plus joué avec cette Légende dans le Cercle.
  - Tier S / A / B / C selon des seuils de présence et de victoires.
- **Monde** : **fait le 2026-11-30** (1ʳᵉ livraison : riftatlas, playriftbound, riftbound.org ; **révision prévue au § 2.4** : riftboundfrance + OpenRift) — sources retenues par l'étude § 2 (`ETUDE-sources-jeux.md`), mises en cache (couche « monde » du catalogue) avec la date de lecture affichée (« Lu le … ») et bouton « Actualiser » (PC).
- **Tournois monde (décisions 2026-11-30, `BRIEF-tournois-monde.md` § 11)** : ligne = vainqueur + top 3 légendes ; détail auto de tous les S/A sur 30 j ; 8 meilleures decklists préchargées (tournois ≥ 2026-11-01) pour afficher « il me manque N cartes » + coût dès la liste ; OpenRift limité aux « competitive » passés ; méta par zone sur 30 j + variation ; win rates dans la vue zone seulement ; mobile = même contenu en pile. Maquettes à faire avant le code.
- **Actions** :
  - « COPIER » crée le deck dans Decks, sur le même chemin que l'import de liste existant (`deckList.js` / `deckCodes.js`) ;
  - « ♥ MANQUANTES » envoie dans Souhaits les cartes manquantes, avec leur quantité, et affiche le coût total (`prices.js`).

---

## 8. Ordre d'implémentation

1. **Navigation** (§ 1) : onglets PC, menu Plus Jeux sur téléphone, `universe.js`. Chaque page affiche d'abord un état vide propre.
2. **Codex** (§ 3) : tout est local, aucune dépendance.
3. **Cercle** (§ 4) : sceau, Elo, remise à zéro, rivalités.
4. **Tournois** (§ 5) : `swiss.js`, puis l'hébergement PC, puis l'**étude et le prototype de l'hébergement sur téléphone**, puis l'hébergement téléphone.
5. **Étude des sources** (§ 2) : rapport et décision.
6. **Actus** (§ 6) : sources officielles et Cercle, puis les sources retenues.
7. **Méta** (§ 7) : Mon Cercle, puis Monde.
8. Après chaque lot :
   - aide (`help.js`), textes anglais (`src/i18n/en.js`), `DEV_NOTES.md` ;
   - `npm test`, lint, puis `npm run desktop:exe:test:install` et l'APK de test.

## 9. Tests
- `tests/codex.test.mjs` : extraction des mots-clés (variantes ignorées) et `rulingsFor`.
- `tests/sceau.test.mjs` : export puis import (aller-retour), version inconnue refusée proprement, dédoublonnage des matchs.
- `tests/elo.test.mjs` : déterminisme (même ordre → même classement sur deux « appareils »), remise à zéro, séries.
- `tests/swiss.test.mjs` : pas de revanche, bye, départage OMW / GW, résultats Bo3.
- `tests/news.test.mjs` et `tests/metaStats.test.mjs` : avec des fixtures.
- E2E :
  - chaque onglet Jeux s'ouvre ;
  - un tournoi à 4 joueurs simulés va jusqu'au classement final ;
  - un sceau exporté puis réimporté donne le même Elo.

## 10. Points ouverts (à demander avant de coder)
1. **Remise à zéro de l'Elo** : elle s'applique à tout le Cercle (elle voyage dans le sceau), ou seulement sur ton appareil ?
2. **Nombre de rondes** : automatique selon le nombre de joueurs (3 rondes jusqu'à 8 joueurs, 4 jusqu'à 16), ou choisi à chaque soirée ?
3. **Codex, arbitrage express** : seulement des rulings existants (proposé), ou aussi une explication rédigée ?
4. **Actus** : notification sur le téléphone quand la banlist touche un de tes decks ?
5. **Codex** : faut-il aussi les règles complètes (document officiel) ?
6. ~~**Méta « Monde »** : win rates par Légende ou résultats factuels ?~~ **Tranché le 2026-11-30 : les win rates sont affichés** (avec taille d'échantillon, mention « Top 200 » et interrupteur) — spécification technique complète dans `SPEC-sources-monde.md`.
