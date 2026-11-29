# Refonte mobile : Cartes, Collection et Zoom de carte — fichier de travail

> Préparé le 2026-11-28. **Maquettes mobiles validées par l'utilisateur.**
> Ce fichier couvre **l'interface Android / téléphone** (`src/App.jsx`, interface choisie quand `usePcInterface` est faux). La version PC a son propre fichier : `maquettes/PLAN-refonte-cartes-collection-zoom.md` (dit « **plan PC** » ci-dessous). Les deux partagent les mêmes décisions de design et les mêmes briques de code ; ce fichier ne décrit que **ce qui change sur téléphone**.

---

## 0. Démarrage rapide

**Maquette mobile (7 écrans de téléphone, 390 × 844)** : `maquettes/mobile-reference.html`

```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Lancer cette commande depuis la racine du projet, puis ouvrir `http://localhost:5181/maquettes/mobile-reference.html`.

| Écran de la maquette | Section ici |
|---|---|
| 1 · Collection — Salle du trésor | §4.1 |
| 2 · Page d'extension (Atlas) | §4.2 |
| 3 · Derniers ajouts (Chronique) | §4.3 |
| 4 · Cartes (Atelier) | §5.1 |
| 5 · Cartes — feuille de filtres | §5.2 |
| 6 · Zoom Reliquaire | §6.1 – 6.3 |
| 7 · Ajouter à ma collection | §6.4 |

La maquette PC de référence (`maquettes/reference-cartes-collection-zoom.html`) reste la référence pour les **comportements** (effets, animations, données). La maquette mobile est la référence pour la **mise en page sur téléphone**.

**Ordre** : implémenter **d'abord le PC** (plan PC §6), puis le mobile. Le mobile réutilise les briques communes créées pour le PC (plan PC §2 et §7).

---

## 1. Décisions validées (mobile)

| Sujet | Décision |
|---|---|
| Design | **Le même que sur PC** (Salle du trésor, Atelier, Reliquaire, booster, portails, Chronique), adapté au téléphone : une main, pas de survol, écran étroit. |
| Barre d'onglets du bas | On **garde les 7 onglets** (Collection · Cartes · Valeur · **Scanner** · Decks · Boîtes · Plus), **restylés comme le rail PC** : onglet actif dans un hexagone doré avec un trait lumineux au-dessus ; **Scanner = gros hexagone doré qui pulse**, au centre, qui dépasse de la barre. |
| Souhaits | **♥ dans l'en-tête de Collection** (avec le nombre de souhaits) + **entrée « Souhaits » dans « Plus »**. La barre du bas ne change pas. |
| Mes cartes | **Disparaît** aussi sur mobile, comme sur PC : on ajoute depuis le zoom (« ＋ Ma collection »). **Import / export CSV, actions groupées et « Noms en français » sont retirés d'Android aussi** (confirmé le 2026-11-28) ; les fichiers partagés sont supprimés une fois le PC et le mobile migrés. |
| Progression | Remplacée par les **portails** + la **page d'extension**. |
| Survol (inexistant au doigt) | Le **＋** des cartes manquantes devient un **petit hexagone doré au coin** de la vignette ; ♥ et le reste se font dans le zoom. |
| Filtres de Cartes | Le panneau de gauche de l'Atelier PC devient une **feuille qui monte du bas**. |
| Zoom | **Plein écran** ; les **4 hexagones juste au bord** de la carte (2 de chaque côté) ; **balayer** = carte suivante avec l'effet **Portail** ; dossier = **feuille du bas** qu'on tire ; **« ＋ Ma collection »** en gros bouton sous la carte. |
| Inscriptions | Comme sur PC : **aucune** inscription NOUVEAU / NOUVELLE / DOUBLE / Pépite sur les cartes. |
| Cartes non possédées | **En couleur** dans Cartes ; **alvéoles sombres** seulement dans la page d'extension (comme sur PC). |
| Noms | **Noms complets** des champions partout (« Akali, Deadly Weapon »), via `getLocalizedName` (plan PC §5.4). |

---

## 2. Principes techniques communs au mobile

