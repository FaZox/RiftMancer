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
- **Miniatures** : `public/cards/thumbs/<id>.webp` (300px) ; sur téléphone, `fullImageSrc` rend la grande image reçue du PC seulement si elle existe, sinon la miniature (un fond CSS n’a pas de secours `onError`)
- **Catalogue** : `public/card-hashes.json` (métadonnées + fingerprints couleurs `f` + **signatures IA `e` par carte** + header `embeddings` (moteur, `modelSha256`, seuils) + `artGroup` des reprints)
  - Signatures IA régénérées localement : `node scripts/build-embeddings.mjs` (lit `public/cards/*.webp` + `public/models/dinov2s-ft-fp16.onnx`, cache `model/cache/`) — sans elles, Réglages → Scanner affiche « IA indisponible : empreinte couleurs utilisée ».
  - Groupes de reprints : `node scripts/catalog-groups.mjs` (après build-embeddings). Header public : `npm run catalog:base` → `public/catalog-base.json`.
- **Modèles** : `public/models/` (YOLO detecteur + DINOv2 reconnaissance)

### Rulings (FAQ) et affichage FR
- **Rulings** : couche « rulings » (rifthunt `/bulk/rulings`, FAQ anglais CC BY-SA 4.0) → `src/lib/rulings.js`, affichés dans `src/components/collection/reliquary/RulingsTab.jsx`
- **Vue FR** : `src/lib/rulingsFr.js` — deux niveaux, hors ligne : (1) traductions FR complètes et curatées de `public/rulings-fr.json` (clé = nom FAQ + id de ruling, servi comme fichier statique ; couverture 167/167 rulings, 71 cartes ; à mettre à jour quand la FAQ évolue — les ids inconnus retombent automatiquement) ; (2) sinon vue terminologique déterministe (noms de cartes officiels FR `nameFr` + glossaire de mécaniques vérifié contre les textes FR officiels `textFr`) — jamais de traduction mot à mot de la grammaire anglaise. Mémoïsé par catalogue/entrée + version de la couche. Bascule FR/EN dans l'en-tête de la section (défaut = préférence d'affichage FR). Tests : `tests/rulingsFr.test.mjs`
- **Rulings à traduire** : `missingCuratedRulings()` (src) / `content.rulingsFrMissing()` (electron/content.cjs, lu depuis `dist/rulings-fr.json`) → notification Electron à l'installation d'une couche rulings (main.cjs) + badge `status().rulingsFrMissing` dans Réglages → Contenu (ContentSection.jsx)
- **Textes de cartes FR non officiels** : `public/card-texts-fr.json` (clé = oracle, repli id ; 390/390 oracles sans textFr officiel couverts — les promos héritent de la traduction de l'original via l'oracle) chargé au démarrage (`useStartup.js → loadCardTextsFr`), servi par `cardLocale.js → getLocalizedText` (textFr officiel > non officiel marqué « Traduction française non officielle » dans CardReliquary > anglais ; bascule FR/EN de la fiche). Tests : `tests/cardTextsFr.test.mjs`
- **Skill** : `.vibe/skills/riftmancer-traductions-fr/SKILL.md` — workflow de traduction/validation des deux fichiers

---

## 📡 **Récupération des prix (Cardmarket)**

### Source
- **Fichiers** : 
  - `productCatalog/productList/products_singles_22.json` (liste des produits)
  - `priceGuide/price_guide_22.json` (prix)
  - `productList/products_nonsingles_22.json` (produits scellés : 143, dont 25 « RB Set » exclus)
