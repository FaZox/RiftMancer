# DEV_NOTES.md – Référence technique pour RiftMancer

> **Fichier dédié à l'IA et aux développeurs** – Contient uniquement les informations techniques essentielles.
> **Ne pas supprimer** : Utilisé pour économiser des tokens lors des futures sessions.

---

## 📌 **Référence rapide**
| Besoin | Fichier/Commande | Emplacement |
|--------|------------------|-------------|
| **Build PC** | `npm run desktop:exe` | `release/RiftMancer Setup <version>.exe` |
| **Build PC Test** | `npm run desktop:exe:test` | `release/RiftMancer Test Setup <version>.exe` |
| **Build + install PC Test (silencieux)** | `npm run desktop:exe:test:install` | idem + install `/S` dans `%LOCALAPPDATA%\Programs\RiftMancer Test` |
| **Build Android** | `npm run android:apk` | `release/RiftMancer.apk` |
| **Modèles IA** | YOLO + DINOv2 | `public/models/` |
| **Cartes** | Images + hashes | `public/cards/`, `public/card-hashes.json` |
| **Données PC** | SQLite | `%APPDATA%\riftmancer\collection.sqlite` |
| **Données Test** | SQLite | `%APPDATA%\riftmancer-test\collection.sqlite` |
| **Port Sync Prod** | Serveur | **47321** |
| **Port Sync Test** | Serveur | **47322** |

---

## 🏗️ **Architecture du projet**

### Dossiers clés
```text
RiftMancer/
├── src/                      # Code source (React)
│   ├── desktop/              # Interface PC (Electron)
│   │   └── DesktopApp.jsx    # Point d'entrée PC
│   ├── App.jsx               # Point d'entrée Mobile
│   ├── components/           # Composants UI (partagés PC/Mobile)
│   ├── hooks/                # Logique métiers (useAppController, useCollection, useWishlist...)
│   ├── lib/                  # Utilitaires
│   │   ├── cardMatcher.js    # Moteur de reconnaissance (couleur + IA)
│   │   ├── yoloDetector.js   # Détection YOLO11s-pose
│   │   ├── aiRecognizer.js   # Reconnaissance DINOv2
│   │   ├── fingerprint.js     # Empreinte couleur (16x16 grid)
│   │   ├── syncClient.js     # Client de sync (Mobile)
│   │   ├── syncProtocol.js   # Protocole de sync (chiffrement, format)
│   │   ├── collectionDB.js    # Gestion IndexedDB (Mobile)
│   │   ├── prints.js / variants.js  # Variantes d'une carte (lien `oracle`)
│   └── i18n/                 # Traductions (FR/EN)
│
├── electron/                  # Backend PC (Node.js)
│   ├── main.cjs              # Processus principal Electron
│   ├── server.cjs             # Serveur de sync local
│   ├── store.cjs             # Gestion SQLite (PC)
│   ├── prices.cjs             # Récupération prix Cardmarket
│   ├── backups.cjs           # Sauvegardes automatiques
│   ├── syncCrypto.cjs        # Chiffrement (AES-256-GCM, HMAC-SHA256)
│   └── mdns.cjs              # Découverte réseau (mDNS)
│
├── android/                   # Projet Capacitor (Android)
│   └── capacitor.config.json # Configuration Capacitor
│
├── public/                    # Ressources statiques
│   ├── cards/               # Images des cartes (WebP, 2048px)
│   │   └── thumbs/          # Miniatures (300px)
│   ├── models/               # Modèles IA (ONNX)
│   │   ├── yolo11s-pose-riftbound-dyn.onnx  # Détection (float32, input variable)
│   │   └── dinov2s-ft-fp16.onnx             # Reconnaissance (DINOv2-small, 168x168px)
│   ├── card-hashes.json      # Catalogue + fingerprints couleurs
│   ├── sym/                  # Symboles du jeu : runes de domaines, gemmes de rareté, icônes de types (type-*.png)
│   └── ort/                  # ONNX Runtime WASM
│
├── scripts/                   # Scripts utilitaires
│   ├── make-icons.mjs        # Génération icônes app
│   ├── desktop-exe.mjs        # Build installeur PC
│   ├── android-apk.mjs       # Build APK Android
│   └── build-mobile.mjs      # Build web pour mobile
│
└── release/                   # Sortie des builds
    ├── RiftMancer Setup <version>.exe   # Installeur PC **production**
    ├── RiftMancer Test Setup <version>.exe # Installeur PC **test**
    └── RiftMancer.apk                   # APK Android
```

### Interface PC : Cartes, Collection, Souhaits, fiche carte (refonte 2026-11)
Les maquettes et plans de design sont archivés dans `archive/maquettes/` (exclus de la version publique, comme avant).
Plan de référence : `archive/maquettes/PLAN-refonte-cartes-collection-zoom.md` (maquette : `archive/maquettes/reference-cartes-collection-zoom.html`). Android suit le même design depuis la branche `feat/refonte-mobile` (plan `archive/maquettes/PLAN-mobile-cartes-collection-zoom.md`, maquette `archive/maquettes/mobile-reference.html`) — voir la section « Interface mobile » ci-dessous.

