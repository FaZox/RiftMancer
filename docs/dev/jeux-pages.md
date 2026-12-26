# Pages Jeux : navigation, accueil, liens

Autres fiches : `jeux-decks.md` (decks, versions, conseils, planche), `jeux-meta.md` (monde, actus, codex), `jeux-soirees.md` (tournois, salle, Cercle, chronique), `jeux-univers.md` (identité visuelle).

## Navigation
- Mêmes 5 onglets, mêmes noms, aucun verrou dans les deux modes (24/12/2026).
- PC (`src/desktop/ArenaShell.jsx`) : Accueil · Jouer · Decks · Cercle · Méta ; « Plus » = Légendes, Actus, Règles.
- Téléphone : Accueil · Decks · Table (centre) · Jouer · Méta ; « Plus » = Cercle, Règles (`MoreTab.jsx` → `src/components/jeux/*Tab.jsx`).
- Hubs « Jouer » (`JouerPage.jsx`, `PhoneHub.jsx` : Saisie, Historique, Stats, Tournois, + Compétition en `compet`) et « Méta » (`MetaHubPage.jsx`).
- Ids et routage : `TABS_PC.jeux` (`src/lib/universe.js`), `DesktopApp.jsx`.
- `gameNavigation.js` répartit entre barre et Plus ; `startIntent.js` traduit les choix de l'accueil en destinations PC et téléphone.

## Accueil (QG)
- `ArenaQG` (PC et téléphone) orchestre `QGDeckHero`, `QGUpcomingEvent`, `PlayerGuide`, `EventDialog` (`src/components/jeux/`). Le compteur se met à jour dans son composant.
- `readNextEvent(storage, style)` / `writeNextEvent` : `rf_next_event` (soirées), `rf_next_tournament` (compétition). Dates vérifiées par `eventDate.js`.
- Tournoi local : associe le deck à sa liste et à sa version courante ; `playerReview.js` signale une modification sans écraser la préparation.
- QG compet : une action principale (`nextStep`, ou `fix` si deck non conforme), pied `.qg-foot`.
- `DidYouKnow` (main de départ, match-ups, classeur ; une par jour, masquable, `rm.tip.v1`) et `LastBackup` (composant de la barre Collection).
- `StarterPicker.jsx` (« J'ai ce starter », annulable) et `TonightPanel.jsx` (mode `amis`, « Ce soir ») ; `rankBuildable` accepte `entry.deck`.
- Starters : `src/lib/starterDecks.js` (`startersFromSealed`) lit les listes de `public/data/sealed-catalog.json` (7 decks à une Légende ; les coffrets « Showdown » à deux Légendes sont écartés) ; `rankTonight` les classe.
- `SessionReview` (Matchs) regroupe les résultats d'un même événement espacés de 90 min au plus.

## Pages
- PC (`src/desktop/pages/jeux/`) : `TournoisPage`, `MetaPage`, `ActusPage`, `CodexPage`, `CerclePage`.
- Téléphone (`src/components/jeux/`) : `MetaTab`, `TournoiTab`, `CercleTab`, `ActusTab`, `CodexTab`.
- Vues partagées : `cercleViews.jsx`, `tournoiViews.jsx`, `metaViews.jsx`, `actusViews.jsx`, `codexViews.jsx` ; briques `bits.jsx` (`.jp-pp`, `.jp-av`, `.jp-chip`, onglets inclinés).
- QR : lib `qrcode` (génération), `QrScanner.jsx` / `jsqr` (scan).

## Style
- `src/styles/arena-pages.css` puis `src/styles/arena-pages/arena-pages-N.css`, dans l'ordre par `main.jsx` ; classes `.jp*` sous `[data-universe="jeux"]` ; `.jp.cols` = colonne téléphone.
- Champs (`src/styles/arena-fields.css`) : toute saisie porte `input-field` (libellé dessus `tf-field`, à côté `tf-field tf-inline`), jamais `bg-rift-800 border…`.
- CSS et textes EN par lot : `src/styles/arena-pages/refonte-<lot>.css`, `src/i18n/en/refonte-<lot>.js`.
- Portraits de Légende cadrés sur la tête : `artVars(id)` (`src/lib/legendFocus.js`, `--fx/--fy`).
- `DuelPoster.jsx` + `arene-duel.css` : `LegendArt` (`--at` = hauteur du visage, monogramme sans Légende), `DuelPoster` (némésis, rivalité), `RivalWall` (un par adversaire). `CercleLayout wide` (PC) ; `DeckRack` (PC, `.few` jusqu'à 4 decks).
- `LegendArt` cadre aussi Méta (`WorldMetaSummary`) et le compteur (`ScoreCounter`) ; l'écran d'entrée (`threshold.css`) recopie la règle `::before` avec `artVars(id)`.

## Maquettes
`archive/maquettes/jeux/` : `arene-pages.html` (PC), `arene-mobile.html` (téléphone), `ergonomie-arene.html` (refonte du 18/12), `actus-maquettes.html` (fil d'actus).

## Tests
Libs pures enregistrées dans `scripts/run-tests.mjs`. Parcours : `node --test tests/playerJourneys.test.mjs tests/playedVersion.test.mjs` ; `tests/playerReview.test.mjs` ; e2e « QG neuf ».
