# Souhaits mobile : « Grand livre » — fichier de travail

> Préparé le 2026-11-28. Ce fichier couvre **l'interface Android / téléphone** (`src/App.jsx`, interface choisie quand `usePcInterface` est faux).
> La version PC a son propre fichier : `maquettes/PLAN-souhaits-grand-livre.md` (dit « **plan PC** » ci-dessous). Les deux partagent les décisions, la logique (`src/lib/wishlistView.js`, champ `priority`) et l'onglet ♥ Souhait du zoom : ce fichier ne décrit que **ce qui change sur téléphone**.
> Il suit les règles mobiles déjà en place (`maquettes/PLAN-mobile-cartes-collection-zoom.md`, dit « **plan mobile refonte** ») : classes scopées sous `.mapp`, `Sheet.jsx` restylé, `useBackHandler`, cibles ≥ 44 px.

---

## 0. Démarrage rapide

**Maquette (4 écrans de téléphone, 390 × 844, tout est cliquable)** : `maquettes/souhaits-mobile.html`

```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Lancer cette commande depuis la racine du projet, puis ouvrir `http://localhost:5181/maquettes/souhaits-mobile.html`.

| Écran de la maquette | Section ici |
|---|---|
| 1 · Souhaits — le Grand livre | §3 |
| 2 · Feuille de filtres | §4 |
| 3 · Zoom — onglet ♥ Souhait | §5 |
| 4 · Panier Cardmarket | §6 |

Les 4 téléphones partagent le même état : un filtre coché sur l'écran 2 se voit sur l'écran 1, une ligne touchée sur l'écran 1 s'ouvre dans l'écran 3.

**Ordre** : implémenter **d'abord le PC** (plan PC §7, étapes 1 à 3 au minimum : logique, `WishGauge`, onglet ♥ Souhait), puis le téléphone.

---

## 1. Décisions (téléphone)

| Sujet | Décision |
|---|---|
| Design | Le **Grand livre** du PC adapté au téléphone : une colonne, une main, pas de survol. |
| Accès | **Inchangé** (décision mobile validée) : **♥ + nombre** dans l'en-tête de Collection (`TreasureMobile.jsx` → `requestOpen({ kind: 'more', id: 'wishlist' })`) et entrée **Souhaits** dans « Plus ». La barre du bas reste sur **Plus** (actif). |
| En-tête | « ‹ » (retour) + **« Souhaits »** Cinzel 24 px or + « 36 cartes » en petit. **Pas de menu ⋯** (comme Cartes mobile, où il a été retiré). |
| Filtres | Le panneau de gauche du PC devient une **feuille du bas** (bouton « Filtres » + badge). Les **statuts** restent visibles en **puces qui défilent** sous la recherche. |
| Actions d'une ligne | **Balayer la ligne vers la gauche** fait apparaître **＋ Obtenue** et **♥ Retirer**. Toucher la ligne = zoom, onglet **♥ Souhait**, où se règlent quantité, alerte et priorité. Pas de stepper ni de champ d'alerte dans la ligne (trop petit au doigt). |
| Panier | Barre **collée au-dessus de la barre d'onglets** ; elle ouvre une **feuille** avec le détail et les boutons Copier / Ouvrir Cardmarket. |
| Zoom | Le Reliquaire mobile existant (`CardReliquary.jsx`, branche `mobile`) + l'onglet **♥ Souhait** partagé avec le PC (`WishPane.jsx`). |

---

## 2. Où

