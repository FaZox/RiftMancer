# Pages Jeux : decks

Voir `jeux-pages.md` (navigation). Coach de deck : `jeux-univers.md`.

## Composition et stock
- La Légende est hors des 40 cartes ; le champion désigné fait partie du principal.
- Un code communautaire à 39, sans exemplaire du champion et sans carte inconnue, réintègre la copie désignée.
- Ancienne liste : `championAddition.js` vérifie la correction proposée dans le bandeau de l'éditeur avant ajout explicite.
- Import Riftbound France : la section `C:` donne le champion, à ajouter à `M:` ; une copie de plus déjà dans `M:` garde sa quantité.
- `deckAvailability.js` indexe les exemplaires actifs par impression et par carte de jeu ; un prêt actif prime sur l'affectation à un deck.
- `buildableDecks.js` classe les listes en cache, `purchasePlan.js` suggère un panier en centimes ; la consultation ne touche pas au stock.

## Versions jouées (RM01)
- `deckVersions.js` compare la liste au dernier instantané.
- Le compteur fixe la version au choix du deck (reprise comprise) ; la saisie rapide la résout à la validation.
- Saisie rétrospective : version inconnue par défaut ; les anciens matchs gardent leur attribution si le deck ne change pas.
- `usePlayedMatch` attend `useRecords.saveConfirmed` avant de valider. Champs synchronisés inchangés.

## Plans d'adversaire (carnet de réserve)
- `deck.opponents[]` : `basis`, `playOrder`, `threats`, `history` ; anciens plans lus avec des défauts, la duplication garde le précédent.
- Sauvegarde et synchro par le record Deck ; les codes publics excluent les notes. Avant retour à une ancienne version : sauvegarder le deck.

## Actions de la fiche deck
- PC `DeckWorkspace`, téléphone `DeckEditor` : « Tester une main » (`HandDialog`) et « Match-ups » (`openMatchups`, `src/lib/featureTips.js` → Matchs › Statistiques, `requestOpen({kind:'page', tab})` + `takeMatchTabIntent` au téléphone).
- « Simuler 1 000 mains » (`DeckTools`, onglet Main) : `simulateHands`, `src/lib/handStats.js`, graine `seededRand`.

## Conseils par Légende
- Calcul `src/lib/legendBrief.js` (cartes clés, présence, tendance, victoires depuis la couche « monde »).
- Textes à nous `public/legend-tips-fr.json` (`{ "<legendKey>": { plan, tips, play, updatedAt } }`, lecteur `src/lib/legendTips.js`, repli = phrase générée), gardés dans la copie publique.
- Fiche `src/components/jeux/LegendTips.jsx`, un hôte par interface : `openLegendTips(legendId, { deckId, mine })` (`src/lib/legendTipsNav.js`) depuis Méta, Deck › Adversaires, Table › Notes, QG.
- PC : portail sur `<body>` ; téléphone : **sans** portail (le Reliquaire mobile tient ses styles de `.mapp`).
- Test : `tests/legendBrief.test.mjs`.

## Quel deck jouer samedi ?
- `src/lib/expectedScore.js` : terrain du Cercle (Légendes des autres sur 30 j) ou présence du monde (parts 0..1 converties en %) ; chaque deck sur ses matchs, ramenés vers le taux du monde ou 50 % (poids 5 matchs).
- Carte du QG `src/components/jeux/DeckRanking.jsx` (PC `.a-main.rank`, grille 12). Test : `tests/expectedScore.test.mjs`.
- Sans match, aucun pourcentage ; decks non légaux non classés (`playable`) ; taux du monde recentrés sur la moyenne de l'échantillon (`worldRates`), OpenRift ne publiant que les mieux classés.

## Deck du monde ouvert (« Table de jeu »)
- `src/components/jeux/deckTable.jsx` (`DeckTable`), appelé par `MondeTournois`.
- PC : page dédiée (bandeau + 4 chiffres, visuels par section, « il manque n », « Voir possédés » : grisé = absente, cadre rose = en partie ; liste « j'ai / qté · prix », Échap, « Liste d'achat » copiée).
- Téléphone : onglets Cartes / Liste, barre « il te manque » en bas (`.jp.cols:has(.dt-m)` neutralise l'overflow du parent).
- Données `deckCollectionSummary` (manque par oracle, side inclus, prix non foil). Styles `.dt-*` (`arena-pages.css`).

## Planche de deck
- Calque plein écran (portail) : zoom, annotations (4 couleurs, 3 épaisseurs, Ctrl+Z), « Voir possédés » (oracle, side inclus), PNG 2000/1500 px + copie (PC) ou `Documents/Riftbound/` (Android).
- Annotations synchronisées par deck : collection `boards` (IndexedDB v8 + serveur) ; `removeDeck` pose aussi son tombstone.
- `src/lib/deckBoard.js` = **seule** source des positions (DOM, mini-carte, PNG) ; `src/lib/boardAnnotations.js` (géométrie SVG/canvas), `src/lib/boardPaint.js` (dessin, export).
- Vue `src/components/board/DeckBoard.jsx`, hook `src/hooks/useBoard.js`, CSS `pl-*` (`arena-pages.css`).
- Entrées ▦ (touche P au PC) : `deckTable.jsx` (`boardId="world:<slug>"`), `DeckWorkspace.jsx` et `DeckEditor.jsx` (`deck:<id>`) ; Méta › Mon Cercle, liste type (`meta:<id légende>`).
- « ➤ Discord » (`src/lib/shareDiscord.js`) : Android `SharePlugin.java` (`RiftboundShare`, PNG joint, repli menu de partage) ; PC image copiée puis `discord:open` (adresses fixes), Ctrl+V. 1500 px si > 10 Mo. Ni webhook ni envoi automatique.
- Tests : `tests/deckBoard.test.mjs`, `tests/boardAnnotations.test.mjs`, `tests/syncproto.test.cjs` (`boards`).

## Aperçu de l'éditeur (PC)
Colonne de droite `PREVIEW_CSS` = clamp(340px, 21.5vw, 460px), catalogue 360/400 px (`DeckCatalog.jsx`) ; sans survol, la Légende du deck.
