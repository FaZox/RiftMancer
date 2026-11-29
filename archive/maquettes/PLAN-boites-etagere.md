# Boîtes : « Étagère » (PC + téléphone) — fichier de travail

> Préparé le 2026-11-29. **Design choisi par l'utilisateur : « 1 · Étagère »** (`maquettes/parties/boites.html`, design 1), validé avec sa version téléphone (`maquettes/parties/mobile.html`, groupe Boîtes, écrans B1 et B2).
> Les designs « Classeur » et « Plan de rangement » sont **gardés pour plus tard**, pas à implémenter.
> S'appuie sur la refonte (`maquettes/PLAN-refonte-cartes-collection-zoom.md`) : tuiles de cartes, zoom Reliquaire, style or / nuit / hexagones.

---

## 0. Démarrage rapide
```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Puis `http://localhost:5181/maquettes/parties/boites.html#d1` (PC) et `http://localhost:5181/maquettes/parties/mobile.html` (groupe Boîtes).

---

## 1. Ce qui existe (à garder)
| Brique | Fichier | Rôle |
|---|---|---|
| Page PC | `src/desktop/pages/OrganizePages.jsx` → `BoxesPage` | Liste des boîtes à gauche (créer, compte), contenu à droite (renommer, supprimer, valeur, pages de classeur `BinderPages`, tuiles). |
| Vue téléphone | `src/components/organize/OrganizeTab.jsx` → `BoxesView` (onglet « Boîtes », `fixedView='boxes'`) | Liste, puis contenu avec retour. |
| Données | `org.boxes` (`useRecords('boxes')` : `{ id, name, note }`, `save`, `remove`, `byId`) ; exemplaires : `copy.boxId`, `binderPage` / `binderSlot` / `binderCols` (`src/lib/binder.js`) ; `collection.clearLocation`, `patchCopies`, `moveStack`. |
| « Sans emplacement » | exemplaire sans `boxId`, ni `deckId`, ni `loanId` (calcul déjà fait dans les deux vues). |

⚠️ Le texte actuel « pour ranger ici : Collection → Tableau → colonne Emplacement » renvoie à une vue **supprimée** par la refonte : à remplacer (§3.4).

---

## 2. Décisions
| Sujet | Décision |
|---|---|
| Principe | Les rangements sont dessinés comme de **vrais objets sur une étagère** : **boîte** (3 cartes qui dépassent du couvercle) ou **classeur** (couverture colorée avec une carte glissée dessus), avec une **étiquette dorée** au nom du rangement. |
| Type de rangement | Nouveau champ `kind: 'box' | 'binder'` sur la boîte. **Absent** : `binder` si au moins un exemplaire de la boîte a une `binderPage`, sinon `box` (aucune migration). |
| Couleur du classeur | Nouveau champ facultatif `color` (6 teintes : rouge, bleu, vert, violet, or, noir) ; défaut rouge. |
| Sans emplacement | Une tuile spéciale **rose** « ? Sans emplacement » sur l'étagère, avec le nombre et la valeur ; elle s'ouvre comme une boîte. |
| Contenu | Sous l'étagère (PC) / en page (téléphone) : grille de cartes avec la quantité ; pour un classeur, les pages `BinderPages` d'abord, comme aujourd'hui. |
| Valeur | Chaque rangement affiche sa **valeur** (prix de référence) en plus du nombre de cartes. |

---

## 3. PC — `BoxesPage`

### 3.1 En-tête
« Boîtes » (Cinzel 26 px or) + « 5 boîtes · 95 exemplaires sans emplacement » · à droite **＋ Nouvelle boîte** (bouton doré → petite fiche : nom, type Boîte / Classeur, couleur si classeur).

### 3.2 L'étagère
Grille `repeat(auto-fill, minmax(200px, 1fr))`, écart 22 px. Chaque rangement (`ShelfItem`) :
- **Objet** (150 px de haut, perspective) :
  - **Boîte** : caisse bleu nuit inclinée (`rotateX(8deg)`), couvercle, bord or 33 %, ombre ; **3 cartes** de la boîte (les plus chères) qui dépassent en éventail (−10°, 0°, +10°) ;
  - **Classeur** : couverture de la couleur choisie, reliure plus sombre à gauche, une carte (la plus chère) glissée en biais ;
  - **étiquette** au nom (fond nuit, bord or, Cinzel 12 px or) ; rangement ouvert = étiquette **or plein**.
- Dessous : « **158 cartes** » (Cinzel) et la **valeur** (or) ; puis « Classeur · 6 extensions ».
- Survol : l'objet monte de 4 px. Clic = ouvre le rangement (§3.3).
- En fin d'étagère : **Sans emplacement** (hexagone rose « ? », étiquette rose) puis une case en pointillé **＋ Nouvelle boîte**.
- Vide : « Aucune boîte. Crée-en une pour ranger tes cartes. » + bouton.

