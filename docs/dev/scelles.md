# Produits scellés (écran « Scellés »)

Hors périmètre : Grand Livre / Investissement. Voir aussi `collection.md` (enregistrements), `stockage-prix.md` (prix), `interface-pc-mobile.md`, `build.md` (scripts). Boosters virtuels : `collection.md`.

## Types et données Cardmarket (vérifié le 20/12/2026)
- Catalogue Cardmarket : `products_nonsingles_22.json` (`{ idProduct, name, categoryName, idExpansion, dateAdded }`), cotes dans `price_guide_22.json` (`trend`, repli `avg` ; `low`, `avg7`, `avg30` souvent `null`).
- `categoryName` → `kind` : Display → `display`, Booster → `booster`, Champion Decks → `deck`, Box Sets → `coffret` sauf `Trial Deck` → `deck`, `Pre-Rift Event Kit` → `kit`, `Vault` → `vault`, `Bundle` → `bundle`. `RB Set` (lots « Common Set ») est exclu.
- `SEALED_KINDS` (`src/lib/sealed.js`) reste rétrocompatible : `booster display coffret starter autre deck kit vault bundle`.
- `EXCLUDED` (`scripts/build-sealed-catalog.mjs`) : Cases de 6 displays et Trial Decks ne reviennent pas au catalogue.

## Catalogue `public/data/sealed-catalog.json`
- `{ version, products: { "<idProduct>": { kind, set, name, nameFr, msrp, badges, dateAdded, color, lang, tcgId, contents: { decklist: [{ cardId, n }], promos, boosters, random } } } }`.
- `badges` ⊂ `exclusif | evenement | worlds | vault` ; `msrp` saisi à la main, `null` si inconnu.
- `cardId` = id de `public/card-hashes.json` (fichier bloqué : vérifier avec `getMatcher().cards`).
- `decklist` vide → « contenu à venir ».

## Scripts
- `node scripts/build-sealed-catalog.mjs` : fusionne, sans écraser `nameFr`, `msrp`, `badges`, `contents` ; table `idExpansion → set` écrite en dur.
- `node scripts/fetch-sealed-images.mjs [--force|--dry|--recut]` : photos dans `public/sealed/`, détourage (`cutoutProduct`, `dropBubbles` retire les pastilles « x16 »), couleur `dominantColor` → champ `color` (jamais par-dessus une valeur posée).
- Détourage : repli sur le blanc pur si plus de 30 % du produit est effacé (boîtes crème). `--recut` retélécharge : on ne redétoure pas un fichier déjà détouré.
- Photos manquantes chez TCGplayer : `RIFTBOUND_SLUGS` (riftbound.org, 1 requête / 1,5 s).
- `node scripts/fetch-sealed-decklists.mjs` : listes « Cards » des decks publiées par Riot → `contents.decklist` ; les decks à venir n'en ont pas.

## Modèle
- Collection `sealed` : champs de `normalizeSealed` : `cmProductId`, `lang`, `condition` (`intact|abime|ouvert-garde`), `location`, `fees`, `status` (`stock|preorder`), `deposit`, `dueAt`, `targetPrice`, `wanted` (`qty` peut valoir 0).
- `value` (manuel) ne sert que sans prix Cardmarket (`sealedUnitValue`) ; `sealedTotals` ignore les précommandes et `qty: 0`.
- Collection `sealed_exits` : `{ id, sealedId, cmProductId, name, kind: vendu|echange|offert|ouvert, qty, price, fees, paidUnit, at, note }`, synchronisée (`src/lib/collectionDB.js` et `electron/server.cjs`).
- `exitOne` décrémente sans passer sous 0 et garde la ligne à `qty: 0` ; `realizedGain` seulement pour `vendu` ; `exitsSummary` : gain inconnu si un prix manque.
- Migration douce à l'ouverture de l'écran (`migrateSealed`, `matchCatalog` par nom), jamais dans l'upgrade IndexedDB.

