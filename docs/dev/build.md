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

> R8 (`minifyEnabled true`) : `android/app/proguard-rules.pro` doit garder `ai.onnxruntime.**`
> (classes appelées par leur nom depuis le code natif), sinon l'appli plante au démarrage
> (`tests/androidMinify.test.mjs`).

### Catalogue des produits scellés
```bash
node scripts/build-sealed-catalog.mjs   # télécharge la liste Cardmarket, fusionne public/data/sealed-catalog.json (nameFr, msrp, badges, contents conservés), affiche les produits ajoutés
node scripts/fetch-sealed-images.mjs   # photos des scellés (TCGplayer via tcgcsv) → public/sealed/ + tcgId au catalogue ; --force pour tout retélécharger, --dry pour le rapport d’association ; boosters d’extension manquants → public/sets/<code>.webp
```

### Release
```bash
npm run release -- <version>      # Package complet (PC + Android)
npm run release -- <version> --essai # Test sans commit/tag
npm run release:check            # Vérifie les pré-requis + barrières : E2E, axe-core, perf (+20 % max, docs/baseline-perf.json), build, budget, évaluations IA
```

---


## Mise à jour automatique (L3)
- `electron/updater.cjs` : `updatePlan` → `off` (appli Test `appId` `com.riftmancer.app.test`, développement, hors Windows), `notify` (version Amis : cartes seulement dans `resources/` donc un installeur Public les retirerait → notification + lien), `auto` (Public : téléchargement/installation `electron-updater` **après clic**). Recherche 30 s après le démarrage puis toutes les 6 h. IPC `update:*`, UI `UpdateSection.jsx` (Réglages › À propos) et `UpdateBanner`. Android : `src/lib/releaseCheck.js` (GET `releases/latest`, notification).
- `package.json` › `build.publish` (GitHub `FaZox/RiftMancer`) ; `desktop-exe.mjs` le passe par `config.publish` (publish `never` conservé) pour écrire `latest.yml` + `.blockmap`. `files` n'exclut plus tout `node_modules` (seulement les paquets du rendu), pour embarquer `electron-updater`.
- `release.mjs` : le paquet `v<version>-public/` contient installeur, `latest.yml` (noms avec tirets), `.blockmap`, APK Public ; `checkReleaseDir` refuse `cards/`, `card-hashes.json` et les textes français des cartes (`sym/`, `sets/`, `sealed/` sont publiés depuis le 26/12/2026) et exige `latest.yml` + `.blockmap`.
- **Installeur non signé** : pas de `publisherName` ; SmartScreen continue d'avertir.
- Premier lancement Public : `ContentOnboarding.jsx` (télécharger les cartes / importer un pack), Réglages restent accessibles.