### 3.3 Contenu du rangement ouvert (sous l'étagère)
- Ligne : nom en Cinzel 20 px (modifiable en place, comme aujourd'hui) · étiquette « n exemplaires · valeur » · tri (Extension et numéro / Valeur) · **Renommer** · **Type / couleur** · **Supprimer la boîte** (rose, confirmation actuelle « Ses cartes redeviennent sans emplacement »).
- Classeur : `BinderPages` (inchangé), puis « Sans page ».
- Grille de cartes (`CardTile` de la refonte, quantité en hexagone), clic = zoom Reliquaire avec la liste de la boîte.
- Ouvrir « Sans emplacement » : mêmes cartes, titre rose, et un bouton **Ranger…** (§3.4).

### 3.4 Ranger des cartes
- Bouton **＋ Ranger des cartes ici** dans un rangement ouvert → feuille / dialogue listant les exemplaires **sans emplacement** (recherche, cases à cocher, « tout cocher ») → `collection.patchCopies(ids, { boxId })`, avec **Annuler** (`offerUndo`).
- Rappel en petit : « Tu peux aussi ranger depuis le zoom d'une carte (Ma collection → emplacement) ou avec « Ranger dans » au Scanner. »

---

## 4. Téléphone — `BoxesView` (maquette B1 / B2)
- **Étagère** : en-tête « Boîtes · n rangements » + ＋ ; puces « n rangées » (or) · « n sans emplacement » (rose) ; **grille de 2 colonnes** d'objets (128 px de haut) avec étiquette, nombre et valeur ; « Sans emplacement » en dernier.
- **Toucher un rangement** → page : « ‹ » + nom (Cinzel 20 px) + ⋯ (renommer, type / couleur, supprimer) ; en-tête avec le petit objet et « Contenu : n cartes · valeur » ; puces Extension ▾ / Renommer ; **grille de 3** cartes avec quantité ; gros bouton doré **＋ Ranger des cartes ici** (feuille de choix, §3.4). Bouton retour Android = revenir à l'étagère (`useBackHandler`, existant).

---

## 5. Données et logique
- `src/lib/boxes.js` (nouveau, pur, testé) :
  | Fonction | Rôle |
  |---|---|
  | `boxKind(box, copies)` | `box.kind` ou déduit (classeur si une `binderPage`). |
  | `boxSummary(copies, boxes, prices)` | `[{ box, n, value, sets, preview: [cardData…3] }]` + `{ unplaced: { n, value, copies } }`. |
  | `unplacedCopies(copies)` | sans `boxId` / `deckId` / `loanId`. |
- Champs `kind` et `color` sur les boîtes : passent par `boxes.save` ; synchro (enregistrements entiers) à vérifier comme pour `priority` des souhaits.
- Composants : `src/components/organize/ShelfItem.jsx` (objet boîte / classeur, PC + téléphone), `src/components/organize/StoreCardsSheet.jsx` (ranger des cartes sans emplacement).
- À modifier : `OrganizePages.jsx` (`BoxesPage`), `OrganizeTab.jsx` (`BoxesView`), `src/index.css`, `help.js`, `en.js`, `DEV_NOTES.md`.

## 6. Ordre d'implémentation
1. `boxes.js` + `tests/boxes.test.mjs` ; champs `kind` / `color`.
2. `ShelfItem` + étagère PC + contenu + « Ranger des cartes ici ».
3. Téléphone.
4. Aide, textes, `DEV_NOTES.md`.

Après chaque étape : `npm run lint`, `npm test`, `npm run desktop:exe:test` puis `release/RiftMancer Test Setup <version>.exe` ; téléphone `npm run android:apk:test`.

## 7. Critères d'acceptation
- [ ] Étagère : boîtes (3 cartes qui dépassent) et classeurs (couverture colorée), étiquette dorée, nombre, valeur, extensions ; « Sans emplacement » rose ; ＋ Nouvelle boîte (nom, type, couleur).
- [ ] Clic = contenu (PC sous l'étagère / téléphone en page) ; classeur : pages puis « Sans page » ; zoom au clic.
- [ ] Renommer, changer type / couleur, supprimer (cartes → sans emplacement).
- [ ] « Ranger des cartes ici » déplace les exemplaires cochés, avec Annuler.
- [ ] Le texte « Collection → Tableau » a disparu.
- [ ] Les boîtes existantes s'affichent sans migration (type déduit).
- [ ] Textes via `tx()` + `en.js`.

## 8. Textes et aide
- Libellés : Boîte · Classeur · Couleur · Nouvelle boîte · {n} cartes · {n} extensions · Sans emplacement · à ranger · Ranger des cartes ici · Ranger · Tout cocher · {n} rangées · {n} sans emplacement.
- Aide (`help.js`, page `boxes`) : `boxes.shelf`, `boxes.unplaced`, `boxes.store`.

## 9. Points ouverts
- Couleurs proposées pour les classeurs (6) : à valider.
- Les 3 cartes qui dépassent d'une boîte : les plus chères (proposé) ou les dernières rangées ?