- `src/components/more/MoreTab.jsx` : section `wishlist`. Aujourd'hui elle affiche l'en-tête générique (flèche + titre) puis `WishlistView`. La section Souhaits aura **son propre en-tête** (§3.1) : ne plus afficher l'en-tête générique quand `section === 'wishlist'`.
- `src/components/collection/WishlistView.jsx` : **réécrit** en Grand livre téléphone (garder le nom de fichier pour limiter les changements ; son export `AlertInput` disparaît au profit de `WishGauge`, plan PC §5.1).
- Zoom : `MoreTab` ouvre aujourd'hui `CardZoom` avec seulement `cardId`. Il faut lui passer **`list`** (ids de la liste affichée, fenêtre ±30), **`tab: 'wish'`** et **`forge`** pour le ＋ (§3.4). `CardZoom` délègue déjà à `CardReliquary` sur téléphone.
- Styles : section « Souhaits mobile » sous `.mapp` dans `src/index.css` (les classes de la maquette `.sum`, `.crow`, `.chip`, `.alm`, `.lhm`, `.swl`, `.lrm`, `.gm`, `.bask`, `.statm`, `.priom`, `.bkrow`, `.bktot`, `.wfr`… à traduire et scoper).

---

## 3. Écran principal — le Grand livre (écran 1)

### 3.1 Haut de page (défile avec la liste)
1. **En-tête** : bouton « ‹ » 44 × 44 (= `setSection(null)`, comme le bouton retour Android), « Souhaits » + « {n} cartes ».
2. **3 médaillons hexagonaux** sur une ligne (hauteur 70, style des médaillons de `TreasureMobile`) : **À obtenir** (corail, nombre d'exemplaires manquants) · **Coût restant** (or, arrondi à l'euro) · **Alertes** (vert, nombre de souhaits sous le prix d'alerte).
3. **Recherche** pleine largeur (46 px, bord or, coins biseautés) avec le nombre de résultats à droite. Vraie saisie (la maquette n'en montre que l'aspect) : même règle que le PC (`filterWishRows`, nom complet FR / EN, numéro).
4. **Rangée qui défile** (`overflow-x: auto`, sans barre) :
   - bouton **« Filtres »** (bord or) avec **badge hexagonal** = nombre de filtres actifs (extensions + domaines + priorité) ;
   - les **filtres actifs en étiquettes** (booster / rune / ★), × pour retirer ;
   - les **5 statuts en puces** (pastille de couleur + libellé + nombre), une seule active (bord or). Mêmes statuts et couleurs que le PC (plan PC §2.1).
5. **Bandeau d'alerte** (si au moins une alerte et que le statut actif n'est pas « Sous mon prix ») : cloche dans un hexagone vert qui sonne doucement, « **10 cartes** sous ton prix d'alerte », jusqu'à 4 miniatures. Toucher = statut « Sous mon prix ».
6. **Ligne de tri** : « 29 SOUHAITS » à gauche (petites capitales), « Tri : Priorité ▾ » à droite (`select` natif, mêmes 5 tris que le PC).

### 3.2 Ligne de souhait
Grille `62px | 1fr`, padding `10px 14px`, filet bas.
- **Vignette** 62 px (`thumbSrc`, en couleur ; désaturée si obtenue) avec **badge hexagonal** en haut à droite `possédées/voulues` (corail ; **vert** si obtenue).
- **Nom complet** Cinzel 14 px (une ligne, « … ») + runes du domaine.
- Ligne 2 (11 px gris) : mini-booster 16 px, code d'extension · numéro, gemme, **priorité** ★★☆.
- Ligne 3 : **cote** Cinzel 15 px · **courbe 30 j** 64 × 20 (`Sparkline`) · variation 7 j · à droite pastilles hexagonales possédées / voulues, ou « ✓ obtenue » en vert.
- Ligne 4 (non obtenue) : **pastille d'alerte** `≤ 44,00 €` (verte si atteinte ; « 🔔 Fixer une alerte » en pointillés s'il n'y en a pas) + **jauge** 6 px + écart (« ✓ sous ton prix » / « +3,85 € »). Composant `WishGauge` en mode `compact` sans champ (`showInput={false}`).
- **Sous mon prix** : liseré vert à gauche + fond dégradé vert, comme le PC.