- **Une seule logique, deux mises en page.** Les calculs (`src/lib/collectionStats.js`, `src/lib/setImages.js`), les effets (`reliquaryFx.js`, `useTilt`, `HexPortal`, `EnergyBadge`) et le panneau d'ajout (`AddCopiesPanel.jsx`) sont **les mêmes** que sur PC. Seuls les composants de page ont une version téléphone.
- **Cibles tactiles ≥ 44 × 44 px** : boutons hexagonaux, ronds d'énergie et hexagones de puissance des filtres (34–36 px de dessin + marge de toucher), étiquettes de filtres.
- **Zones sûres** : `env(safe-area-inset-top/bottom)` pour l'en-tête, la barre d'onglets et les feuilles du bas (déjà utilisé dans `index.css` l. ~282).
- **Bouton retour Android** : chaque feuille, le zoom, la page d'extension et la Chronique ferment / reviennent en arrière avec `useBackHandler` (`src/lib/backButton.js`). Ordre : feuille → zoom → page d'extension / Chronique → Trésor.
- **Feuilles du bas** : réutiliser `src/components/common/Sheet.jsx` (`open`, `title`, `onClose`, `footer`), **restylé** : coins arrondis 22 px, bord or en haut, poignée or, fond `#141f33 → #0d1626`, pied avec gros bouton doré.
- **Performances (téléphones modestes)** :
  - miniatures `thumbSrc()` partout, HD `fullImageSrc()` **seulement** pour la carte du zoom ;
  - **pas de `backdrop-filter`** sur les grandes surfaces (coûteux sur Android) : fond opaque à 90 % à la place ;
  - particules de la pièce maîtresse réduites à **10** ; rayons du zoom désactivés sous Android < 10 ou si `navigator.hardwareConcurrency <= 4` ;
  - grilles : `content-visibility: auto` + rendu progressif (le catalogue fait 1 408 cartes).
- **Animations** : respecter `prefs.cardAnimations` (`rf-calm`) et `prefers-reduced-motion`, comme sur PC.
- **Retour haptique** (optionnel, si `@capacitor/haptics` est ajouté) : petit choc au changement de carte et à la validation d'un ajout.

---

## 3. Barre d'onglets du bas — `src/components/BottomTabBar.jsx`

- Mêmes onglets et mêmes `id` (`collection`, `cards`, `value`, `scan`, `decks`, `boxes`, `more`) : pas de changement dans `App.jsx`.
- Style (maquette : `.tabbar`) :
  - hauteur 84 px dont la zone sûre ; fond `#070a12` à 95 %, filet or 20 % en haut ;
  - onglet = icône 20 px dans un **hexagone** 34 × 30 + libellé 9,5 px ;
  - **actif** : hexagone teinté or + contour or, libellé or, **trait or lumineux** de 18 × 3 px au-dessus ;
  - **Scanner** : hexagone doré 58 × 64 qui **dépasse de 26 px** vers le haut, icône foncée, **pulsation** lente (2,6 s, désactivée si animations coupées). Le comportement actuel est gardé (un 2ᵉ appui pendant le scan = déclencher le scan).