- **Fréquence** : 1 fois/jour (PC) ou manuelle (Mobile)
- **Mapping** : Via [rifthunt.com API](https://rifthunt.com/api) (pour les IDs Cardmarket)

### Stockage
- **PC** : `%APPDATA%\riftmancer\prices.json`
- **Mobile** : Reçu via sync `/api/prices`
- **Historique** : 31 jours par carte (pour les graphiques)

### Produits scellés (lot A, `PRICE_FORMAT` 3)
- `prices.sealed` = `{ <idProduct>: [trend, low, avg7, avg30] }` (trend repli `avg`, produits sans prix absents, « RB Set » exclus ; ~100 cotés sur 118).
  `prices.sealedHist` = `{ days, sealed: { <idProduct>: [v…] } }` (tendance, même amincissement que `hist` : `thinHistory`/`mergeHistory` ont un paramètre `series`).
  `prices.sealedKnown` = idProduct vus (triés), pour repérer les nouveautés.
- Code : `buildSealedPrices`, `updateSealedHistory`, `CM_SEALED` dans `src/lib/priceBuilder.js` **et** dupliqués dans `electron/prices.cjs` (`doRefresh()`) ; téléphone : `refreshPrices()`.
  Test de parité ESM/CJS : `tests/sealedPrices.test.mjs`.
- Un échec du téléchargement scellé (`.catch(() => null)`) ne casse jamais les prix des cartes : l'ancien `sealed`/`sealedHist` est gardé.
- Le passage à `PRICE_FORMAT` 3 force une reconstruction immédiate de la table (l'historique est conservé).
- Catalogue : `public/data/sealed-catalog.json` (généré/fusionné par `node scripts/build-sealed-catalog.mjs`) ; lecture : `src/lib/sealedCatalog.js`
- Photos : `public/sealed/<idProduct>.webp` (800 px) + `thumbs/` (240 px), via `node scripts/fetch-sealed-images.mjs [--force|--dry]` (catalogue TCGplayer/tcgcsv catégorie 89 ; écrit `tcgId` dans le catalogue, ou `photo: true` pour une photo riftbound.org ou Cardmarket (11 photos 300 px reprises à la main dans le navigateur le 24/12/2026, déjà transparentes : `writeCut(…, { transparent: true })` ; le script ne sait pas les retélécharger, 403) ; produits dont le détourage par défaut trouait l'illustration (Radiance, Spiritforged…) : réglage par produit dans `CUT_OPTIONS` du script (`solid`, `holes`, `enclosed`, `bubbles`, `transparent`) ; l'appli n'affiche que les produits ayant l'un des deux ; 57 produits associés, Legacy sans image : 403 tant que TCGplayer ne les publie pas). Sondées au chargement du catalogue (`src/lib/sealedImages.js`, `sealedImage(id,{thumb})`, hook `useSealedImage`). Visuels Riot : suivis en local, exclus des versions publiques (`public/sealed/`, `dist/sealed/` dans `scripts/lib/content.mjs`) → boîte CSS.
  (`loadSealedCatalog`, `sealedPrice`, `sealedChange`, `sealedHistory`, `newSealedProducts`, `useSealedCatalog`). Champ `lang` (FR, CN…) pour les fiches par langue ;
  `set` = null quand le code d'extension est inconnu (Legacy, The Reckoning, Project K…). Voir `docs/dev/scelles.md`.

---


### Lot L6 : devise, cartes gradées, historique long
- **Devise d'affichage** (`rb.prefs.currency`: EUR/USD/GBP/CAD) : les données restent en euros ; `src/lib/currency.js` convertit à l'affichage (`euro()` de `prices.js` l'utilise). `electron/prices.cjs` télécharge le taux BCE (`eurofxref-daily.xml`) une fois par jour → `prices.json › fx { date, rates, at }`, envoyé au téléphone avec `/api/prices`. TCGplayer : rifthunt n'expose que `tcgId` (aucun prix) → pas de source TCGplayer.
- **Cartes gradées** : champ facultatif `grade { company, score, cert, value? }` d'une copie (`grading.js`, clé de pile `gradeKey`) ; `value` (€, manuel) remplace le prix Cardmarket dans `valueData`. Éditeur : `GradingEditor.jsx` (onglet Prix).
- **Plus-value par extension** : `valueData().plusValueSets / plusValueTotal` (copies avec prix payé), tableau `PlusValueTable.jsx`.
- **Historique** : périodes 1 mois / 3 mois / 1 an / depuis le début (`priceChart.js`). `thinHistory` ne supprime **jamais** les points hebdomadaires anciens (un point/jour 31 jours, puis le dernier de chaque semaine, sans limite d'âge).
