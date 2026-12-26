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
- **Grille « lignes × colonnes »** : `src/lib/gridScan.js` — `createGridWatcher({ expected: {rows, cols} | null })` ; états `missing` (trous, `gridHoles`) / `toomany` ; `fire` seulement si `count === rows×cols` **et** `gridSlots` donne les bonnes bandes ; `cellLabel(slot, cols)` → « L3·C1 » ; `gridHint(state, count, fx)`. Préférences `gridMode`/`gridRows`/`gridCols` (`uiPrefs.js`, prefsVersion 6). Écrans : `PageSetup.jsx` (classeur, lignes × colonnes, garder la place, page) puis `PageReview.jsx` (vérifier, corriger, ranger directement dans le classeur) ; style `scanner-page.css`. « Prendre quand même ? » en deux appuis si une case manque. Vérification : `PhotoScanView.jsx` affiche L·C + prix, bloque « Ajouter les n cartes » tant qu'une carte n'est pas identifiée (« Retirer cette case »), pochette classeur = grille fixée (`usePhotoScan.js` renumérote avec `expected.cols`).
- **CSS** : blocs `.scanp` (PC) et `.mapp` (mobile) en fin de `src/index.css`, portés des maquettes (`--mhex`/`--mcut`, keyframes `scsl`/`scblink`/`scland`, coupés si `rf-calm`).

---


### Scan en rafale (L8)
- `src/lib/scanReview.js` (pur, testé par `tests/scanReview.test.mjs`) : `classifyScan` → `sure` (accepted) / `doubt` / `fail`, file à revoir, `acceptAllPlan`, `reviewSummary`.
- Réglage `batchDefaults.burst` (bascule « Rafale » : en-tête PC, Options mobile). `useScanBurst` (`src/components/scan/`) intercepte `scanFeedback` (uncertain/fail) → file, sans fenêtre de choix ; compteur « n à revoir ».
- `ScanReview.jsx` : grille (photo, 3 candidats, recherche), clavier 1/2/3, Entrée, Suppr, flèches ; « Tout accepter » avec confirmation. Fin de lot → `recordBatchRate` (`scanStats.js`, clé `rb.scanBatchRate`).
- Limite : sur téléphone, la pastille et la revue sont dans la vue Caméra (pas dans la vue Session).

## Moteur natif Android (lot L9)
- Plugin Capacitor `RiftOnnx` (`android/.../OnnxPlugin.java`, dépendance `onnxruntime-android:1.20.0`). Fournisseurs : NNAPI → XNNPACK → CPU. Les modèles sont lus dans les assets (`public/models/`, nom de fichier seul).
- Écart au texte du lot : le prétraitement reste en JS (identique au web) ; `detect`/`embed` du plugin sont des alias de `run({file, inputs})` qui reçoit des tenseurs float32 en base64. Ainsi YOLO et DINOv2 partagent le même chemin.
- JS : `src/lib/engines/nativeOrt.js` expose un faux module `ort` (`InferenceSession`, `Tensor`). `loadOrt()` (`yoloDetector.js`) le choisit seul sur Android quand `ping()` répond (3 s max) ; sinon, ou si le modèle est refusé, repli sur onnxruntime-web (`loadWebOrt`, et `webFallback` dans `loadAIEngine`). Le SHA-256 du modèle reste vérifié côté JS.
- Test : `tests/nativeOrt.test.mjs`. Mesure sur téléphone : à refaire.

## Procédure DINOv2 int8 (L16, non exécutée : LFS et onnx absents du worktree)
Prérequis : `git lfs pull` (public/cards, public/models), `pip install onnx onnxruntime`.
1. Quantifier : `python -c "from onnxruntime.quantization import quantize_dynamic, QuantType; quantize_dynamic('model_fp32.onnx','public/models/dinov2s-int8.onnx',weight_type=QuantType.QInt8)"` (partir du fp32 exporté par `model/export_embedders.py`, pas du fp16).
2. Pointer `src/lib/engines/*` sur le nouveau fichier ; recalculer les signatures du catalogue `e` (`public/card-hashes.json`) et mettre à jour `modelSha256` (`src/lib/scanRules.js`, contrôle de `cardMatcher.js`).
3. `npm run eval:matcher` : adopter seulement si « acceptée juste » ≥ valeur actuelle − 0,5 point ET fausses acceptations = 0 %. Sinon restaurer fp16 et noter les chiffres dans `docs/dev/modeles-ia-scanner.md`.
4. Cible : modèles ≤ 81 Mo au total.