### 3.3 Balayage
- Glisser la ligne vers la **gauche** au-delà de **60 px** : elle reste ouverte à **−124 px** et montre 2 **hexagones** 48 × 54 : **＋ Obtenue** (or) et **♥ Retirer** (corail), avec petit libellé.
- **Une seule ligne ouverte à la fois** ; toucher ailleurs (ou la ligne ouverte) la referme. Le défilement vertical reste prioritaire (`touch-action: pan-y` ; on ne capte le geste que si le mouvement est d'abord horizontal, > 10 px).
- Sous la liste, un rappel discret : « ← balaie une ligne pour ＋ ou ♥ · touche-la pour la régler ».
- Animation 250 ms `cubic-bezier(.2,.8,.2,1)` ; instantané si animations coupées (`motionOk()`).

### 3.4 Actions
- **Toucher la ligne** = zoom (`list` = liste affichée, `tab: 'wish'`).
- **＋ Obtenue** = zoom avec la feuille d'ajout ouverte (`forge: true`, `AddCopiesPanel` en feuille, plan mobile refonte §6.4). Même règle que le PC (plan PC §1).
- **♥ Retirer** = `setWanted(cardId, 0)` + notification **Annuler** (`offerUndo`, `UndoBar`), qui restaure quantité, alerte, priorité et date (`restoreWish`, plan PC §6.1).

### 3.5 Panier collé (au-dessus de la barre d'onglets)
Hexagone doré 40 × 46 avec le nombre d'exemplaires · « À acheter dans cette sélection » + total Cinzel 17 px · bouton doré **« Panier Cardmarket › »** (42 px) qui ouvre la feuille §6. Calcul : `wishBasket` des lignes **visibles**. Caché si la liste est vide.

### 3.6 Liste vide
- Aucun souhait : ♥ corail dans un hexagone, « Ta liste de souhaits est vide », « Ouvre une carte et touche ♥ pour l'ajouter. », bouton doré **« Parcourir les cartes »** (onglet Cartes). Ancre `data-help="wish.empty"`.
- Aucun résultat : « Aucun souhait ne correspond. » + « Effacer les filtres ».

---

## 4. Feuille de filtres (écran 2)

`Sheet.jsx` (titre « Filtres », action « Tout effacer », pied doré). Les filtres s'appliquent **en direct** ; le bouton du pied ferme la feuille.
1. **Statut** : grille 2 colonnes de boutons 40 px (pastille + libellé + nombre).
2. **Extensions** : boosters 58 px qui **défilent à l'horizontale** (seulement celles présentes dans les souhaits ; emblème pour OGS).
3. **Domaines** : 6 runes nommées sur une ligne.
4. **Priorité** : 3 boutons égaux ★ / ★★ / ★★★ (40 px).
5. **Tri** : `select` pleine largeur (42 px).
- **Pied** : « **Voir 29 souhaits** » (nombre en direct).
- « Tout effacer » remet statut = À obtenir et vide extensions / domaines / priorité.
- Bouton retour Android : ferme la feuille d'abord.

---

## 5. Zoom — onglet ♥ Souhait (écran 3)

Le Reliquaire mobile existant, sans changement de scène (barre du haut, carte, 4 hexagones au bord, voisines, balayage Portail, feuille du dossier). Ajouts :
- l'onglet **« ♥ Souhait »** en **premier** dans la rangée d'onglets (corail quand actif) si la carte est souhaitée ; ouvert directement depuis la page Souhaits (`tab: 'wish'`) ;
- le **♥ hexagonal** de la barre du haut est **plein** (fond corail) quand la carte est souhaitée.

Contenu = **`WishPane`** (plan PC §4.2) en mise en page téléphone (maquette : `.wfr`, `.qtym`, `.alin`, `.qk`, `.priob`, `.wfoot`) — libellés **au-dessus** des contrôles, pas à gauche :
1. **Je veux** : ronds − / ＋ de **42 px** (au pouce), hexagone corail 52 × 60 avec le nombre ; à droite « J'en possède 1 ⬡ » / « il en manque 1 · 40,15 € ».
2. **Alerte prix · cote 40,15 €** : champ pleine largeur 44 px « 🔔 Prévenir sous [44,00] € » (`inputmode="decimal"`, clavier numérique), puis 4 boutons égaux **−10 %** **−20 %** **−30 %** **Aucune** (34 px), puis la **jauge** (8 px).
3. **Priorité** : 3 boutons égaux `★ Un jour` · `★★ Bientôt` · `★★★ Urgent` (38 px).
4. **Pied** : 2 boutons pleine largeur à parts égales, 44 px : **♥ Retirer** (bord corail) et **＋ J'en ai obtenu une** (doré → feuille d'ajout).
- La feuille du dossier, **repliée**, montre le nom, les onglets et le début de l'onglet ♥ Souhait (quantité) ; **tirée**, tout le contenu. Le clavier numérique ne doit pas cacher le champ (faire défiler le champ dans la vue au focus).
- Onglet **Prix** : ligne verte en pointillés de l'alerte (plan PC §4.3), même composant.

