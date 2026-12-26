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


## Découpage des gros fichiers (L17a)
- Fiche carte : `CardReliquary.jsx` + `collection/reliquary/` (`Header`, `InfosTab`, `CopiesTab`, `PricesTab`, `PrintsStrip`, `WhereTab`, `RulingsTab`, `DeckUsage`, `useReliquaryData`) ; `CardDetailPanel.jsx` + `identify/detail/`. `byCard={wishlist.byCard}` reste passé par les appelants.
- `useAppController.js` délègue à `hooks/app/` : `useNavigationState`, `useScanState`, `useCollectionState`, `useSyncState` (lien souhaits ↔ ajouts + export CSV). L'API retournée est inchangée.
- `max-lines` (800) est en erreur ; `worldParsers.js` → `worldRfr.js` (codes de deck rfr).
