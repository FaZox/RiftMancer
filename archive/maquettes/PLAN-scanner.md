# Scanner : refonte des 4 modes + Grille « lignes × colonnes » (PC + téléphone) — fichier de travail

> Préparé le 2026-11-29. **Choix de l'utilisateur : les 4 variantes** de `maquettes/parties/scanner.html` : 1 · Webcam et liste, 2 · Photos, 3 · Session, 4 · Grille (avec la **nouvelle option lignes × colonnes**). Validé avec la version téléphone (`maquettes/parties/mobile.html`, groupe Scanner, écrans S1 à S4).
> Il s'appuie sur la refonte déjà faite (`maquettes/PLAN-refonte-cartes-collection-zoom.md`, plan mobile associé) et sur le code de scan existant, qui **marche** : ce lot change surtout la **présentation**, sauf pour la Grille (§5), qui gagne une vraie fonction.

---

## 0. Démarrage rapide

```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Lancer depuis la racine du projet, puis ouvrir :
- PC : `http://localhost:5181/maquettes/parties/scanner.html` (`#d1` à `#d4`)
- Téléphone : `http://localhost:5181/maquettes/parties/mobile.html` (groupe Scanner)

Dans la maquette Grille, l'interrupteur « Simuler une pochette vide » montre les deux cas (page complète / carte manquante).

---

## 1. Ce qui existe (à garder)

| Brique | Fichier | Rôle |
|---|---|---|
| Page PC | `src/desktop/pages/ScanPage.jsx` | Modes `photos` / `webcam` / `grid`, en-tête (IA, Ranger dans, langue, Chercher une carte), `PendingPanel` « À ajouter » à droite. |
| Onglet téléphone | `src/components/scan/ScanTab.jsx` | Modes `camera` / `grid` (+ photos), feuille « À ajouter » repliable (`sheetExpanded`). |
| Webcam / caméra | `ScannerCamera.jsx`, `ScanResultCard.jsx`, `PendingRow.jsx`, `LanguageToggle.jsx`, `DetectorStatus.jsx` | Vue caméra, résultat du scan, ligne de la liste. |
| Scan auto / mains libres | `useAutoScan.js`, `useHandsFree.js` | Inchangés. |
| Photos | `PhotosMode` (dans `ScanPage.jsx`), `usePhotoScan.js`, `PhotoScanView.jsx`, `photoScan.js` | File de photos, détection, vérification carte par carte. |
| Grille | `GridScanView.jsx`, `useGridScan.js`, `src/lib/gridScan.js` (+ `tests/gridScan.test.mjs`) | Repère les cartes **en direct** (détection seule), prend la page en photo quand rien ne bouge, puis vérification (`PhotoScanView`). Classeur : page et pochette (`binder.js`, `gridSlots`). |

⚠️ **Contrainte technique** (commentaire de `gridScan.js`) : identifier 9 cartes prend ≈ 1,5–2,5 s sur un téléphone. **En direct, on sait seulement où sont les cartes** (détection) ; l'**identification** se fait après la photo. Le plan respecte ça (§5.3).

---

## 2. Décisions