---

## 6. Feuille « Panier Cardmarket » (écran 4)

`Sheet.jsx`, titre « Panier Cardmarket ».
- **Segment** en haut : « Ma sélection » (défaut : lignes visibles non obtenues) · « Sous mon prix seulement » (toutes les alertes atteintes).
- **Total** : hexagone doré 54 × 62 avec le nombre d'exemplaires + « cartes à acheter » + total Cinzel 22 px.
- **Lignes** : miniature 36 px · « **2 × Jinx, Demolitionist** » + extension · numéro · à droite le coût (or) et « 40,15 € l'unité » ou « 🔔 sous ton prix » (vert).
- Aide : « “Ouvrir Cardmarket” copie la liste (une ligne par carte) et ouvre tes souhaits Cardmarket : il reste à coller la liste. »
- **Pied** : « Copier » (secondaire) + **« Ouvrir Cardmarket »** (doré) = `sendToCardmarketWants(items)` (le navigateur externe s'ouvre via `openExternal`, déjà géré pour Android dans `cardmarket.js`).
- Notification après copie : « Liste copiée » / « Liste copiée · Cardmarket ouvert : colle-la ».

---

## 7. Fichiers

**Partagés avec le PC** (créés par le plan PC, à réutiliser tels quels) :
- `src/lib/wishlistView.js` (lignes, statuts, filtres, tris, panier, jauge) ;
- `src/hooks/useWishlist.js` (`priority`, `setPriority`, `restoreWish`) ;
- `src/components/collection/WishGauge.jsx`, `WishPips.jsx`, `WishPane.jsx` ;
- prop `tab` de `CardReliquary` / `useReliquary`, `threshold` de `PriceChart`.

**À créer (téléphone)**

| Fichier | Contenu |
|---|---|
| `src/components/collection/WishRowMobile.jsx` | Ligne §3.2 + balayage §3.3 (`React.memo`). |
| `src/components/collection/WishFilterSheet.jsx` | Feuille §4. |
| `src/components/collection/WishBasketSheet.jsx` | Feuille §6. |
| `src/components/common/useSwipeReveal.js` | Petit hook de balayage (pointer events, seuil 60 px, ouverture −124 px, une ligne à la fois, respecte `motionOk()`). Réutilisable ailleurs. |

**À modifier** :
- `src/components/collection/WishlistView.jsx` (réécrit : en-tête, médaillons, recherche, rangée de filtres, bandeau, liste, panier, vides) ;
- `src/components/more/MoreTab.jsx` (pas d'en-tête générique pour `wishlist` ; zoom avec `list` / `tab` / `forge`) ;
- `src/components/collection/CardReliquary.jsx` (onglet ♥ Souhait en mise en page téléphone, ♥ plein) ;
- `src/index.css` (section « Souhaits mobile » sous `.mapp`) ;
- `src/lib/help.js`, `src/i18n/en.js` ;
- `DEV_NOTES.md` (section « Interface mobile », ajouter Souhaits).

**À supprimer** : `AlertInput` (remplacé par `WishGauge`) et l'ancien rendu de `WishlistView` (bandeau vert, ligne avec − / +).

---

## 8. Critères d'acceptation (à cocher sur un vrai téléphone, APK de test)

**Accès**
- [ ] ♥ de Collection et « Plus › Souhaits » ouvrent la même page ; « ‹ » et le bouton retour Android reviennent en arrière.

**Liste**
- [ ] 3 médaillons justes (à obtenir, coût restant, alertes).
- [ ] Recherche fonctionnelle (nom complet FR / EN, numéro).
- [ ] Rangée qui défile : Filtres + badge, étiquettes des filtres actifs, 5 statuts avec nombres.
- [ ] Bandeau d'alerte (si alertes) → statut « Sous mon prix ».
- [ ] Ligne : vignette + badge possédées/voulues, nom complet, extension, ★, cote, courbe, variation, jauge ; liseré vert si sous le prix ; désaturée si obtenue.
- [ ] Balayer à gauche montre ＋ / ♥ ; une seule ligne ouverte ; le défilement vertical n'est pas gêné.
- [ ] ♥ Retirer + **Annuler** restaure tout ; ＋ ouvre la feuille d'ajout.
- [ ] Panier collé au-dessus de la barre d'onglets, juste pour la sélection visible.

**Feuilles**
- [ ] Filtres : statut, boosters qui défilent, runes, priorité, tri ; « Voir n souhaits » en direct ; « Tout effacer ».
- [ ] Panier : segment, total, lignes, Copier, Ouvrir Cardmarket (la liste est bien dans le presse-papiers).

**Zoom**
- [ ] Toucher une ligne ouvre l'onglet ♥ Souhait ; balayer passe aux souhaits voisins (liste affichée).
- [ ] Quantité, alerte (clavier numérique, −10/−20/−30 %, Aucune), jauge, priorité, Retirer, ＋ J'en ai obtenu une.
- [ ] Le clavier ne cache pas le champ d'alerte.

**Partout**
- [ ] Cibles tactiles ≥ 44 px ; rien sous l'encoche ni sous la barre de gestes.
- [ ] Priorité et alerte synchronisées avec le PC dans les deux sens.
- [ ] Animations coupées si demandé ; fluide sur un téléphone d'entrée de gamme avec 200 souhaits.

---

## 9. Tests et livraison
- Les tests Node du plan PC (`tests/wishlistView.test.mjs`, cas de synchro) couvrent la logique partagée.
- Test manuel sur téléphone :
  ```powershell
  npm run android:apk:test
  ```
  Installer l'APK **de test** (jamais la version production automatiquement), cocher le §8.
- Branche : celle du PC ou `feat/refonte-mobile` ; **un commit par section** (liste, feuilles, zoom). Skill `riftmancer-git`.

---

## 10. Textes et aide
- Libellés : les mêmes que sur PC (plan PC §10), plus : « {n} cartes » (en-tête), « Coût restant », « Alertes », « {n} cartes sous ton prix d'alerte », « Tri : {tri} », « Obtenue » / « Retirer » (actions balayées), « ← balaie une ligne pour ＋ ou ♥ · touche-la pour la régler », « Fixer une alerte », « Voir {n} souhait(s) », « Tout effacer », « Panier Cardmarket », « Ma sélection », « Sous mon prix seulement », « cartes à acheter », « {montant} l'unité », « Copier », « Ouvrir Cardmarket ».
- Aide (`src/lib/help.js`) : mêmes ancres que le PC quand l'élément existe ; spécifiques au téléphone : `wish.swipe` (balayer une ligne), `wish.basket` (panier collé).

---

## 11. Points ouverts
- Mêmes points que le plan PC §11 (hexagones du zoom, priorité par défaut, comportement du ＋).
- **Balayage vers la droite** : la maquette n'utilise que la gauche (＋ et ♥ ensemble). Si l'utilisateur veut « balayer à droite = J'en ai une » façon messagerie, l'ajouter dans `useSwipeReveal`.