- Masquée pendant le scan caméra (comme aujourd'hui : `!(activeTab === 'scan' && camera.isActive)`).

---

## 4. Collection — `src/components/collection/CollectionTab.jsx`

`CollectionTab` perd ses 3 vues (`VIEWS` : Mes cartes / Progression / Souhaits, l. ~17) et devient un aiguillage entre **Trésor**, **page d'extension** et **Chronique** (même état que le plan PC §7.1 : `{ kind: 'treasure' | 'set' | 'journal' }`).

### 4.1 Salle du trésor (écran 1)
- **En-tête** : « Collection » en Cinzel 24 px or, à droite **♥ 35** (rose, ouvre Souhaits, §7) et la **loupe** (recherche dans la collection : palette existante).
- **Héros** (grille `128px | 1fr`) :
  - à gauche la **pièce maîtresse** (128 px, holo, halo or, ruban « ★ Pièce maîtresse · 38 € ») ; toucher = zoom ;
  - à droite : sur-titre « Ta collection », **« 932 cartes »** en Cinzel 22 px, ligne « 6 extensions · +14 cette semaine · valeur +42 € ».
- **4 médaillons hexagonaux sur une ligne** (≈ 86 × 76) : Cartes · Différentes · Valeur (vert) · Complète.
- **Extensions** : titre + lien « ♥ Manquantes » ; les **6 portails** (66 × 76, or liquide, % au centre, nom + `113/352` dessous) **défilent à l'horizontale** avec aimantation (`scroll-snap`). Toucher = page d'extension.
- **Courbe de valeur 30 j** : bandeau pleine largeur (cachée sans historique).
- **Étagères** : en-tête = anneau 44 px + mini-booster + titre / compteur + **bouton « Voir tout → » bien visible** (34 px, bord or) ; rangée horizontale de cartes de 96 px avec badge de quantité ; défilement aimanté. Derniers ajouts **sans badge**.

### 4.2 Page d'extension « Atlas » (écran 2)
- **« ‹ Ma collection »** (vrai bouton doré, 34 px) en haut à gauche ; le **bouton retour Android** fait pareil.
- **En-tête** (fond : art de la carte phare, flou, fondu vers le bas) — grille `92px | 1fr | 86px` :
  - **booster** flottant incliné (92 px ; emblème hexagonal pour OGS / promos) ;
  - sur-titre « Extension · OGN », nom Cinzel 26 px, faits sur 2 lignes (`352 cartes · 113 possédées / 239 manquantes · ≈ 1 080 €`) ;
  - **portail** 86 × 98 avec le %.
- **Prochain palier** en bandeau pleine largeur.
- **Ruban de complétion** pleine largeur (22 px) : toucher un trait = faire défiler jusqu'à la carte et la faire flasher ; **appui long** = bulle d'aperçu (pas de survol au doigt).
- **Barre collante** : segment `Toutes · Possédées · Manq.` + bouton **Filtres** → feuille du bas avec gemmes de rareté et runes de domaine.
- **Grille de 3 colonnes** : possédées avec quantité ; **manquantes en alvéole sombre** (numéro Cinzel + nom au centre) avec un **＋ hexagonal doré au coin** (ouvre le zoom avec le panneau d'ajout). Toucher la carte = zoom.
- En bas : bouton pleine largeur **« ♥ Ajouter les 239 manquantes aux souhaits »**.

### 4.3 Chronique « Derniers ajouts » (écran 3)
- « ‹ Ma collection », sur-titre vert, titre Cinzel 28 px.
- **Périodes** (7 jours · 30 jours · 3 mois · Tout) en boutons biseautés.
- **4 compteurs** dans une rangée qui **défile au doigt** (cartes · nouvelles · valeur · jours actifs).
- **Activité · 14 jours** : histogramme compact (60 px) ; toucher une barre = défiler jusqu'au jour.
- **Frise** : ligne or à gauche (x = 26 px), hexagone par jour avec le nombre ; titre du jour + date ; étiquettes `+5 cartes` · `+109,67 €` · source ; **4 cartes par ligne**. La plus chère du jour = contour or, **sans texte**. Toucher = zoom (liste de la période).
- Afficher 30 jours, puis « Afficher plus ».

---

## 5. Cartes — Atelier mobile — `src/components/cards/CardsTab.jsx`

Le moteur ne change pas (`useCardsBrowser`, `cardQuery`, `CARD_SORTS`). `CardsTab` a déjà une feuille `filters` / `sort` / `help` (`sheet`, l. ~20) : on la **restyle** et on la **complète**.

### 5.1 Écran principal (écran 4)
- **En-tête** : « Cartes » Cinzel 24 px + bouton **⋯** (Manquantes → souhaits, Regrouper les impressions, aide syntaxe). **« Exporter la vue » est retiré** (plan PC §5.3).
- **Recherche** pleine largeur (46 px, bord or, coins biseautés) + compteur « 15 cartes » à droite.
- **Ligne qui défile** sous la recherche :
  - bouton **« Filtres »** avec un **badge hexagonal** = nombre de filtres actifs ;
  - les **filtres actifs en étiquettes** avec leur icône (rune, rond d'énergie, icône de puissance, gemme, type, extension), × pour retirer ;
  - à la fin, une étiquette pointillée « Toutes ▾ » pour la possession.
- **Grille de 3 colonnes** (2 colonnes possibles via un réglage de taille dans ⋯) :
  - **toutes les cartes en couleur** ;
  - possédées : badge hexagonal de quantité ;
  - souhaitées : marque ♥ rose en haut à gauche ;
  - dessous : **nom complet** + numéro (10 px, une ligne, coupé avec « … »).
- **Toucher = zoom Reliquaire** (fenêtre de ±30 cartes autour, comme sur PC).

### 5.2 Feuille de filtres (écran 5)
De haut en bas (titres en petites capitales, lien « Tout effacer » dans l'en-tête de la feuille) :
1. **Possession** : segment Toutes / Possédées / Manquantes.
2. **Extensions** : boosters (58 px) qui **défilent à l'horizontale** ; emblème pour OGS.
3. **Domaines** : 6 runes nommées sur une ligne.
4. **Énergie** : 8 **ronds** 0 → 7+ (actif = rond blanc).
5. **Puissance** : 8 **hexagones** 0 → 7+ (actif = hexagone or), titre avec l'icône de puissance.
6. **Rareté** : 5 gemmes.
7. **Type** : grille 2 colonnes, icône + libellé + nombre.
8. **Tri** : sélecteur (Extension et numéro · Nom · Énergie · Prix).
- **Pied** : gros bouton doré **« Voir 15 cartes »** (nombre de résultats **en direct** pendant qu'on coche).
- Les filtres s'appliquent **en direct** (la grille derrière se met à jour) ; le bouton ferme simplement la feuille.

---

## 6. Zoom Reliquaire mobile — `src/components/collection/CardZoom.jsx` (téléphone)

Le zoom PC (`CardReliquary.jsx`) a une mise en page en 2 colonnes, impossible sur téléphone. Deux options d'implémentation, **au choix de l'implémenteur** :
- (a) `CardReliquary` avec une mise en page `mobile` (CSS + quelques branches selon `usePcInterface`) — **recommandé** pour ne garder qu'une logique ;
- (b) réécrire `CardZoom.jsx` (mobile) avec les mêmes briques.

Dans les deux cas : **mêmes props** que `CardZoom` + `list` / `index` / `forge` (plan PC §3.1), **`byCard={wishlist.byCard}` obligatoire**.

### 6.1 Scène (écran 6)
- **Plein écran**, au-dessus de la barre d'onglets ; fond = halo radial dans la **couleur du domaine** (`--dc`) + rayons qui tournent (désactivables, §2).
- **Barre du haut** : ✕ hexagonal (gauche), sur-titre gemme + extension · numéro, **♥ hexagonal** (droite, rose).
- **Carte** : 218 px de large (image HD), ombre + halo `--dc`, holo ; **inclinaison au gyroscope** facultative (`deviceorientation`, ±6°) à la place du survol.
- **4 hexagones** (54 × 62) **juste au bord de la carte, 2 de chaque côté** (gauche : Énergie en haut, Rareté en bas ; droite : Puissance en haut, Domaine en bas) ; Énergie = **rond blanc** ; icône de puissance ≥ 17 px.
- **Voisines** : la carte précédente et la suivante **dépassent des bords de l'écran**, inclinées (`rotateY ±32°`), à 35 % d'opacité, assombries.
- **Compteur** : `‹ 3 / 16 ›` + « ← balaie → ».

### 6.2 Changer de carte
- **Balayer horizontalement** (> 50 px ou vitesse suffisante) = carte suivante / précédente avec **l'effet Portail** (plan PC §3.4) ; toucher une voisine = y aller ; les flèches du compteur aussi.
- Pendant l'effet : demi-tour des hexagones, couleur de fond qui change, contenu du dossier qui glisse (comme sur PC).
- Ne pas confondre avec le geste de la feuille (§6.3) : le balayage n'est capté **que sur la scène**.

### 6.3 Dossier = feuille du bas
- **Repliée** (≈ 268 px) : poignée, **nom complet** Cinzel 20 px, étiquettes (type + icône, domaine, énergie, puissance), **onglets** (Infos · Ma collection · Prix · Impressions · Rulings, avec badges hexagonaux), début du contenu.
- **Tirée vers le haut** (≈ 78 % de l'écran) : lecture complète. Glisser vers le bas = replier ; bouton retour = replier d'abord.
- Contenu des onglets = **le même que sur PC** (plan PC §3.5) : texte avec symboles + FR / EN, faits en grille 2 colonnes, exemplaires avec − / +, prix + courbe, impressions (toucher = la carte pivote), rulings en accordéon.
- **Au-dessus de la feuille** : gros bouton doré **« ＋ Ma collection »** + bouton « + Deck ».

### 6.4 Panneau « Ajouter à ma collection » (écran 7)
- **Feuille du bas** par-dessus le zoom (la carte reste visible en haut, plus petite).
- Même contenu que le PC (plan PC §3.6), **composant partagé `AddCopiesPanel.jsx`** (props : `cardData`, `defaultLanguage`, `org`, `onAdd`, `onCancel`) avec une mise en page téléphone :
  - **Langue** : 3 hexagones 66 × 74 (EN · FR · CN) ;
  - **Quantité** : ronds − / + de 42 px (au pouce), grand hexagone doré avec le chiffre, raccourcis ×1 ×2 ×3 ;
  - **Finition** : 2 boutons pleine largeur (Normale / ✦ Foil) ;
  - **État** : MT NM EX GD LP PL PO ;
  - **Ranger dans** : sélecteur ;
  - **Pied** : « Annuler » + gros bouton doré « Ajouter ⓶ × Français · foil ».
- Validation : `onAddCopies` (plan PC §7.3), envol des mini-cartes vers l'onglet « Ma collection » de la feuille, notification avec **Annuler**.
- Depuis le **＋ au coin** d'une carte manquante (page d'extension, Cartes) : le zoom s'ouvre **directement** avec cette feuille.

---

## 7. Souhaits sur mobile

- **♥ + nombre** dans l'en-tête de Collection (§4.1) → ouvre la page Souhaits.
- **« Plus »** (`src/components/more/MoreTab.jsx`) : nouvelle entrée en tête de liste
  `{ id: 'wishlist', label: tx('Souhaits'), sub: '{n} carte(s) souhaitée(s)', icon: Heart }`.
- Contenu : `WishlistView` (`src/components/collection/WishlistView.jsx`, déjà mobile), restylé : vignettes en couleur avec prix, alerte de prix, toucher = zoom.
- **Mise à jour 2026-11-28** : le contenu de la page devient le **« Grand livre »** mobile → plan dédié `maquettes/PLAN-mobile-souhaits-grand-livre.md` (maquette `maquettes/souhaits-mobile.html`).
- `navRequest` : `requestOpen({ kind: 'more', id: 'wishlist' })` depuis le ♥ (le mécanisme `takeRequest('more')` existe déjà dans `MoreTab`).

---

## 8. Fichiers

**Partagés avec le PC** (créés par le plan PC, à réutiliser tels quels) :
- `src/lib/collectionStats.js`, `src/lib/setImages.js`, `src/lib/motion.js` ;
- `src/components/common/EnergyBadge.jsx`, `HexPortal.jsx`, `useTilt.js` ;
- `src/components/collection/AddCopiesPanel.jsx` ;
- `src/components/collection/reliquaryFx.js` ;
- `public/sets/*.webp`.

**À créer (mobile)**

| Fichier | Contenu |
|---|---|
| `src/components/collection/TreasureMobile.jsx` | Salle du trésor téléphone (§4.1). |
| `src/components/collection/SetPageMobile.jsx` | Page d'extension téléphone (§4.2). |
| `src/components/collection/JournalMobile.jsx` | Chronique téléphone (§4.3). |
| `src/components/cards/CardTileMobile.jsx` | Vignette téléphone (quantité, ♥, ＋ au coin, nom complet). Ou `CardTile.jsx` du PC avec une variante `compact`. |

**À modifier** :
- `src/components/BottomTabBar.jsx` (style) ;
- `src/components/collection/CollectionTab.jsx` (aiguillage, plus de `VIEWS`) ;
- `src/components/cards/CardsTab.jsx` et `CardsParts.jsx` (`CardsFilters` en icônes + puissance, `ActiveChips`, `CardsGrid`) ;
- `src/components/collection/CardZoom.jsx` (ou `CardReliquary.jsx` en mode mobile, §6) ;
- `src/components/more/MoreTab.jsx` (entrée Souhaits) ;
- `src/components/common/Sheet.jsx` (style) ;
- `src/index.css` (styles mobiles, zones sûres) ;
- `src/lib/help.js`, `src/i18n/en.js` ;
- `DEV_NOTES.md`.

**À supprimer (mobile)** :
- la vue « Mes cartes » de `CollectionTab` et ce qu'elle seule utilise (`CardsView.jsx`, `ImportCsvDialog.jsx`, sélection / déplacement groupés, bouton « Noms en français ») ;
- `ProgressView` (remplacée par les portails).
- ⚠️ Vérifier avec `grep -rn` qu'aucun autre écran ne les utilise avant de supprimer (plan PC §6 étape 0).

---

## 9. Critères d'acceptation (à cocher sur un vrai téléphone, APK de test)

**Navigation**
- [ ] Barre du bas restylée, Scanner hexagonal qui pulse et dépasse ; onglet actif en hexagone doré.
- [ ] Bouton retour Android : feuille → zoom → page d'extension / Chronique → Trésor, sans quitter l'app par erreur.
- [ ] ♥ de Collection et « Plus › Souhaits » ouvrent la même page Souhaits.

**Collection**
- [ ] Héros, médaillons, portails qui défilent, courbe, étagères avec « Voir tout » bien visible ; Derniers ajouts sans badge.
- [ ] Page d'extension : booster, portail, palier, ruban (toucher = aller à la carte), filtres en feuille, alvéoles avec ＋ au coin, « ♥ ajouter les manquantes ».
- [ ] Chronique : périodes, compteurs, histogramme, frise par jour, aucune inscription.

**Cartes**
- [ ] Recherche + ligne de filtres actifs qui défile + bouton Filtres avec badge.
- [ ] Feuille de filtres complète (dont **puissance**), résultats en direct, bouton « Voir n cartes ».
- [ ] Grille de 3, cartes en couleur, noms complets, quantité, ♥ ; fluide sur 1 408 cartes.

**Zoom**
- [ ] Plein écran, 4 hexagones au bord, voisines qui dépassent, ♥ en haut.
- [ ] Balayer = Portail ; le balayage ne gêne pas la feuille.
- [ ] Feuille du dossier repliée / tirée, 5 onglets complets.
- [ ] « ＋ Ma collection » → feuille d'ajout (langue, quantité, finition, état, rangement) → envol + Annuler.

**Partout**
- [ ] Cibles tactiles ≥ 44 px ; rien sous l'encoche ni sous la barre de gestes.
- [ ] Animations coupées si demandé ; pas de saccade sur un téléphone d'entrée de gamme.

---

## 10. Tests et livraison
- Les tests Node du plan PC (`tests/collectionStats.test.mjs`…) couvrent déjà les calculs partagés.
- Test manuel sur téléphone :
  ```powershell
  npm run android:apk:test
  ```
  Installer l'APK **de test** (jamais la version production automatiquement), cocher le §9.
- Même branche que le PC ou branche dédiée `feat/refonte-mobile`, **un commit par section** (barre, Collection, Cartes, Zoom, Souhaits). Skill `riftmancer-git`.

---

## 11. Textes et aide
- Les libellés sont **les mêmes que sur PC** (plan PC §11), plus : « Souhaits » (entrée de Plus), « {n} carte(s) souhaitée(s) », « Voir {n} cartes », « Tout effacer », « ← balaie → ».
- Aide (`src/lib/help.js`) : mêmes identifiants que le PC quand l'écran est le même ; spécifiques au téléphone : `card.swipe` (balayer pour changer de carte), `card.sheet` (tirer la feuille), `cards.filtersheet`.

---

## 12. Points ouverts
- **Zoom** : option (a) `CardReliquary` en mode mobile, ou option (b) réécriture de `CardZoom.jsx` (§6) — à trancher au moment de coder, selon ce que le PC aura produit.
- **Gyroscope** pour incliner la carte du zoom : agréable mais facultatif ; le garder derrière le réglage « animations ».