**Cartes « Atelier »** — `src/desktop/pages/CardsPage.jsx`
- Panneau de filtres toujours visible, 262 px : `src/components/cards/AtelierFilters.jsx` (recherche, possession, boosters, runes, ronds d'énergie, hexagones de **puissance**, gemmes, types avec nombres). Chaque bouton écrit dans la ligne de recherche (`src/lib/cardQuery.js` : `toggleOption`, `setSelection`) : syntaxe et filtres restent une seule chose.
- Barre de résultats : nombre, filtres actifs (`ActiveChips`), tri, curseur de taille (`view.tile`, 120–240 px, dans `DEFAULT_VIEW` de `useCardsBrowser.js`), menu ⋯ (manquantes → souhaits, regrouper les impressions). Plus d'export CSV, plus de sélection multiple, plus de « griser les manquantes ».
- Tuile `src/components/cards/CardTile.jsx` : toujours en couleur, quantité (hexagone), ＋ (ouvre la fiche avec le panneau d'ajout) et ♥ au survol, nom complet (`displayName` de `cardLocale.js` : « Jinx, Demolitionist »). Rendu progressif (120 tuiles par pas, `IntersectionObserver`) + `content-visibility: auto`.
- Clic = fiche « Reliquaire » avec la liste des résultats (±30 cartes autour de la carte cliquée).

**Fiche « Reliquaire »** — `src/components/collection/CardReliquary.jsx` (+ `reliquaryFx.js`, `AddCopiesPanel.jsx`, `useReliquary.jsx`)
- Mêmes props que `CardZoom` + `list` (ids), `forge`, `onAddCopies`, `org`. Les pages l'utilisent via le hook `useReliquary` : `open(id, { list, forge })` + `element`. ⚠️ `byCard={wishlist.byCard}` est passé par le hook (piège du cœur des souhaits).
- Autel (carte 330 px, tilt/holo, 4 hexagones hors de la carte), carrousel des voisines, effet **Portail** (`portalOut` / `portalIn`, hexagones en demi-tour, dossier qui glisse), vol FLIP depuis la tuile (`[data-cardid]`), dossier à 5 onglets (Infos, Ma collection, Prix, Impressions, Rulings).
- « ＋ Ma collection » : `AddCopiesPanel` → `handleAddCopies({ cardId, quantity, language, foil, condition, boxId, deckId, source })` (`useAppController.js`) : N exemplaires, une notification, **Annuler** (`UndoBar`, z-90 au-dessus de la fiche).
- Toutes les animations passent par `src/lib/motion.js` (`motionOk()` : coupées si `rf-calm` ou `prefers-reduced-motion`) ; classes CSS dans `src/index.css` (section « Refonte PC »).
- Briques : `EnergyBadge` (rond blanc), `useTilt`, `HexPortal` (or liquide), classe `.hexagon` existante.

**Collection « Salle du trésor »** — `src/desktop/pages/CollectionPage.jsx` (aiguillage `{ kind: 'treasure' | 'set' | 'journal' }`)
- `CollectionTreasure.jsx` (pièce maîtresse, médaillons, 6 portails, courbe 30 j, étagères), `CollectionSetPage.jsx` (page d'extension : booster, palier, barres, ruban, alvéoles vides), `CollectionJournal.jsx` (Chronique). Pièces communes : `CollectionParts.jsx`. Plus d'onglets « Mes cartes » / « Progression » / « Souhaits ». Le Trésor reste monté derrière les autres vues (le défilement est conservé).
- `requestOpen({ kind: 'set', code })` (`navRequest.js`) ouvre directement une page d'extension.
- Logique pure et testée : `src/lib/collectionStats.js` (`setProgress`, `nextMilestone`, `masterpiece`, `collectionSummary`, `recentAdds`, `activity`, `setArt`) → `tests/collectionStats.test.mjs`.
- Boosters : `public/sets/<code>.webp` (sonde au démarrage, `src/lib/setImages.js`) ; sans fichier (OGS, promos, version publique) : emblème hexagonal avec le code. `public/sets/` et `archive/maquettes/` sont exclus des versions publiques (`scripts/lib/content.mjs`).
- Champ `source` (`scan` | `manual` | `trade` | `import`) dans `makeCopy` (`collectionDB.js`) : renseigné par le scanner, l'ajout manuel et les échanges ; affiché dans la Chronique seulement s'il existe.

**Souhaits « Grand livre »** (refonte 2026-11-29, PC + téléphone) : plan PC `archive/maquettes/PLAN-souhaits-grand-livre.md`, plan téléphone `archive/maquettes/PLAN-mobile-souhaits-grand-livre.md`, maquettes `archive/maquettes/souhaits-designs.html` (design 3) et `archive/maquettes/souhaits-mobile.html`.
- Entrée de la barre latérale (♥) sous Collection ; **badge corail `#ff8a80`** = nombre de souhaits encore à obtenir (`wishTodo` dans `DesktopApp.jsx`, masqué à 0).
- Page PC : `src/desktop/pages/WishlistPage.jsx` (enveloppe, racine `.wl`) → `WishlistLedger.jsx` (panneau `WishlistFilters.jsx` 250 px + barre de résultats + lignes `src/components/collection/WishRow.jsx` + panier collé). `CollectionWishlist.jsx` (ex-`WishlistPanel`) et `AlertInput` **supprimés**. État retenu dans `localStorage` (`riftmancer.wishView`, `loadWishView`/`saveWishView`). Rendu progressif (120 lignes/pas, `IntersectionObserver`), clavier Ctrl F / ↑ ↓ / Entrée / Suppr.
- Logique pure testée : `src/lib/wishlistView.js` (`wishRows`, `WISH_STATUSES`/`matchStatus`/`statusCounts`, `filterWishRows`, `WISH_SORTS`/`sortWishRows`, `wishSets`, `wishBasket`, `gaugeGeometry`, `alertFromDiscount`, `wishText`, view) → `tests/wishlistView.test.mjs`. Champ `priority` (1|2|3, absent = 2) du souhait + `setPriority` / `restoreWish` dans `useWishlist.js` ; la synchro passe les champs inconnus tels quels (cas testé dans `tests/syncmodes.test.cjs`).
- Briques partagées : `WishGauge.jsx` (champ ≤ € + état + jauge hexagonale, mode `compact` téléphone), `WishPips.jsx` (pastilles possédées/voulues), `WishSpark` (courbe 30 j dans `WishRow.jsx`).
- Zoom : prop `tab` de `useReliquary.open(id, { list, forge, tab })` ; onglet **♥ Souhait en premier** si la carte est souhaitée (`WishPane.jsx`, PC `.wishpane` / mobile `.mapp .wishpane`) ; le ♥ de l'en-tête ajoute/retire et bascule l'onglet ; « Retirer des souhaits » depuis l'onglet = `offerUndo` + `restoreWish`. Onglet Prix : ligne verte en pointillés au niveau de l'alerte (`threshold` de `ReliquaryPrice.jsx`).
- Téléphone : `WishlistView.jsx` réécrit (en-tête propre dans `MoreTab.jsx`, 3 médaillons, recherche, rangée Filtres + étiquettes + 5 statuts, bandeau d'alerte, lignes `WishRowMobile.jsx` balayables via `useSwipeReveal.js`, panier collé + `WishBasketSheet.jsx`, feuille `WishFilterSheet.jsx`). Zoom : `MoreTab` ouvre `CardZoom` avec `{ list, tab: 'wish', forge }`.
- CSS : section « Souhaits — Grand livre » dans `src/index.css` (`.wl` PC, `.wishpane`, `.mapp` mobile, `--wish:#ff8a80`).

**Refontes prévues (validées le 2026-11-29) — chaque plan couvre PC + téléphone. Déjà implémentées : Valeur « Vitrine des cotes », Boîtes « Étagère », Réglages « Hexagones », Scanner, Souhaits « Grand livre » (voir sections).
- Valeur « Vitrine des cotes » : `archive/maquettes/PLAN-valeur-vitrine.md`.
- Scanner (Webcam, Photos, Session, Grille avec option lignes × colonnes) : `archive/maquettes/PLAN-scanner.md`.
- Boîtes « Étagère » : `archive/maquettes/PLAN-boites-etagere.md`.
- Réglages « Hexagones » : `archive/maquettes/PLAN-reglages-hexagones.md`.
- Decks, Matchs, Prêts, Échanges : maquettes gardées pour plus tard, aucun choix fait.

**Retiré côté PC** : vue « Mes cartes » (`CollectionCards.jsx` supprimé), import / export CSV, actions groupées, « Noms en français » dans les pages PC.


### Interface mobile (Android, refonte 2026-11 — branche `feat/refonte-mobile`)
Plan : `archive/maquettes/PLAN-mobile-cartes-collection-zoom.md`, maquette : `archive/maquettes/mobile-reference.html` (7 écrans 390 × 844). Toutes les classes de la maquette sont scopées sous `.mapp` (coquille de `src/App.jsx`) dans `src/index.css` — la version PC n'est pas concernée. Aperçu comparatif PC : `archive/maquettes/preview-mobile-app.html` (servir la racine + `npx vite preview`).

- **Barre du bas** : `src/components/BottomTabBar.jsx` — 7 onglets en hexagones 34 × 30, actif doré + trait lumineux, Scanner = hexagone doré 58 × 64 qui dépasse de 26 px et pulse (2,6 s, coupé si `rf-calm`).
- **Feuilles du bas** : `src/components/common/Sheet.jsx` (branche téléphone : coins 22 px, bord or, poignée or, fond `#141f33 → #0d1626`, pied avec gros bouton doré, `env(safe-area-inset-bottom)`, prop `action` = lien « Tout effacer » en tête).
- **Collection** : `src/components/collection/CollectionTab.jsx` = aiguillage `{ kind: 'treasure' | 'set' | 'journal' }` (plus de `VIEWS`). `TreasureMobile.jsx` (héros 128 px + 4 médaillons + portails `HexPortal` en défilement + courbe 30 j + étagères), `SetPageMobile.jsx` (Atlas : booster, portail, palier, ruban — toucher = aller à la carte, appui long = aperçu —, barre collante + feuille de filtres, grille de 3 avec alvéoles sombres et ＋ au coin), `JournalMobile.jsx` (Chronique). Pièces communes déplacées dans `src/components/collection/CollectionParts.jsx`. `CardsView.jsx`, `ProgressView.jsx`, `ImportCsvDialog.jsx` **supprimés** (import/export CSV, actions groupées et « Noms en français » retirés d'Android aussi). Souhaits « Grand livre » mobile : ♥ dans l'en-tête du Trésor (`requestOpen({ kind: 'more', id: 'wishlist' })`, `App.jsx` bascule sur l'onglet `more`) + entrée « Souhaits » dans `MoreTab.jsx` (`WishlistView.jsx` réécrit, en-tête propre sans le header générique ; zoom `CardZoom` avec `{ list, tab, forge }`).
- **Cartes (Atelier mobile)** : `src/components/cards/CardsTab.jsx` — en-tête « Cartes » (sans menu ⋯ : les options qui débordaient du téléphone ont été retirées), recherche 46 px + compteur, rangée = bouton « Filtres » + badge hexagonal + interrupteur « Regrouper les impressions » (`.tk.on` doré, `view.grouped`), grille 3 colonnes via `CardTileMobile.jsx` (couleur, badge quantité, ♥, nom complet + n°). Possession (Toutes/Possédées/Manquantes) vit dans la feuille de filtres. Feuille `MobileFilters` dans `CardsParts.jsx` : **tri en première section**, puis possession, boosters, 6 runes, 8 ronds d'énergie, 8 hexagones de puissance, 5 gemmes, types avec nombres — filtres en direct, pied « Voir {n} cartes ». `CardsGrid` accepte `renderTile` / `withSets`.
- **Zoom « Reliquaire » mobile** : `CardZoom.jsx` délègue à `CardReliquary.jsx` quand `!usePcInterface` (mêmes props + `list` / `forge` / `onAddCopies` / `org` / `defaultLanguage` ; `byCard` toujours passé). Mise en page mobile dans `CardReliquary.jsx` + `.mapp .zm*` dans `src/index.css` : plein écran z-45, halo `--dc` + rayons (coupés si Android < 10 ou `hardwareConcurrency <= 4`), ✕ / extension·n° / ♥ en haut. **Bloc calé en haut** : scène 388 px (min 340 px) avec la carte 218 px **centrée**, 4 hexagones 54 × 62 ancrés au bord de la carte (`.cardwrap`, ±70 px), voisines qui dépassent (rotateY ±32°). Balayage > 50 px sur la scène = effet Portail (`reliquaryFx.js`). Pager, puis « ＋ Ma collection » / « + Deck » avec **16 px** sous les CTA, puis le **dossier qui s'étire jusqu'en bas de l'écran** (`flex:1 1 auto`, min 268 px — plus de bande noire sous le cadre). Tap **n'importe où** dans le dossier = bascule plein écran 78 % (poignée = drag tire/replie, garde anti-clic après drag) ; 5 onglets (contenu identique au PC, extrait dans `tabPanels`). « ＋ Ma collection » → `Sheet` + `AddCopiesPanel.jsx` (mise en page téléphone : 3 hexagones de langue, −/+ 42 px + hexagone quantité + ×1 ×2 ×3, finition, état, rangement, pied Annuler + « Ajouter » doré). « + Deck » → feuille de choix de deck. Bouton retour : feuille → replier le dossier → fermer le zoom (`useBackHandler`).
- `PurchaseEditor` déplacé dans `src/components/collection/PurchaseEditor.jsx` (réexporté par `CardZoom.jsx`).

### Univers Jeux — identité « Arène » (PLAN-jeux-arene.md, maquettes `archive/maquettes/jeux/identites.html#A` + `passages.html`)

Deux univers égaux : `collection` (design actuel inchangé) et `jeux` (Arène : carbone `#07080b/#0f1116/#181b22/#272c36`, texte `#f2f4f7`, cyan `#16e0ff` = toi/action, rose `#ff2e63` = adversaire, Barlow Condensed italique en capitales, parallélogrammes `skewX(-14deg)`, trame 44 px).

- **État** : `src/lib/universe.js` (pur, `tests/universe.test.mjs`) — `rf_universe`, `rf_last_tab_collection` / `rf_last_tab_jeux`, `tabUniverse(tab)`. `useAppController.js` expose `universe / setUniverse / universeRef / readLastTab` ; `data-universe` est posé sur `<html>` par `DesktopApp.jsx` et `App.jsx`.
- **Couleurs par univers** : `tailwind.config.js` passe `rift.*` / `gold.*` / `font-display` par des variables CSS (`rgb(var(--…) / <alpha-value>)`) définies dans `src/index.css` (`:root` = or/bleu nuit/Cinzel ; `[data-universe="jeux"]` = cyan/carbone/Barlow). Le scope mobile `.mapp` lit `--r9…--g3` et `--font-display-m` (mêmes mécanismes) ; `--mhex` y devient un parallélogramme. Police : `@fontsource/barlow-condensed` (500/600/700 + italiques) dans `main.jsx`.
- **Passage « Volet »** : `src/components/common/UniverseVolet.jsx`, monté une fois par interface, API `playVolet({ to, onCovered })` (5 bandes inclinées 340 ms + décalage 50 ms, nom de l'univers en 64 px `mix-blend-mode:difference`, sortie 340 ms ; fondu 150 ms si `motionOk()` faux). Déclencheurs : bouton « JEUX » (`Sidebar.jsx`, classe `.jeux-btn`, au-dessus de la `StatusZone`), pastilles de la `BottomTabBar`, **Ctrl+J** (`src/lib/shortcuts.js`, ignoré pendant la saisie, listé dans `ShortcutsDialog`). Une navigation vers une page de l'autre univers bascule d'abord (`goPage` dans `DesktopApp.jsx` / `App.jsx`).
- **PC côté Jeux** : `src/desktop/ArenaShell.jsx` (barre du haut 56 px noire + trait cyan, logo `RIFT//ARÈNE`, onglets inclinés QG/Decks/Matchs, indicateur « J-n · soirée » rose clignotant, recherche Ctrl K, bouton « COLLECTION » doré coin coupé ; contenu sur trame 44 px ; bandeau « EN DIRECT » cyan 34 px qui défile en 45 s, masqué s'il n'y a aucun message). Remplace la `Sidebar` quand `universe === 'jeux'` ; le groupe « Jouer » a quitté la Sidebar.
- **QG** : `src/desktop/pages/ArenaQG.jsx` (PC, grille 6 col × `minmax(0,1fr) 232px`, maquette `arene()`) et `src/components/jeux/QGTab.jsx` (téléphone, blocs en colonne + bandeau sous l'en-tête). Logique pure : `src/lib/arena.js` (`deckOfTheMoment`, `form`, `legendRecords`, `matchupRecords`, `countdown`, `nextEvent` sur `rf_next_event`, `tickerMessages`) → `tests/arena.test.mjs`. Soirée éditable depuis le QG (Dialog, stockage local uniquement). Boutons : « ▶ LANCER UNE PARTIE » (ouvre `ScoreCounter`), « FEUILLE PDF » (`deckSheet.js` : `printHtml` PC, `saveTextFile` natif).
- **Téléphone côté Jeux** : `BottomTabBar.jsx` — `TABS.collection` = Collection · Cartes · Valeur · Scanner (centre) · Boîtes · **Jeux** (pastille cyan) ; `TABS.jeux` = QG · Decks · **Table** (centre, compteur) · Matchs · **Collection** (pastille dorée). « Plus » est passé dans l'en-tête de la Collection (`TreasureMobile.jsx`, icône ⋯ → `requestOpen({ kind: 'more' })`). **Table** : `ScoreCounter.jsx` en habillage Arène quand `data-universe="jeux"` (moitié adverse `rotate(180deg)` + trait rose, moitié « toi » + trait cyan, score JetBrains Mono 92 px, points en parallélogrammes, barre du milieu noire : dé, minuteur, ⋯ → panneau de la partie) ; logique `scoreGame.js` inchangée.
- **CSS Arène** : `src/styles/arena.css` (importé par `main.jsx`), tout scopé sous `[data-universe="jeux"]` ; briques `.a-tag/.a-btn/.a-skew/.a-card/.a-mono/.a-ticker` + keyframes `aMq`/`aBlink` (coupées si `rf-calm` / `prefers-reduced-motion`).
- **Tests** : `tests/universe.test.mjs`, `tests/arena.test.mjs`, `tests/navigation.test.mjs` + `tests/globalSearch.test.mjs` (Ctrl+J) mis à jour ; e2e `tests/e2e/parcours.cjs` : parcours « Basculer d’univers ».

### Pages Jeux du PLAN-jeux-pages.md (maquettes `archive/maquettes/jeux/arene-pages.html` PC + `arene-mobile.html` téléphone) — 2026-11-30

- **Navigation** : `TABS_PC.jeux` = qg/decks/matches/**tournois/meta/actus/codex/cercle** (`src/lib/universe.js`, `src/desktop/ArenaShell.jsx`, routage `DesktopApp.jsx`) ; téléphone : barre du bas inchangée (QG·Decks·Table·Matchs·Plus), les 5 pages s'ouvrent depuis **Plus côté Jeux** (`MoreTab.jsx` → `src/components/jeux/*Tab.jsx`).
- **Libs pures** (tests enregistrés dans `scripts/run-tests.mjs`) : `src/lib/elo.js` (Elo K=32, départ 1500, déterministe, remise à zéro manuelle `rf_elo_reset`), `swiss.js` (appariements suisses, Bo3, départage OMW% min 33 % puis GW%), `sceau.js` (format `riftmancer-sceau` v1, extension `.rmsceau`, dédoublonnage jour+paire+issue), `cercle.js` (joueurs = `people` + « moi » + invités des matchs, sceaux reçus `rf_sceaux`), `tournoi.js` (soirée en cours `rf_tournoi`, minuteur 50 min/ronde, résultat Bo3 → `org.matches`), `codex.js` (mots-clés du catalogue, variantes ignorées par oracle, arbitrage express), `news.js` (actus locales : banlist + contenu + soirée + sceaux, sources `rf_news_srcs`), `metaStats.js` (méta « Mon Cercle » : présence/victoires/tendance/matchups/liste type/tier S-A-B-C).
- **Pages PC** (`src/desktop/pages/jeux/`) : TournoisPage, MetaPage, ActusPage, CodexPage, CerclePage. **Téléphone** : `src/components/jeux/` MetaTab, TournoiTab, CercleTab, ActusTab, CodexTab ; vues partagées `cercleViews.jsx` / `tournoiViews.jsx` / `metaViews.jsx` / `actusViews.jsx` / `codexViews.jsx` + briques `bits.jsx` (`.jp-pp`, `.jp-av`, `.jp-chip`, onglets inclinés…). QR : lib `qrcode` (génération) + `QrScanner.jsx`/`jsqr` (scan).
- **CSS** : `src/styles/arena-pages.css` (importé par `main.jsx`), classes `.jp*` scopées `[data-universe="jeux"]` ; `.jp.cols` = colonne téléphone.
- **État** : design + données locales faits.
- **Salle de tournoi PC (§ 5, décision « PC d'abord », fait le 2026-11-30)** : le PC héberge une salle sur son serveur local existant — `electron/salle.cjs` (logique pure : code 6 car. sans ambiguïté, lobby, appariements `src/lib/swiss.js` via **require ESM** — Electron 45 embarque Node 24, et `src/lib/swiss.js` + `src/lib/i18n.js` + `src/lib/uiLang.js` + `src/i18n/en.js` sont listés dans `package.json → build.files` pour être dans l'asar ; `tests/salle.test.cjs` vérifie que tout `require('../src/…')` d'electron/ est couvert, sinon l'app packagée plante au démarrage, vu le 2026-11-30) : scores Bo3, historique des rondes, classement, clôture → matchs `salle:<code>:r<r>:m<i>` + routes non chiffrées `/api/salle/*` dans `electron/server.cjs` (code requis, 404 générique + rate-limit sinon ; persistée via `store.setMeta('salleActuelle')`, une salle à la fois, `port` passé par main.cjs). Client : `src/lib/salleClient.js` (`parseSalleQr`, `salleIdOf` `rb.salle.id`, `useSalle` : rejoindre/héberger, polling `/api/salle/etat` toutes les 2 s, clôture → `org.matches.save` dédupliqué), vues `src/components/jeux/salleViews.jsx` (`SalleLobby` héberger/rejoindre, `SalleRoom` lobby/tables/classement) branchées dans TournoisPage (sous-onglet « Salle », `canHost` = présence de `window.riftboundDesktop`) et TournoiTab (rejoindre uniquement). QR = JSON `{app:'riftmancer',kind:'salle',code,host,port}` (adresse LAN du serveur). Tests : `tests/salle.test.cjs` (7, dont routes HTTP bout en bout), `tests/salleClient.test.mjs` (3) ; e2e : volet Salle vérifié dans le parcours « Pages Jeux PC ». **Téléphone hôte** (étude `archive/maquettes/ETUDE-hebergement-telephone.md`) : le téléphone héberge la même salle que le PC. Serveur HTTP natif `android/app/src/main/java/com/riftmancer/app/HostPlugin.java` (plugin `RiftboundHost`, `ServerSocket` sans dépendance, port 47322 par défaut, 120 requêtes/min par adresse → 429, réponse JS en 5 s max → 504) ; service de premier plan `HostService.java` (dataSync, notification obligatoire, permission `POST_NOTIFICATIONS`) pour rester vivant écran éteint. Logique de salle **en Java** : `android/app/src/main/java/com/riftmancer/app/SalleHost.java` (routes `/api/salle/*` identiques au PC, appariements/classement de `swiss.js` portés, JSON via `Json.java`) — servie par `HostPlugin` sans passer par la WebView. Référence JS conservée : `src/lib/salleHost.js` (tests Node). Parité : `tests/fixtures/make-salle-parity.mjs` génère `tests/fixtures/salle-parity.json` (78 requêtes) et `tests/java/com/riftmancer/app/SalleHostParityTest.java` doit donner 0 écart (commandes dans le fichier). Pont JS : `src/lib/salleHostBridge.js` (`startPhoneHost` / `stopPhoneHost` / `phoneHostBase`, plus de relais de requêtes). `TournoiTab.jsx` : `phoneSalleApi` démarre le serveur avant `creer` et l'arrête à `supprimer`. `useSalle.heberger(name, baseOverride)` accepte la base du téléphone. Tests : `tests/salleHost.test.mjs` (13). **Écran éteint** : la logique n'étant plus dans la WebView (suspendue écran éteint → 504 mesuré), le serveur répond écran éteint (5 min mesurés, 5 × 200). Le service de premier plan (`HostService`) garde le processus. `keepAwake` n'est plus utilisé pour l'hôte. **Arrière-plan** : sur OnePlus 7 (OxygenOS), le service de premier plan ne suffit pas tant que l'appli est optimisée par la batterie : le processus est gelé (threads en `D`), le serveur ne répond plus. Régler RiftMancer sur « Sans restriction » (Réglages → Batterie → Utilisation de la batterie par appli) : 10 min en arrière-plan = 10 × 200 (testé). Sur l'A142P, 5 min écran éteint = 5 × 200. **Redémarrage** : force-stop → salle perdue (non persistée) ; un nouveau « Héberger » rouvre le serveur sur le même port (testé : 200 pour la nouvelle salle, 404 pour l'ancienne). Limites : salle non persistée sur téléphone ; 120 requêtes/min par adresse (429). Libellés hôte : `SalleLobby` accepte `hostLabel` / `hostSub` (téléphone : « sur ce téléphone »).
- **Sources « monde » (§ 2 du plan, étude `archive/maquettes/ETUDE-sources-jeux.md` + révision v2 `archive/maquettes/SPEC-sources-monde.md`, implémentée le 2026-11-30)** : retenues = **riftatlas.com** (`/events` + `/events/<slug>` uniquement — `/api/` et `/decks/view` interdits par robots.txt), **playriftbound.com** (`/en-us/news/` — liens externes filtrés — + `/en-us/rules-hub/` + PDF `cmsassets.rgpub.io/*.pdf`), **riftbound.org/news**, **riftboundfrance.fr** (`/tournois` (+`?set=`), `/tournois/<slug>`, `/decks/<slug> (`deck-…` **ou** slug de City Challenge `s5-…-1st-…` — la liste blanche accepte les deux formes depuis le 2026-12-01, vérifié en lecture réelle)`, `/meta`, `/articles` (+`/<slug>`) — contenu structuré dans le payload RSC `self.__next_f.push`, lu par `src/lib/rscPayload.js` : `rscPayload`/`jsonAfter`/`strAfter`), **openrift.app** (`/api/v1/meta/events?limit&offset` + `/events/<slug>`, JSON ; endpoints non documentés utilisés par le site lui-même — à confirmer avec le mainteneur, SPEC § 8.1 ; `/api/v1/sets`, `/rules/versions` autorisés aussi). Écartées : riftdecks (robots anti-IA), piltoverarchive (SPA), riftbound.gg (méta en JS), mobalytics (403), topdeck (clé API). Interdits dans ALLOWED : `riftboundfrance.fr/api/*`, `/admin*`, `riftatlas.com/api/*`, `/decks/view*`, `openrift.app/decks*`, `/collections*`, hôtes d’affiliation (`af.cardnexus.link`). Lecture via le process main PC uniquement (`electron/contentFetch.cjs` ALLOWED + UA `RiftMancer/<v> (+https://github.com/FaZox/RiftMancer; collection app, content update)`), au plus 1 lecture/6 h/source, lectures en parallèle limitées à 2 avec 300 ms entre requêtes d’un même hôte (`readAll` dans worldSources.js), résultat en **couche content `monde` schema 2** (`electron/content.cjs` : validation v2 rétrocompatible v1 — `schema`, `meta.{events,details,byZone,winRates,decks}`, `news.fr`, `warnings`, `credits` — servi dans le catalogue → `getMatcher().monde`, donc partagé au téléphone à la synchro). Client : `src/lib/worldSources.js` (parseurs purs `parseAtlasEvents/parseAtlasEvent/parseRiotNewsList/parseOrgNews/parseRulesHub` + v2 `parseFrTournaments/parseFrTournament/parseFrDeck/parseFrMeta/parseFrArticles/parseOrEvents/parseOrEvent` + `rfrCodeToEntries/rfrIdToCardId/rfrCodeToDeck` (mapping id rfr = id catalogue minuscule, repli promos `opp-…b` → `ogn-…`) + `refreshWorld` v2 (fusion `mergeEvents`, `byZone`/`winRates` via `src/lib/worldMeta.js`, zones via `src/lib/worldRegions.js` `countryToZone`, warnings si format changé, cache conservé) + `refreshWorldEvent`/`refreshWorldDeck` (decklist à la demande, cache 7 j) + `useMonde` + `worldNewsItems` (incl. `news.fr`)). Vues : `src/components/jeux/mondeViews.jsx` (`MondeRefresh`, `MondeMeta` v2 : zones Tous/Europe/États-Unis…, représentation + win rates avec seuils SPEC § 5.3 (n≥10, w+l+d≥50, mention « Top 200 » pour l’échantillon OpenRift, source atl sinon), interrupteur « Win rates » `rf_monde_winrates` défaut on, top 8, decklists avec COPIER (`copyWorldDeck` → `org.decks.save`) / ♥ MANQUANTES). Branché : Méta volet « Monde » (MetaPage/MetaTab), Actus (fil via `useNews` + `MondeRefresh`), Codex « Règles officielles ». **Fixtures réelles** : `tests/fixtures/monde/` (captures 2026-11-30, UA honnête, 1 lecture/page). Tests : `tests/worldSources.test.mjs` (32 tests) + `tests/worldMeta.test.mjs` (10), dans `scripts/run-tests.mjs`. **Bug corrigé le 2026-11-30** : `content:install` de `electron/main.cjs` refusait le kind `monde` (« Type de contenu refusé ») → l’actualisation échouait silencieusement ; `monde` est autorisé, `MondeRefresh` affiche désormais la progression (`onProgress` de `refreshWorld` : listes puis détails, `{done}/{total}`) et le message de refus, et un `refreshWorld()` en arrière-plan au démarrage PC lit les sources si le cache a plus de 6 h (`useStartup.js`). **2ᵉ bug corrigé le 2026-11-30 (lecture réelle testée de bout en bout)** : la validation `layerProblem` refusait la couche avec 623 événements (limite relevée 600 → 1500, 8 pages OpenRift × 50 + rfr + atl) et `parseOrgNews` remontait les colonnes de navigation de riftbound.org/news sans date (« actualité invalide ») — le parseur lit désormais les cartes `a.story` (`<time datetime>`) et toute actu sans date est écartée ; fixture réelle `tests/fixtures/monde/org-news-2026-11-30.html`.
- **Actus (implémenté le 2026-12-01, `archive/maquettes/PLAN-actus.md`, maquette 01 « Fil » de `jeux/actus-maquettes.html`)** : `refreshWorld` lit aussi `playriftbound.com/fr-fr/news/` + `/en-us/news/` (fusion FR prioritaire `mergeOfficial`), `openrift.app/api/v1/sets` + `/rules/versions` (calendrier), et les vignettes (`riftbound.org/storage/news/…`, `riftboundfrance.fr/img/articles/…`, `cmsassets.rgpub.io`) — nouvelles adresses dans `ALLOWED` (`electron/contentFetch.cjs`). Phase `images` de `refreshWorld` (`onProgress`, label « Vignettes… ») : ≤ `THUMB_MAX_PER_REFRESH=40` vignettes lues par rafraîchissement via `content:fetchImage`, réduites par `makeThumb` (`src/lib/newsThumbs.js`, WebP 320 px q0.72, ≤ 40 000 car. en data URL, injectable en test). Classement pur dans **`src/lib/newsRules.js`** (`mergeOfficial`, `classifyItem` R1–R17, `classifyNews` fenêtre 60 j + dédoublonnage Jaccard, `buildCalendar`, `importantNewItems`, `NEWS_RULES`) → couche `monde` schema 2 : `news.{riot,community,fr}` vides 1 version + **`news.items`** (≤ 200, classés, `img` data URL validé dans `content.cjs`) + **`news.calendar`**. `worldNewsItems(monde, { lang })` lit `news.items` (repli anciens champs), **ne met plus les événements** (D2) sauf carte « grand tournoi » (tier S ≤ 7 j). Vues : `src/components/jeux/actusViews.jsx` (onglets thèmes + compteurs `THEME_TABS`, bandeau `PourToi` via `pourToi` (`src/lib/news.js`), fil `ac-*` épingle `pinnedBan` + repli secondaires, colonne `CalSide` / bandeau `CalBand` téléphone, `useNews`), hôtes `ActusPage.jsx` / `ActusTab.jsx`, CSS `ac-*` dans `arena-pages.css` (copie préfixée de la maquette). Onglet mémorisé `uiPrefs.actusTab`. « Pour toi » : `decksHitByBan` (Standard seul, par oracle `groupKey`), `rf_new_cards` (écrit à l’installation des cartes, `CardsUpdate.jsx`, ≤ 14 j). Bandeau QG « En direct » : `tickerMessages({ news })` (`src/lib/arena.js`, ≤ 3 actus main ≤ 14 j, banlist récente en tête). Notifications PC : `notifyNewActus` (`mondeViews.jsx`, ids `rf_actus_notified`, pref `uiPrefs.actusNotify` défaut on, interrupteur Réglages → Contenu). Tests : `tests/newsRules.test.mjs` (9), ajouts `news`/`arena`/`worldSources`/`content`, dans `scripts/run-tests.mjs`. Budget : ≈ 30-40 vignettes au premier passage.
- **Actus / Tournois — vérification du 2026-12-01** : formats réels enregistrés dans `tests/fixtures/monde/*-2026-12-01.*` (officiel FR, riftbound.org, Riftbound France, OpenRift sets + versions des règles) ; un test vérifie que chaque vignette trouvée passe la liste blanche de `electron/contentFetch.cjs` (images Riot lues sans `?accountingTag=…`, riftbound.org sous `/images/news/<slug>.webp`). OpenRift `/sets` : `releases.XX = { releasedAt, precision }`, codes en majuscules (`LGC`). Notifications PC « banlist / règles » : `src/lib/actusNotify.js` (`notifyAfterRefresh(r)`, appelé par `MondeRefresh` et le contrôle au démarrage `useStartup`, avec `r.newsItems` / `r.prevNewsItems` renvoyés par `refreshWorld` ; clic → `requestOpen({ kind: 'page', id: 'actus' })`). « Voir dans Tournois › » : `src/lib/worldNav.js` (`requestWorldEvent(eventId)` → Méta passe sur Monde › Tournois et sélectionne le tournoi). Navigation des actions d'Actus : PC `onNavigate={goPage}`, téléphone `requestOpen({ kind: 'page' | 'more', id })`.
- **Deck ouvert « Table de jeu » (2026-12-01, maquette 01 de `archive/maquettes/jeux/deck-ouvert.html`)** : `src/components/jeux/deckTable.jsx` (`DeckTable`), appelé par `MondeTournois` quand une decklist est lue. PC : page dédiée qui remplace liste + détail (bandeau + 4 chiffres, visuels par section avec « il manque n » au-dessus et le nom en dessous, prix unitaire, en couleur par défaut (bascule « Voir possédés » : grisé = absente, cadre rose = en partie), decklist « j'ai / qté · prix », survol carte ↔ ligne, Échap = retour, « Liste d'achat » copiée). Téléphone : onglets Cartes / Liste + « Voir possédés », barre « il te manque » collée en bas (`.jp.cols:has(.dt-m)` neutralise l'overflow du bloc parent), toucher une carte = détail. Données : `deckCollectionSummary` (manque par oracle, side inclus, prix non foil). Styles `.dt-*` dans `src/styles/arena-pages.css`.
- **Planche de deck (2026-12-02, `archive/maquettes/PLAN-planche-deck.md`, maquette `archive/maquettes/jeux/deck-planche.html`)** : calque plein écran par-dessus la page (portail) qui pose le deck « à plat » — zoom (molette, +/−, Ajuster, double-clic carte, pincer sur téléphone), annotations (stylo/flèche/cercle/texte/gomme, 4 couleurs, 3 épaisseurs, annuler Ctrl+Z) synchronisées par deck (collection `boards`, IndexedDB v8 + serveur), « Voir possédés » (par oracle, side inclus), export PNG 2000/1500 px + copier l'image (PC) / `Documents/Riftbound/` (Android). Modules purs : `src/lib/deckBoard.js` (mise en page, seule source de positions pour DOM/mini-carte/PNG), `src/lib/boardAnnotations.js` (géométrie partagée SVG/canvas), `src/lib/boardPaint.js` (dessin + export). Vue `src/components/board/DeckBoard.jsx`, hook `src/hooks/useBoard.js`, CSS `pl-*` dans `src/styles/arena-pages.css`. Entrées : `deckTable.jsx` (bouton ▦ + touche P, `boardId="world:<slug>"`), `DeckWorkspace.jsx` (PC, ▦ + P, `deck:<id>`), `DeckEditor.jsx` (téléphone, `deck:<id>`) ; `removeDeck` pose aussi le tombstone `boards`. Tests : `tests/deckBoard.test.mjs`, `tests/boardAnnotations.test.mjs`, ajout `boards` dans `tests/syncproto.test.cjs`.
- **Tournois du monde v3 (révision `archive/maquettes/PLAN-tournois-monde.md`, implémentée le 2026-12-01, maquette retenue `archive/maquettes/jeux/tournois-monde.html` proposition 01)** : `refreshWorld` lit en 3 phases (`onProgress` : `listes` → `details` → `decks`) — détail de **tous les S/A rfr des 30 derniers jours** (`FR_DETAIL_DAYS=30`, garde-fou `FR_DETAIL_MAX=40`) + les 3 derniers **« competitive » OpenRift terminés** (`ORT_DETAIL_TIER='competitive'`, corrige D1 : le tier « premier » n'existe pas dans l'API) ; decklists **préchargées** (`decksToPreload` : 8 mieux classées publiées par S/A daté ≥ `DECK_PRELOAD_FROM='2026-11-01'` et dans la fenêtre, slugs `deck-…` uniquement (D4), jamais une decklist en cache, plafond `DECK_PRELOAD_MAX=200` ≈ 1 min 30 au premier passage, ensuite 8 × nouveaux tournois) ; un échec de decklist n'arrête rien, mais si TOUTES les lectures d'une phase sont refusées les phases suivantes s'arrêtent (`warnings`). Purge à chaque rafraîchissement : `purgeDetails` (détails d'événements passés ≤ 120 j — D2 : les futurs partent) et `purgeDecks` (decklists d'événements ≤ 60 j, ou lues au clic < 7 j) → couche ≈ 1 Mo max. Champs additifs de la couche (schema 2 conservé, `electron/content.cjs` les valide) : `meta.window`, `meta.byZonePrev` (30 j précédents → variation ▲▼), `meta.history` (1 instantané par semaine ISO, 26 max, `pushHistory`), `details[].fieldLegends`/`fieldTotal` (champ complet OpenRift joint au tournoi rfr fusionné), `decks[].event`/`preloaded`. `refreshWorldEvent` refuse un événement futur (`reason:'future'`) et ne précharge que si daté ≥ 2026-11-01. Module pur **`src/lib/worldTournaments.js`** (`tournamentRows`, `winnerOf`, `eventLegendShares`, `topDecks`, `deckCollectionSummary` — prix non foil à la référence de l'utilisateur, side inclus, `unknown`/`unpriced` exposés) ; « il me manque » compte par **oracle** (`ownedByOracle` dans `friendLists.js`, décision Q1) — rien de propre à l'utilisateur dans la couche. Vues : `mondeViews.jsx` = coquille (sous-onglets Tournois | Métagame, période mémorisée clé `rf_monde_days`), `mondeTournois.jsx` (liste 400 px + bandeau vainqueur + légendes avec repère doré + tableau decks avec Prix / Ma collection + deck ouvert, pile 3 écrans sur téléphone, « Lecture depuis le PC » sans lecture réseau), `mondeMetagame.jsx` (parts 30 j + variation + win rates). Tests : `tests/worldTournaments.test.mjs` + ajouts `worldSources`/`worldMeta`/`content` ; fixtures réelles du 2026-12-01 (`rfr-tournoi-budapest`, `rfr-deck-369328`, `ort-events-competitive`). Budget réseau au premier passage : 15 listes + ≈ 25 détails + ≈ 200 decklists (plafonnées), puis 6 h minimum.

### Écran d'ouverture « Le Seuil » + navigation mobile par univers (PLAN-ouverture-seuil.md + PLAN-mobile-univers.md § 1, 2, 4, 5)

- **Règle d'affichage** : `src/lib/threshold.js` (pur, `tests/threshold.test.mjs`) — `rf_seuil_skip` (`readSkip/writeSkip`), `recentDistinct(copies, getCardData, n=5)` (variantes regroupées par `groupKey`), `shouldShowThreshold({ skip, hasCards, pendingNav })` : affiché à chaque lancement après le splash, sauf case cochée, aucune carte (Welcome/NoCards passent avant) ou `navRequest` en attente (`peekRequest()`).
- **Deck affiché à l'ouverture** (PC + téléphone, `src/lib/arena.js`) : `rf_seuil_deck` (`readPinnedDeck/writePinnedDeck`, `'random'` = Légende au hasard choisie) ; `openingDeck({ decks, matches, pinnedId, legends, seed })` → `{ deck, legendId, source: 'pinned'|'gone'|'moment'|'random', clearPin }` ; `openingDeckSession(...)` efface la clé si le deck épinglé est supprimé et retombe sur le deck du moment. Seed = date+heure du lancement → la Légende « au hasard » change à chaque lancement, stable pendant la session. Tests dans `tests/arena.test.mjs`.
- **Écran** : `src/components/common/UniverseThreshold.jsx` (un composant, prop `mobile`) monté via `src/components/common/ThresholdGate.jsx` (calcule résumé `collectionSummary`, `recentDistinct`, `openingDeckSession`, options de decks) dans `DesktopApp.jsx` (PC) et `App.jsx` (téléphone). Styles : `src/styles/threshold.css` (scopé `.thx`) — PC `.s1` coupe verticale en biais `--x` (maquette `accueil.html#A` + `seuil.html#0` éventail), mobile `.su` coupe horizontale `--y` + swipe ≥ 60 px + retour Android → dernier univers (maquette `mobile-univers.html` `scrSeuil`). Séquence : côté choisi avale l'écran 720 ms (`go-c`/`go-j`) → `onChoose` → fondu 450 ms (150 ms si `motionOk()` faux, écran statique + liseré) → démontage. Clavier PC : ←/→/Entrée/Échap, focus sur le côté du dernier univers, `role=dialog`, deux vrais `<button>`. Côté du dernier univers : `--x` 54/46 (PC) / `--y` 56/44 (mobile) + étiquette « Dernière fois ». Pastille « ⇄ Deck affiché » : popover PC `.dpop` / feuille mobile `.sheet`, choix mémorisé tout de suite (`rf_seuil_deck`). Bouton « 📌 Afficher à l'ouverture » du QG (`ArenaQG.jsx`, ancrage `qg.pin`).
- **Réglage** : Réglages → Affichage → « Écran de choix au démarrage » (inverse `rf_seuil_skip`) dans `settingsSections.jsx`.
- **Navigation mobile par univers** (§ 1, décision 2026-11-29 = maquette) : `TABS_MOBILE` (`src/lib/universe.js`) et `TABS` (`BottomTabBar.jsx`) = Collection `[collection, cards, scan(centre), value, more]`, Jeux `[qg, decks, table(centre), matches, more]` — plus de pastille d'univers dans la barre du bas, « Plus » dans les deux barres, **Boîtes déplacé dans « Plus »** (`MoreTab.jsx`, liste courte côté Jeux : Réglages + ligne « bientôt »). Bascule en haut : pilules JEUX / COLLECTION dans `src/components/UniverseTopBar.jsx` (déjà rendue par `App.jsx`) → `playVolet`. **Volet mobile** : bandes 160 % (`left:-30%`), nom 44 px si `matchMedia('(max-width:1023px)')`, mêmes durées que PC. **Retour Android** : depuis la page d'accueil d'un univers (`qg`/`collection`) → quitte ; depuis une page secondaire → retour à l'accueil de l'univers (`setBackFallback` dans `useAppController.js`).
- **§ 3 (nouvel aspect Collection mobile, `PLAN-collection-ecrin.md`) non implémenté** — dépend de `collection-look.css`, plan non demandé pour l'instant.
- **Tests** : `tests/threshold.test.mjs` (enregistré dans `scripts/run-tests.mjs`), `tests/arena.test.mjs` (openingDeck), `tests/universe.test.mjs` + `tests/navigation.test.mjs` (tabbar § 1), `tests/i18n.test.mjs` (26 nouveaux textes dans `src/i18n/en.js`) ; e2e `tests/e2e/parcours.cjs` : parcours « Écran d’ouverture Le Seuil » (mobile) et gestion du seuil au rechargement PC.

---

## 🔨 **Commandes de build**

### Développement
```bash
npm install                # Installe les dépendances
npm run dev                # Serveur Vite (web, hot reload)
npm run desktop            # Build + lance Electron (PC)
npm run desktop:start      # Lance Electron sans rebuild
```

### Production
```bash
npm run build              # Build web (dans dist/)
npm run desktop:exe        # **Installeur PC production** → release/
npm run android:apk        # APK Android → release/
```

### Test
```bash
npm run desktop:exe:test   # Installeur PC **test** (dossier séparé)
npm run desktop:exe:test:install  # idem + installation silencieuse (/S, scripts/install-exe.mjs --test)
npm run android:apk:test   # APK Android **test** (installe sur le téléphone branché)
```

> L'APK **test** embarque le catalogue actif fusionné du PC de test
> (`%APPDATA%/riftmancer-test/catalogue/actif/card-hashes.json`, rulings inclus —
> copié par `scripts/build-mobile.mjs --test` sur `dist-mobile/card-hashes.json`) :
> rulings + traductions FR (public/) présents sans synchro, comme l'app PC de test.

### Release
```bash
npm run release -- <version>      # Package complet (PC + Android)
npm run release -- <version> --essai # Test sans commit/tag
npm run release:check            # Vérifie les pré-requis
```

---

## 🤖 **Modèles IA**

### 1. Détection (YOLO11s-pose)
- **Fichier** : `public/models/yolo11s-pose-riftbound-dyn.onnx`
- **Format** : ONNX float32
- **Tâche** : Détection des cartes (bounding box + 4 keypoints pour les coins)
- **Input** : Variable (320px en camera mode, 416px en photo mode)
- **Output** : `class_id`, `cx`, `cy`, `w`, `h`, `x1`, `y1`, `x2`, `y2`, `x3`, `y3`, `x4`, `y4`
- **Classe** : `0` (carte)
- **Seuil de sharpness** : 100 (variance Laplacienne à 64x64)

### 2. Reconnaissance (DINOv2-small)
- **Fichier** : `public/models/dinov2s-ft-fp16.onnx`
- **Format** : ONNX float16
- **Tâche** : Identification de la carte (quand la couleur hésite)
- **Input** : 168x168px (artwork crop)
- **Fallback** : Empreinte couleur (grille 16x16 RGB + histogramme égalisé)

### 3. Empreinte couleur (Fingerprint)
- **Methode** : Grille 16x16 pixels sur le crop artwork
- **Prétraitement** : Histogramme égalisé (par canal RGB)
- **Similarité** : Cosine similarity entre vecteurs 768D (256 cells × 3 channels)
- **Seuil** : 
  - > 0.95 → "Sûr"
  - 0.90-0.95 → "Probable"
  - < 0.90 → "Incertain" (demande à l'utilisateur)

### Adaptive Crop (par type de carte)
| Type de carte | Bottom edge | Raison |
|---------------|-------------|--------|
| `unit`, `spell`, `gear`, `rune` | 0.55 | Layout standard |
| `legend` | 0.85 | Texte plus petit |
| `battlefield`, `*a*`, `*-star-*` | 0.95 | Full-art |

---

## 🔄 **Synchronisation PC ↔ Mobile**

### Protocole v3
- **Transport** : HTTP local (non chiffré, mais contenu chiffré)
- **Chiffrement** : AES-256-GCM (pour les données) + HMAC-SHA256 (pour l'intégrité)
- **Dérivation de clé** : HKDF-SHA256 (à partir du secret partagé)
- **Authentification** : 
  - Header `X-RB-Device` : ID du device
  - Header `X-RB-Time` : Timestamp UTC
  - Header `X-RB-Nonce` : Nonce unique
  - Header `X-RB-Sig` : HMAC du message (méthode + path + time + nonce + body hash)
- **Validité** : ±5 min sur le timestamp, nonces mémorisés 10 min
- **Découverte** : mDNS (`_riftbound._tcp`) ou scan /24

### Ports
| Version | Port | Dossier données | ID PC (hash) |
|---------|------|-----------------|--------------|
| Production | **47321** | `%APPDATA%\riftmancer` | Change tous les jours (UTC) |
| Test | **47322** | `%APPDATA%\riftmancer-test` | Change tous les jours (UTC) |

### Points de terminaison
| Endpoint | Méthode | Description |
|----------|---------|-------------|
| `/api/pair` | POST | Appairage (QR code, validité 5 min) |
| `/api/hello` | GET | Ping public (retourne `app`, `proto`, `pcIdHash`) |
| `/api/sync` | POST | Sync des données (chiffré) |
| `/api/prices` | GET | Récupération des prix |
| `/api/catalog` | GET | Récupération du catalogue |

### Données synchronisées
- `copies` (collection)
- `wishlist` (records `wish:<cardId>`, quantité voulue — hook `src/hooks/useWishlist.js`)
- `boxes`
- `decks`
- `people`
- `loans`
- `trades`
- `matches`
- `learned` (corrections scanner)
- `boards` (annotations de la planche de deck, `deck:<id>` / `world:<slug>` — IndexedDB v8, PLAN-planche-deck.md)

---

## 🗃️ **Stockage des données**

### PC (Electron)
- **Base de données** : SQLite (`%APPDATA%\riftmancer\collection.sqlite`)
- **Tables** :
  - `records` : `collection`, `id`, `data` (JSON), `updatedAt`, `deleted`, `seq`, `origin`
  - `meta` : Métadonnées
- **Sauvegardes** : 30 dernières dans `backups/` (automatique au lancement/fermeture)
- **Prix** : `prices.json` (Cardmarket, mise à jour quotidienne)

### Mobile (Capacitor)
- **Base de données** : IndexedDB (`riftbound-collection`, version 7)
- **Stores** : 1 par collection (`copies`, `wishlist`, etc.)
- **Flag `dirty`** : Marque les changements non synchronisés

### Contenu des cartes
- **Images** : `public/cards/<id>.webp` (2048px)
- **Miniatures** : `public/cards/thumbs/<id>.webp` (300px)
- **Catalogue** : `public/card-hashes.json` (métadonnées + fingerprints couleurs `f` + **signatures IA `e` par carte** + header `embeddings` (moteur, `modelSha256`, seuils) + `artGroup` des reprints)
  - Signatures IA régénérées localement : `node scripts/build-embeddings.mjs` (lit `public/cards/*.webp` + `public/models/dinov2s-ft-fp16.onnx`, cache `model/cache/`) — sans elles, Réglages → Scanner affiche « IA indisponible : empreinte couleurs utilisée ».
  - Groupes de reprints : `node scripts/catalog-groups.mjs` (après build-embeddings). Header public : `npm run catalog:base` → `public/catalog-base.json`.
- **Modèles** : `public/models/` (YOLO detecteur + DINOv2 reconnaissance)

### Rulings (FAQ) et affichage FR
- **Rulings** : couche « rulings » (rifthunt `/bulk/rulings`, FAQ anglais CC BY-SA 4.0) → `src/lib/rulings.js`, affichés dans `src/components/collection/RulingsList.jsx`
- **Vue FR** : `src/lib/rulingsFr.js` — deux niveaux, hors ligne : (1) traductions FR complètes et curatées de `public/rulings-fr.json` (clé = nom FAQ + id de ruling, servi comme fichier statique ; couverture 167/167 rulings, 71 cartes ; à mettre à jour quand la FAQ évolue — les ids inconnus retombent automatiquement) ; (2) sinon vue terminologique déterministe (noms de cartes officiels FR `nameFr` + glossaire de mécaniques vérifié contre les textes FR officiels `textFr`) — jamais de traduction mot à mot de la grammaire anglaise. Mémoïsé par catalogue/entrée + version de la couche. Bascule FR/EN dans l'en-tête de la section (défaut = préférence d'affichage FR). Tests : `tests/rulingsFr.test.mjs`
- **Rulings à traduire** : `missingCuratedRulings()` (src) / `content.rulingsFrMissing()` (electron/content.cjs, lu depuis `dist/rulings-fr.json`) → notification Electron à l'installation d'une couche rulings (main.cjs) + badge `status().rulingsFrMissing` dans Réglages → Contenu (ContentSection.jsx)
- **Textes de cartes FR non officiels** : `public/card-texts-fr.json` (clé = oracle, repli id ; 390/390 oracles sans textFr officiel couverts — les promos héritent de la traduction de l'original via l'oracle) chargé au démarrage (`useStartup.js → loadCardTextsFr`), servi par `cardLocale.js → getLocalizedText` (textFr officiel > non officiel marqué « Traduction française non officielle » dans CardZoom > anglais ; bascule FR/EN de la fiche). Tests : `tests/cardTextsFr.test.mjs`
- **Skill** : `.vibe/skills/riftmancer-traductions-fr/SKILL.md` — workflow de traduction/validation des deux fichiers

---

## 📡 **Récupération des prix (Cardmarket)**

### Source
- **Fichiers** : 
  - `productCatalog/productList/products_singles_22.json` (liste des produits)
  - `priceGuide/price_guide_22.json` (prix)
- **Fréquence** : 1 fois/jour (PC) ou manuelle (Mobile)
- **Mapping** : Via [rifthunt.com API](https://rifthunt.com/api) (pour les IDs Cardmarket)

### Stockage
- **PC** : `%APPDATA%\riftmancer\prices.json`
- **Mobile** : Reçu via sync `/api/prices`
- **Historique** : 31 jours par carte (pour les graphiques)

---

## 🎯 **Reconnaissance des cartes**

### Pipeline
1. **Détection** (YOLO11s-pose) → Localisation des cartes dans l'image
2. **Crop** → Extraction du rectangle de la carte (perspective warp si nécessaire)
3. **Artwork Crop** → Découpage de la zone illustration (adaptatif par type)
4. **Fingerprint** → Grille 16x16 couleurs (histogramme égalisé)
5. **Match** → Cosine similarity avec le catalogue
6. **Si incertain** → DINOv2 sur les 100 meilleurs candidats

### Seuil de décision
| Score | Décision | Action |
|-------|----------|--------|
| > 0.95 | "Sûr" | Ajout automatique |
| 0.90-0.95 | "Probable" | Ajout automatique |
| < 0.90 | "Incertain" | Demande à l'utilisateur (5 choix) |

### Cas spéciaux
- **Battlefields** : Test en rotation 0°, 90°, 180°, 270°
- **Reprints** : Même art → choix du set (mémorisé pour la session)
- **Alternate Arts** : Traité comme carte séparée
- **Signed Cards** : Regroupé avec la version régulière

### Refonte Scanner (archive/maquettes/parties/scanner.html d1–d4, mobile.html S1–S4)
- **Modes PC** : `src/desktop/pages/ScanPage.jsx` (classe racine `.scanp`) — Webcam (+ vue **Session** `src/components/scanner/ScanSession.jsx`, activée d'office avec Mains libres), Photos, Grille. Liste « À ajouter » = `.queue` à droite (lignes `PendingRow.jsx` : case, vignette 52 px, EN/FR/CN, ✦, état, − n ＋, ligne orange « pas sûr — laquelle ? »).
- **Mobile** : `src/components/scan/ScanTab.jsx` (`.mapp`) — caméra plein écran (`.camtop`/`.camside`/`.found`), feuille « À ajouter » repliable/dépliable, photos (`.drop2`), session (`.stage`/`.stack`/`.cnt3`/`.stripm`), grille.
- **Grille « lignes × colonnes »** : `src/lib/gridScan.js` — `createGridWatcher({ expected: {rows, cols} | null })` ; états `missing` (trous, `gridHoles`) / `toomany` ; `fire` seulement si `count === rows×cols` **et** `gridSlots` donne les bonnes bandes ; `cellLabel(slot, cols)` → « L3·C1 » ; `gridHint(state, count, fx)`. Préférences `gridMode`/`gridRows`/`gridCols` (`uiPrefs.js`, prefsVersion 6). Panneau `GridSetup.jsx` (auto/fixe, steppers 1–5 × 1–6, presets, mini-grille). « Prendre quand même ? » en deux appuis si une case manque. Vérification : `PhotoScanView.jsx` affiche L·C + prix, bloque « Ajouter les n cartes » tant qu'une carte n'est pas identifiée (« Retirer cette case »), pochette classeur = grille fixée (`usePhotoScan.js` renumérote avec `expected.cols`).
- **CSS** : blocs `.scanp` (PC) et `.mapp` (mobile) en fin de `src/index.css`, portés des maquettes (`--mhex`/`--mcut`, keyframes `scsl`/`scblink`/`scland`, coupés si `rf-calm`).

---

## 🧪 **Tests**

### Commandes
```bash
npm test                 # Tous les tests Node.js
npm run test:e2e        # Tests end-to-end (Electron)
npm run lint             # Lint ESLint
npm run eval:matcher    # Benchmark reconnaissance (rapport dans model/eval-report.json)
npm run eval:detector    # Benchmark détection
```

### Pré-requis pour les tests
- `public/card-hashes.json` (catalogue)
- `public/cards/` (images des cartes)
- Si manquant : `npm run content:import -- <dossier>`

---

## ⚙️ **Configuration**

### Fichiers importants
| Fichier | Rôle |
|---------|------|
| `CLAUDE.md` | Point d'entrée Claude Code (règles + skills) ; wrappers `.claude/skills/<nom>/SKILL.md` → contenu canonique `.vibe/skills/<nom>/SKILL.md` (`.claude/` est gitignoré) |
| `AGENTS.md` | Règles non négociables (lu aussi par Codex / Cursor / Copilot) |
| `package.json` | Version, scripts, dépendances |
| `vite.config.js` | Configuration Vite |
| `capacitor.config.json` | Configuration Capacitor |
| `electron/builder-config.js` | Configuration electron-builder |
| `android/keystore.properties` | Clé de signature Android (exclu du Git) |

### Variables d'environnement
| Variable | Usage |
|----------|-------|
| `RB_KEYSTORE` | Chemin vers keystore Android |
| `RB_KEYSTORE_PASSWORD` | Mot de passe keystore |
| `RB_KEY_ALIAS` | Alias de la clé |
| `RB_KEY_PASSWORD` | Mot de passe de la clé |
| `CSC_LINK` | Chemin vers le certificat Windows |
| `CSC_KEY_PASSWORD` | Mot de passe du certificat |

---

## 🐛 **Problèmes connus & Workarounds**

| Problème | Cause | Solution |
|----------|-------|----------|
| **SmartScreen bloque l'installeur** | Pas de signature Microsoft | "Plus d'infos" → "Exécuter quand même" |
| **Prix non mis à jour** | Échec téléchargement Cardmarket | Relancer manuellement dans Réglages → Prix |
| **Sync bloquée** | Pare-feu | Autoriser le port 47321/47322 (TCP) |
| **Cartes non reconnues** | Modèles manquants | Vérifier `public/models/` et `public/card-hashes.json` |
| **Build Android échoue** | Android SDK manquant | Installer Android Studio + SDK |
| **ONNX Runtime manquant** | Build sans dépendances | `npm install` puis rebuild |

---

## 📚 **Ressources externes**

- **API Riot** : [playriftbound.com/en-us/card-gallery/](https://playriftbound.com/en-us/card-gallery/) (source des images)
- **Cardmarket** : [cardmarket.com](https://www.cardmarket.com/) (prix)
- **Rifthunt** : [rifthunt.com/api](https://rifthunt.com/api) (IDs Cardmarket)
- **riftboundfr.fr** : [riftboundfr.fr](https://riftboundfr.fr) (traductions FR)

---

> **⚠️ IMPORTANT** : Ce fichier est **optimisé pour l'IA**. Si tu modifies le projet, mets à jour ce fichier pour que je reste efficace !

### Univers Collection — nouvel aspect « couleurs actuelles » (PLAN-collection-ecrin.md + PLAN-mobile-univers.md § 3, maquette `archive/maquettes/jeux/collection-or.html#A`)

- **Habillage PC** (remplace `Sidebar.jsx`, supprimé) : `src/desktop/CollectionTopBar.jsx` (R doré, onglets cabochons `COLLECTION_TABS`, gemme `.ctop-gem` qui glisse sous l'onglet actif, ← / → au clavier, aide, Réglages, recherche Ctrl K, Scanner, bouton JEUX), `src/desktop/CollectionStatusBar.jsx` (TRÉSOR · valeur + depuis lundi · ajouts de la semaine · % complète · synchro téléphone · contenu à valider · version — reprend l'ancienne « zone d'état »), `src/desktop/CollectionBackdrop.jsx` (aurore 3 taches floues, motif d'hexagones, poussière d'or PC seulement, absente si `motionOk()` faux ; aussi monté par `App.jsx` côté Collection avec `dust={false}`). Résumé : `src/hooks/useCollectionSummary.js` (mêmes calculs que `collectionStats.collectionSummary`). Montage dans `DesktopApp.jsx` (`.cuniv` > backdrop + barre du haut + `<main className="cpage" key={page}>` + barre d'état).
- **Styles** : `src/styles/collection-look.css` (importé par `main.jsx`, scopé `[data-universe="collection"]`). Classes d'accroche posées dans le JSX sans changer le contenu : `rf-hero`, `rf-foil`, `rf-eyebrow`, `rf-medal`(`-ok`), `rf-masterpiece` (`--dom` = couleur du domaine : rayons + halo), `rf-glass-in`, `rf-spark`, `rf-setname`, `rf-shelf` / `rf-shelf-title` / `rf-shelf-row` / `rf-cta` (`CollectionParts.Shelf`), `rf-tile` (`CardTile`), `rf-glass-panel` (`AtelierFilters`), `rf-atelier-bar` (`CardsPage`), `hp-set` + `--sc` (`HexPortal` prop `color`). Mobile : mêmes couleurs sur `.mhero`, `.medal4`, `.sect h4`, `.rf-mvit` (vitrine de `TreasureMobile`), `.tabbar`.
- **Couleurs** : `src/lib/setColors.js` (`SET_COLORS`, `setColor(code)`, `domainColor(card)`), test `tests/setColors.test.mjs`. Aucune nouvelle couleur de thème : accent = `state.info #8fb8e8`.
- **Animations** (toutes coupées par `rf-calm` / mouvement réduit) : fondu + glissement au changement de page (`.cpage`), gemme qui glisse, cascade des 30 premières `rf-tile` (`nth-child`), chiffres des médailles qui défilent une fois par session (`CountUp` dans `CollectionTreasure.jsx`), chargement doré (`PageLoading.jsx`, `.rf-skel`, visible après 120 ms), pulsation + éclat de l'onglet Collection à chaque ajout et célébration quand une extension **passe** à 100 % (`src/desktop/CollectionCelebration.jsx`, `newlyCompleted` / `completedCodes` dans `collectionStats.js`, test `tests/collectionLook.test.mjs`), reflet au survol (`.rf-tile:hover`), reflets `-webkit-box-reflect` réservés aux étagères (jamais dans la grille de l'Atelier).