## Prix
- `buildSealedPrices` / `updateSealedHistory` : `src/lib/priceBuilder.js` **et** copie CJS dans `electron/prices.cjs` (parité testée). `PRICE_FORMAT` identique des deux côtés.
- Un échec du téléchargement scellé ne fait jamais échouer les prix des cartes.

## Écran
- Entrées : PC onglet « Scellés » (`CollectionTopBar.jsx` → `src/desktop/pages/SealedPage.jsx`) ; téléphone `CollectionTab.jsx` et `MoreTab.jsx`.
- `src/components/sealed/` : `SealedVault` (état), `SealedPanel`, `SealedPortal`, `SealedChapter`, `SealedCard`, `SealedCodex` (fiche), `SealedForm`, `BreakSealSheet` (sortie), `ExitsHistory`, `MessagerBand`, `SealedBox`, `WaxSeal`, `sealedLabels.js`.
- Logique `src/lib/sealedVault.js` : `screenModel`, `vaultModel`, `outGroup` (hors extensions OGN SFD UNL VEN RAD ; decks Vayne / Shyvana → `reckoning`), `entryShown`, `sortEntries`, `productBadge`.
- Lecture `src/lib/sealedCatalog.js` ; photos `src/lib/sealedImages.js` ; styles `src/styles/sealed.css` (jetons seulement).
- Vocabulaire à l'écran : « Scellés », « Fiche produit », « Ouvert / vendu » (noms de fichiers inchangés). Textes d'au moins 12 px.

## Règles d'écran (retours du 20/12 et du 24/12/2026)
- Une fiche par produit : une langue (`lang`) qui a un équivalent anglais est masquée (`sealedLangGroups`, `sealedMainProducts`) et ses exemplaires comptent pour l'anglaise ; sinon elle reste.
- Une version FR/CN garde son prix ; à l'enregistrement, la langue choisie désigne le produit (`productInLang`). Fiche : sélecteur `.codex-langs`.
- Sans photo : zone vide de même encombrement. Photos détourées sans fond, panneaux sombres teintés par `--pc` (plus de papier ivoire).
- « Bientôt » : seulement avec une date dans `UPCOMING` (`sealedVault.js`, à compléter à chaque annonce) ; sans prix, la carte dit « Sans prix ».
- Sur ces produits : « Précommandé » (`adjustPreorder`), puis − / + et « Reçu » (`receivePreorder`).
- « Je l'ai » ouvre le formulaire sur le prix payé (`quick`) ; rien n'est enregistré avant validation.
- `SealedForm` : Échap ou retour Android annule, un clic à côté ne ferme pas.
- La fiche s'ouvre en haut ; le retour rend la liste à sa place (`openCodex`, `listTop`).
- Barre : Tout / Possédés / Souhaits / Précommandes + tri ; tri, souhaits ou précommandes → liste à plat. Filtre « Sorties ». Collée en haut sur PC seulement.

## Fiche produit et liens
- Contenu d'un deck : une vignette par carte avec quantité, possession **par exemplaire et par oracle** (`deckOwnership`, `groupKey`), badge « 1/3 » ; clic → fiche carte (`onOpenCard`).
- Cartes les plus chères (`src/lib/sealedTopCards.js`) : deck → sa liste ; booster/display → l'extension ; coffrets, vaults, kits, bundles → rien. ♡ via `wishlist.byCard`.
- « Où la trouver » d'une carte : `productsForCard` (`src/lib/sealedCatalog.js` ; `garanti | promo | hasard` ; sans versions de langue, un seul booster ordinaire par extension), onglet de `CardReliquary.jsx` (`src/components/collection/reliquary/WhereTab.jsx`).
- « Ouvert » : `onOpenScan(item, openSourceLabel(item))` ouvre le scanner.

## Tests
Tests de prix : `import './helpers.mjs'` en tête. `node --test tests/prices.test.mjs` pour les cartes.

`node --test tests/sealed.test.mjs tests/sealedPrices.test.mjs tests/sealedVault.test.mjs tests/sealedImages.test.mjs tests/sealedImagesFetch.test.mjs`

L12 : `SealedForm` est une feuille `.sheet.seal-form` (cire dorée, « Plus de détails » replié sauf en modification).