| Sujet | Décision |
|---|---|
| Modes | PC : **Webcam · Photos · Grille** (segment de l'en-tête). « **Session** » n'est pas un 4ᵉ mode : c'est une **vue** du mode Webcam (§4.3), proposée d'office avec « Mains libres ». Téléphone : **Caméra · Photos · Grille**, et la vue Session dans Caméra. |
| Style | Celui de la refonte : cadre doré dans la caméra, hexagones, IA prête en vert, liste « À ajouter » dans le style des feuilles et panneaux dorés. |
| Liste « À ajouter » | Une ligne = une carte avec **EN / FR / CN**, **✦ foil**, **état**, **− / ＋ quantité**, case à cocher ; ligne **orange** « pas sûr — laquelle ? » si la reconnaissance hésite. Pied : **Ranger dans** + **Tout ajouter (n)** + Vider. |
| Grille | Deux modes de détection : **Auto** (comportement actuel) et **Lignes × colonnes** (nouveau). En lignes × colonnes, **pas de photo** tant que toutes les cartes attendues ne sont pas repérées, et **pas d'ajout** tant que toutes ne sont pas identifiées. |
| Barre d'onglets (téléphone) | Cachée pendant la caméra / la grille, comme aujourd'hui. |

---

## 3. En-tête et liste (communs)

### 3.1 En-tête PC
« Scanner » (Cinzel 26 px or) + sous-titre du mode · pastille **IA prête** (vert) / chargement (or) / erreur (rouge) · segment **Webcam · Photos · Grille** · segment langue **EN · FR · CN** (`LanguageToggle`) · **Ranger dans** (`ThemedSelect` actuel) · **Chercher une carte**.

### 3.2 « À ajouter » — `PendingPanel` (PC, 400 px à droite) / feuille (téléphone)
- Titre « À ajouter » + **badge hexagonal** (nombre) + « décoche celles à ne pas ajouter ».
- Ligne (`PendingRow` restylée) : case · vignette 52 px (clic = zoom) · nom complet Cinzel 13,5 px · extension · numéro · gemme · état de reconnaissance (« reconnue » / orange « pas sûr — laquelle ? » → ouvre le choix de carte existant) · boutons **EN FR CN**, **✦**, **NM ▾**, **− n ＋**.
- Pied (dégradé nuit, filet or) : **Ranger dans**, gros bouton doré **Tout ajouter à la collection (n)**, petit **Vider la liste**.
- Téléphone : la feuille est **repliée** par défaut (poignée, titre + badge, **aperçu horizontal des cartes**, bouton Tout ajouter) ; toucher la poignée / le titre la **déplie** (≈ 78 %) avec la liste complète (§ maquette S1). `sheetExpanded` existe déjà.

---

## 4. Webcam (PC) / Caméra (téléphone)

### 4.1 Vue « Caméra et liste » (maquette S1 / design 1)
- Caméra : **cadre doré** aux 4 coins (2 coins dessinés en L, lueur or) + **ligne de scan** qui descend et remonte (2,2 s, coupée si animations coupées).
- Carte reconnue : bandeau vert biseauté sous le cadre « ✓ **Nom** · **prix** » (le `ScanResultCard` actuel garde ses actions : annuler, corriger, doublon).
- Barre sous la caméra (PC) : Arrêter la webcam · **Scan automatique** (interrupteur) · **Mains libres** (interrupteur) · « Carte non reconnue ? La chercher ».
- Téléphone : barre du haut (✕ hexagonal, segment langue, « IA prête ») ; **colonne de boutons hexagonaux** à droite : Mains libres, Foil, Lampe ⚡ (`camera.hasTorch`).

### 4.2 Pendant le scan
Rien ne change dans la logique (`onSnapScan`, `useAutoScan`, `useHandsFree`, doublons, corrections).

### 4.3 Vue « Session » (maquette S3 / design 3)
Segment **Caméra + liste · Session** au-dessus de la caméra (PC) ; bouton « Session » dans la barre du haut (téléphone). Activée **d'office** quand on active Mains libres (désactivable).
- La **dernière carte** scannée se pose en grand sur une **pile** (les 2 précédentes en dessous, inclinées, assombries), lueur de la couleur de son domaine ; animation « atterrissage » 500 ms.
- Sous la carte : nom complet Cinzel, extension · prix · « tu en as n » ou **« nouvelle ! »** (vert).
- Actions rapides : **Pas la bonne carte** (= corriger), **✦ Foil**, **langue / état**, et en mains libres désactivé **Scanner la suivante ▶**.
- **Compteurs de session** (KPI) : cartes · **valeur ajoutée** (somme des prix) · % justes du premier coup (stats du scanner existantes, `StatsView`).
- **Bande** des cartes de la session (miniatures, clic = zoom), la plus récente à gauche.
- Pied : Ranger dans · **Terminer et ajouter (n)** (= Tout ajouter).
- La caméra reste active (petite vignette caméra en haut à droite sur PC ; en fond assombri sur téléphone).

---

## 5. Grille — nouvelle option « Lignes × colonnes »

### 5.1 Réglage
- Panneau (PC, 360 px à droite) / feuille du bas (téléphone) **« Détection des cartes »** : deux grandes cartes de choix :
  - **Auto** — « La caméra repère toutes les cartes qu'elle trouve, quel que soit leur nombre. » (comportement actuel)
  - **Lignes × colonnes** — « Tu indiques la grille : le scan ne part que quand il a trouvé toutes les cartes. »
- En lignes × colonnes :
  - **Lignes** et **Colonnes** : steppers − / ＋ en hexagones (valeur dans un hexagone doré), **1 à 5 lignes, 1 à 6 colonnes** ;
  - raccourcis : **Classeur 3 × 3**, **3 × 4**, **2 × 2**, **2 × 4**, **1 × 5** ;
  - encart « **9 cartes attendues** (3 × 3). Si une seule manque ou n'est pas reconnue, la photo n'est **pas prise** : remets la carte ou corrige la grille. »
- Retenu dans les préférences : `prefs.gridMode: 'auto' | 'fixed'`, `prefs.gridRows`, `prefs.gridCols` (`src/lib/uiPrefs.js`, à côté de `gridBinder`). Défaut : Auto.

### 5.2 Visée (en direct)
- Chaque carte repérée est encadrée **en vert** ; en lignes × colonnes, les cases encore vides de la grille attendue sont **orange en pointillés** (« recherche… »), et dans le panneau une **mini-grille** ✓ / … / ✕ suit les cases.
- Message (`gridHint`) :
  - Auto : comme aujourd'hui (« 3 cartes · ne bougez plus »…) ;
  - Lignes × colonnes : « **7 / 9** cartes trouvées · cadrez toute la page » ; quand le compte est bon : « 9 / 9 · ne bougez plus » ; s'il manque une case alors que les autres ne bougent plus : « **8 / 9 — il manque une carte en L3·C1 : le scan attend** » (orange).
- **Photo** : en lignes × colonnes, `fire` seulement si **le nombre de cartes repérées = lignes × colonnes** et si elles forment bien la grille (`gridSlots` → `rows.n === lignes` et `cols.n === colonnes`). Sinon, rien n'est pris. « Prendre la page maintenant » (manuel) reste possible mais affiche d'abord « Il manque 1 carte sur 9. Prendre quand même ? » (point ouvert §9).
- Proposition **« Passer en auto pour cette page »** quand ça bloque (une pochette vraiment vide).

### 5.3 Vérification (après la photo)
- L'écran actuel (`PhotoScanView`) affiche les cartes **dans l'ordre de la page** avec leur position **L·C** (ex. « L1·C2 ») et leur prix.
- En lignes × colonnes : si une carte n'est **pas identifiée** (ou rejetée), sa case reste **rouge** et le bouton **« Ajouter les n cartes » est grisé** tant qu'elle n'est pas corrigée (« laquelle ? » / recherche) ou retirée volontairement (« Retirer cette case »). → C'est la garantie « le scanner ne prend pas le scan sans toutes les cartes ».
- En Auto : comportement actuel (les cartes non reconnues sont simplement décochées).
- Classeur (`binder`) : la pochette vient de la grille fixée quand elle est connue (`slot = ligne × colonnes + colonne + 1`, `binderCols = colonnes`), plus fiable que la déduction actuelle.

### 5.4 Logique — `src/lib/gridScan.js` (pure, testée)
- `createGridWatcher(opts)` : nouvelle option `expected: { rows, cols } | null`.
  - `null` → comportement actuel (`minCards: 2`).
  - sinon : nouvel état **`missing`** `{ state: 'missing', count, expected, holes: [slot…] }` quand `count < rows × cols` ; `fire` seulement si `count === rows × cols` **et** `gridSlots(boxes)` donne `rows × cols` bandes ; état `toomany` si plus de cartes que prévu (« 10 cartes pour 9 cases : vérifie la grille »).
- `gridHoles(boxes, rows, cols)` → numéros de cases vides (pour l'orange / rouge et le message L·C).
- `cellLabel(slot, cols)` → « L3·C1 ».
- `gridHint(state, count, expected)` : nouveaux textes (§5.2).
- `useGridScan.js` : passe `expected` depuis les préférences ; expose `view.expected`, `view.holes`.
- `GridScanView.jsx` : panneau / feuille « Détection des cartes », mini-grille, cadres orange des cases vides, message.

### 5.5 Téléphone (maquette S4)
- Caméra plein écran, page **remontée** (≈ 30 % de la hauteur) pour rester visible au-dessus de la feuille.
- Barre du haut : ✕ · segment **Auto | Lignes × col.** · « Grille ».
- Feuille du bas : titre (« Détection auto » / « Grille attendue ») + **⟳ Rescanner** ; steppers au pouce (42 × 46) ; raccourcis qui défilent ; « 9 cartes attendues » ; barre de progression ; pied **Passer en auto** (si bloqué) + **Ajouter n cartes** (grisé tant que ce n'est pas complet).

---

## 6. Photos (maquette S2 / design 2)
- PC : **zone de dépôt** large (hexagone ⇪, « Glisse tes photos ici », « Une ou plusieurs photos, avec une ou plusieurs cartes sur chacune »), bouton Choisir des photos ; puis les photos en **grille de 2**, chaque carte reconnue **encadrée en vert** avec son nom en étiquette (orange « ? pas sûr » si incertaine) ; légende « photo_1.jpg · 3 reconnues » / « à analyser ». Bouton doré **Tout analyser et ajouter (n)**. Liste « À ajouter » à droite.
- Téléphone : deux gros boutons **Choisir dans la galerie** / **Prendre une photo** ; photos en pleine largeur avec les cadres ; bouton doré en bas.
- Logique inchangée (`PhotosMode`, `usePhotoScan`, `DetectionCanvas` → couleurs reprises : vert reconnu, orange incertain).

---

## 7. Fichiers

**À modifier** : `ScanPage.jsx` (en-tête, vues, Session), `ScanTab.jsx` (téléphone), `ScannerCamera.jsx` (cadre doré, ligne de scan, boutons hexagonaux), `ScanResultCard.jsx`, `PendingRow.jsx` (restyle), `GridScanView.jsx`, `useGridScan.js`, `src/lib/gridScan.js`, `PhotoScanView.jsx` (positions L·C, blocage en lignes × colonnes), `src/lib/uiPrefs.js` (`gridMode`, `gridRows`, `gridCols`), `src/index.css`, `help.js`, `en.js`, `DEV_NOTES.md`.

**À créer** : `src/components/scanner/ScanSession.jsx` (vue Session), `src/components/scan/GridSetup.jsx` (choix Auto / lignes × colonnes, steppers, raccourcis, mini-grille — PC et téléphone).

---

## 8. Ordre d'implémentation
1. **Logique Grille** : `gridScan.js` (`expected`, `missing`, `toomany`, `gridHoles`, `cellLabel`, `gridHint`) + tests dans `tests/gridScan.test.mjs`.
2. **Grille** : préférences, `GridSetup`, `useGridScan`, `GridScanView`, blocage de l'ajout dans `PhotoScanView` (PC + téléphone).
3. **Liste « À ajouter »** restylée (PC + feuille téléphone).
4. **Webcam / Caméra** restylée + vue **Session**.
5. **Photos** restylé.
6. Aide, textes, `DEV_NOTES.md`.

Après chaque étape : `npm run lint`, `npm test`, `npm run desktop:exe:test` puis lancer `release/RiftMancer Test Setup <version>.exe` ; téléphone : `npm run android:apk:test` (vrai test caméra **sur le téléphone**). Commits : skill `riftmancer-git`.

---

## 9. Critères d'acceptation
**Grille**
- [ ] Auto : identique à aujourd'hui (photo quand ≥ 2 cartes ne bougent plus).
- [ ] Lignes × colonnes 3 × 3 avec 9 cartes : photo prise ; vérification avec positions L·C dans l'ordre de la page.
- [ ] 3 × 3 avec une pochette vide : **pas de photo**, message « 8 / 9 — il manque une carte en L·C : le scan attend », case orange / rouge, proposition « Passer en auto ».
- [ ] 10 cartes pour 3 × 3 : pas de photo, message « trop de cartes ».
- [ ] Après la photo, une carte non identifiée : **Ajouter grisé** tant qu'elle n'est pas corrigée ou retirée.
- [ ] Réglage retenu (préférences) ; raccourcis ; steppers bornés (1–5 × 1–6).
- [ ] Classeur : la pochette notée correspond à la grille fixée.

**Webcam / Session / Photos / Liste**
- [ ] Cadre doré + ligne de scan ; bandeau vert « ✓ nom · prix » ; scan auto, mains libres, lampe.
- [ ] Vue Session : pile, « nouvelle ! », compteurs (dont valeur ajoutée), bande, actions rapides ; activée avec Mains libres.
- [ ] Photos : dépôt, cadres vert / orange, « à analyser », Tout analyser et ajouter.
- [ ] Liste : langue / foil / état / quantité / case, ligne orange « laquelle ? », Ranger dans, Tout ajouter, Vider ; feuille téléphone repliée / dépliée.
- [ ] Téléphone : barre d'onglets cachée pendant la caméra ; bouton retour : feuille → caméra → onglet précédent.
- [ ] Animations coupées si demandé ; textes via `tx()` + `en.js`.

## 10. Tests
- `tests/gridScan.test.mjs` : watcher avec `expected` (complet → `fire` après stabilité ; incomplet → `missing` + bonne case ; trop de cartes → `toomany` ; grille 3 × 4) ; `gridHoles` ; `cellLabel` ; `gridHint` avec attendu.
- Manuel sur téléphone et webcam PC : page de classeur 3 × 3 complète, avec une pochette vide, avec 2 pages qui se suivent.

## 11. Textes et aide
- Libellés : Détection des cartes · Auto · Lignes × colonnes · Lignes · Colonnes · Classeur 3 × 3 · {n} cartes attendues · {a} / {n} cartes trouvées · il manque une carte en {case} : le scan attend · {n} cartes pour {m} cases : vérifie la grille · Passer en auto pour cette page · Rescanner · Ajouter les {n} cartes · Retirer cette case · Session · Scanner la suivante · Terminer et ajouter ({n}) · nouvelle ! · Valeur ajoutée · Justes du premier coup · Glisse tes photos ici · Choisir dans la galerie · Prendre une photo · à analyser.
- Aide (`help.js`) : garder `scan.modes`, `scan.place`, `scan.lang`, `scan.search` ; ajouter `scan.grid.mode`, `scan.grid.size`, `scan.session`.

## 12. Points ouverts
1. **« Prendre la page maintenant »** en lignes × colonnes quand il manque une carte : autoriser après confirmation (proposé) ou interdire complètement ?
2. **Vue Session** : activée d'office avec Mains libres (proposé), ou seulement à la demande ?
3. **Lignes × colonnes** en direct ne vérifie que la **présence** des cartes (l'identification n'est faite qu'après la photo, cf. §1) : à expliquer à l'utilisateur si la maquette laissait penser que chaque carte est reconnue en direct.
