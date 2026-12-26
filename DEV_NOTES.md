# DEV_NOTES.md – Référence technique pour RiftMancer

> **Fichier dédié à l'IA et aux développeurs** – Contient uniquement les informations techniques essentielles.
> **Ne pas supprimer** : Utilisé pour économiser des tokens lors des futures sessions.

---

## 📌 **Référence rapide**
| Besoin | Fichier/Commande | Emplacement |
|--------|------------------|-------------|
| **Build PC** | `npm run desktop:exe` | `release/RiftMancer Setup <version>.exe` |
| **Build PC Test** | `npm run desktop:exe:test` | `release/RiftMancer Test Setup <version>.exe` |
| **Build + install PC Test (silencieux)** | `npm run desktop:exe:test:install` | idem + install `/S` dans `%LOCALAPPDATA%\Programs\RiftMancer Test` |
| **Build Android** | `npm run android:apk` | `release/RiftMancer.apk` |
| **Modèles IA** | YOLO + DINOv2 | `public/models/` |
| **Cartes** | Images + hashes | `public/cards/`, `public/card-hashes.json` |
| **Données PC** | SQLite | `%APPDATA%\riftmancer\collection.sqlite` |
| **Données Test** | SQLite | `%APPDATA%\riftmancer-test\collection.sqlite` |
| **Port Sync Prod** | Serveur | **47321** |
| **Port Sync Test** | Serveur | **47322** |

---

## 📂 Fiches détaillées (`docs/dev/`) — ne lire QUE celle utile

| Sujet | Fiche |
|-------|-------|
| Architecture, dossiers clés | `docs/dev/architecture.md` |
| Interface PC et mobile (Cartes, Collection, Souhaits par deck, bibliothèque et prix partiels, fiche carte, styles des outils) | `docs/dev/interface-pc-mobile.md` |
| Traduction FR/EN : clés stables `t()`, codemod, pluriels, tests | `docs/dev/traduction.md` |
| Univers Jeux : identité Arène, Seuil, Entre amis, Galerie | `docs/dev/jeux-univers.md` |
| Accessibilité WCAG AA (focusTrap, contraste, axe-core, liste NVDA/TalkBack) | `docs/dev/accessibilite.md` |
| Pages Jeux : navigation, accueil, style, liens | `docs/dev/jeux-pages.md` |
| Jeux : decks, versions, stock, conseils par Légende, table de jeu, planche | `docs/dev/jeux-decks.md` |
| Jeux : sources « monde », tournois du monde, actus, codex, notifications | `docs/dev/jeux-meta.md` |
| Jeux : soirées, salle PC / téléphone, Cercle, bourse, chronique, compétition | `docs/dev/jeux-soirees.md` |
| Univers Collection (aspect), quêtes, moments (carte mystère, rétrospective), boosters virtuels et scellé d'entraînement | `docs/dev/collection.md` |
| Coach de deck (`src/lib/deckCoach.js`, `DeckCoach.jsx`) | `docs/dev/jeux-univers.md` |
| Produits scellés (écran « Scellés » : catalogue, prix, sorties, fiche produit) | `docs/dev/scelles.md` |
| Commandes de build / release | `docs/dev/build.md` |
| Modèles IA, reconnaissance, scanner | `docs/dev/modeles-ia-scanner.md` |
| Synchronisation PC ↔ mobile, ports, endpoints | `docs/dev/sync.md` |
| Stockage, contenu des cartes, rulings FR, prix Cardmarket | `docs/dev/stockage-prix.md` |
| Tests | `docs/dev/tests.md` |
| Configuration, variables d'env, problèmes connus, ressources | `docs/dev/config-problemes.md` |
| Recette UX Test, essai de l'exe installé | `docs/dev/recette-ux.md` |
| Plan d'amélioration en autonomie (lots, autocritique, état) | `docs/PLAN-autonomie.md` |

Astuce : `grep -n "MOT" docs/dev/*.md` avant d'ouvrir une fiche entière.

