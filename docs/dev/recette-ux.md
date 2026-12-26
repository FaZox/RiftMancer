### Recette UX Test (2026-12-11)

- QG PC/téléphone : `ArenaQG.jsx` rend un accueil unique `.qg-empty`, plein rang de grille. Le bouton de création appelle `onCreateDeck()` sans transmettre l’événement React. Les statistiques apparaissent selon leur propre source.
- Dernière soirée : `arena.latestEvening()` sélectionne une archive par ID ; le QG relit cet ID au clic et ouvre `ChroniqueSheet` avec `useCercle`. Un match nommé sans archive ouvre Matchs ; un événement futur ne sert pas d’historique.
- Listes monde : `copyWorldDeck()` enregistre et retourne le deck ; `copyAndOpenWorldDeck()` demande ensuite `requestOpen({kind:'deck',id})`. Les deux racines naviguent vers l’éditeur pour cette demande. `LegendTipsHost` conserve les options de création/ouverture reçues ; ne jamais forcer `create:true` pour un ID existant.
- Quantités publiées : `deckCollectionSummary()` consomme une réserve restante par `groupKey` entre main et side. Les zones spéciales gardent leur comptage existant. `DeckOwnershipSummary.jsx` distingue requis, couverts, manquants et inconnus. Le comparatif `LegendDeckAnalysis` conserve noms de cartes et en-têtes dans sa région défilante.
- Scanner photo : `resolveMatchCardData()` consulte aussi le catalogue pour une correction manuelle hors des trois suggestions ; sinon l’ajout groupé perd l’exemplaire corrigé.
- Secours : Recharger désactivé pendant un export ; `.psc-veil` différé en présence de `[data-rescue-screen]`. Le choix reprend quand l’écran fonctionne.
- E2E : `npm run test:e2e` lit `dist/`, crée une partition éphémère par scénario et utilise le rendu Electron hors écran pour éviter les captures du frame précédent. Les pages attendent le choix du profil, le contenu propre et la fin du splash. Diagnostic au premier secours avec étape et détail.
- `tests/e2e/rescue/` est compilé séparément par `scripts/e2e.mjs` dans `test-results/ux-plan/rescue-app` : vraie boundary + export différé de test, jamais livré dans l’application.
- `node scripts/test-installed-ux.mjs` teste l’exécutable TEST installé avec un `RIFTBOUND_DATA_DIR` temporaire : sauvegarde/restauration SQLite, IDs, impressions et zones. Il ferme son propre processus. Ne pas utiliser les données personnelles pour cette recette.
- Journaux et captures dans `test-results/ux-plan/` et `test-results/e2e/`.

### Lots 01–12 du plan UX (2026-12-13)

- Titres de decks : `lib/deckPresentation.js` + `components/common/DeckTitle.jsx` (nom enregistré jamais modifié). QG « Entre amis » PC : classe `qg-friends-desktop`.
- Navigation : demandes `buildable` et `deckImport` (`lib/navRequest.js`). Suggestions : `buildableGroup` (`lib/buildableDecks.js`).
- Scan : `lib/scanSummary.js` + `components/common/ScanSummary.jsx`. Souhaits et emplacements : `lib/deckWishes.js`.
- Reste à faire : pistes de travail filtrées (06), diagnostic caméra/ONNX (09A), décomposition de la valeur (11B), recette R01–R18 complète et Android (13).
- Fait (L7b, 2026-12-25) : étiquettes et fréquences du journal (`lib/matchTags.js`, fiche match et bilan) ; regroupement des fiches Légendes déjà assuré par `legendCatalog()`.
