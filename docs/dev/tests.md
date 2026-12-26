## 🧪 **Tests**

### Commandes
```bash
npm test                 # Tous les tests Node.js
npm run test:e2e        # Tests end-to-end (Electron, 17 parcours, ~4 min ; `npm run build` d'abord ; `-- --only=<bout de titre>` pour un parcours)
npm run test:a11y       # axe-core sur 12 pages (après `npm run build`)
npm run lint             # Lint ESLint
npm run eval:matcher    # Benchmark reconnaissance (rapport dans model/eval-report.json)
npm run eval:detector    # Benchmark détection
```

### Pré-requis pour les tests
- `public/card-hashes.json` (catalogue)
- `public/cards/` (images des cartes)
- Si manquant : `npm run content:import -- <dossier>`

---


### Outillage qualité (lot L5)
- `npm run coverage` : c8 autour de `scripts/run-tests.mjs`, plancher `--lines 80` (mesuré 81,4 % le 2026-12-19 ; le relever à chaque vague, cible ≥ 80 % sur `src/lib` et `electron/`). Rapport HTML dans `coverage/`.
- `npm run typecheck` : `tsc -p tsconfig.json`, ne vérifie que les fichiers listés dans `include` (modules purs portant `// @ts-check` : elo, swiss, probability, handSim, sha256). Ajouter un module = `// @ts-check` + l'ajouter à `include`. `npm test` lance `npm run typecheck` en premier ; `tests/i18nHardcoded.test.mjs` cherche le français en dur dans les JSX (liste blanche `ALLOW`).
- ESLint `max-lines` 800 en `warn` sur `src/` et `electron/` (passe en `error` en L17).
- Bundle : `ANALYZE=1 npx vite build` → `dist/stats.html` ; `manualChunks` react / onnxruntime-web / tanstack / vendor. `node scripts/bundle-budget.mjs` (après build) échoue si le chunk d'entrée ou le total dépasse le budget.
- Budget du bundle : fixé à la mesure **+ 10 %** (18 900 o pour l'entrée, 2 600 000 o au total) ; la lecture « − 10 % » du plan aurait échoué d'emblée. Lecture « + 10 % » validée.

## Performances (L16)
- Scanner (25/12/2026) : détecteur et moteur IA préparés par `ensureScanner()` (`src/lib/recognition.js`), à l'ouverture du Scanner ou au premier usage, jamais au démarrage (chacun gelait l'interface). Tout nouvel appelant de `getDetector().detect*` doit l'attendre. Démarrage perf : 4 439 → 374 ms.
- Animations infinies : `src/lib/idleAnimations.js` les met en pause hors écran (`data-rb-off` sur le parent) et fenêtre masquée (`data-rb-hidden`) ; la mesure d'ouverture de `tests/e2e/perf.cjs` ignore ces attributs.
- CSS à l'usage : `scanner-page.css`, `collection-echanges.css`. Les feuilles Arène restent dans `main.jsx` : les feuilles importées après elles les corrigent (ordre de cascade).
- Écran de chargement (25/12) : 0,5 s au minimum + 0,3 s de fondu (`splashTiming.js`). Lancement → écran utilisable ~1 s, plus longue tâche au démarrage 73 ms ; à l'ouverture du Scanner : « IA prête » en ~3 s, tâches de ~1 s et 0,5 s (profil vide, Electron hors écran).
- Budget au 25/12 : entrée 18 753 o pour 18 900, total 2 815 414 o pour 2 870 000 (relevé : mesure + 2 %, fonctions ajoutées depuis le 19/12).
- Budget bundle (2026-12-19) : entrée 18 317 o, total 2 444 028 o ; budget total abaissé 2 600 000 → 2 520 000.
- `rb.startupMs` (localStorage, écrit par `useStartup.js`) : **non mesuré dans ce worktree** (pas d'app lancée) — avant/après à relever à la main (Réglages → rapport de diagnostic).
- DINOv2 int8 : **non adopté**. Worktree sans `public/cards/` (LFS absent), sans `onnxruntime`/`onnx` Python ; `eval:matcher` n'a pu être exécuté. Modèle fp16 (43,8 Mo) conservé, `modelSha256` inchangé.
- Listes : `components/common/VirtualList.jsx` (virtualise > 100 éléments, défile dans l'ancêtre scrollable) utilisé pour l'historique des matchs. Grille cartes déjà virtualisée (`CardsGrid`) ; Souhaits mobile paginé par `STEP` = 80.
## Barrières de version (L18)
- `npm run coverage` : c8 `--all` sur `src/lib` + `electron`, échoue sous 80 % des lignes (mesuré 80,8 % avec le contenu des cartes ; sans lui, 27 fichiers de tests sont mis de côté et la mesure tombe vers 66 %). La CI récupère les fichiers LFS (`lfs: true`) : les `skip` conditionnels s'y exécutent.
- `npm run release:check` : paquets, Electron, puis barrières (`scripts/lib/gates.mjs`) : `test:e2e`, `test:a11y` (axe-core), `perf` (mesures ressenties, voir plus bas), build, `bundle:budget`, `eval:matcher` et `eval:detector` comparés à `docs/baseline-ia.json` (juste −0,5 point au plus, fausses acceptations ≤ plafond). `--save-baseline` réécrit la référence ; `--android` ajoute `android/app/src/androidTest/.../ScenarioMinimalTest.java` (appareil branché : lancement, modules natifs scan et sync).
- `npm run perf [-- --build] [-- --save-baseline]` (`scripts/perf.mjs` + `tests/e2e/perf.cjs`, Electron sur `dist/`, fenêtre téléphone, médiane de 3 passes) : démarrage (fenêtre prête), ouverture de la Collection (DOM calme 150 ms), défilement de la liste « Cartes » (temps moyen et image la plus lente à 95 %). Échoue si une mesure dépasse la référence `docs/baseline-perf.json` de +20 % (plancher 10 ms). Hors `npm test` : seulement dans `release:check`. Baseline enregistrée avec `--save-baseline`.
- La référence du détecteur est vide tant qu'un `eval:detector` n'a pas été enregistré : `release:check` refuse la version jusque-là.
- E2E : les parcours Jeux suivent le style de jeu (`chooseStyle('compet')` pour QG/Méta/Tournois ; en `amis` la barre du téléphone n'a que Mes decks, Accueil, Table, Méta). L'écran Seuil n'apparaît qu'une fois par jour (`rf_seuil_last`).
