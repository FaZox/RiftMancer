# Réglages : « Hexagones » (PC + téléphone) — fichier de travail

> Préparé le 2026-11-29. **Design choisi par l'utilisateur : « 1 · Hexagones »** (`maquettes/parties/reglages.html`, design 1), validé avec sa version téléphone (`maquettes/parties/mobile.html`, groupe Réglages, écrans R1 et R2).
> Les designs « Panneau latéral » et « Une seule page » sont **gardés pour plus tard**.
> Le **contenu** de chaque section ne change pas (`SectionContent`) : ce lot change la **navigation** entre sections et leur présentation.

---

## 0. Démarrage rapide
```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Puis `http://localhost:5181/maquettes/parties/reglages.html#d1` (PC) et `http://localhost:5181/maquettes/parties/mobile.html` (groupe Réglages).

---

## 1. Ce qui existe (à garder)
| Brique | Fichier | Rôle |
|---|---|---|
| Liste des sections | `src/components/settings/sectionList.js` | `SECTIONS` (id, label, icon) : sync, backup, content, scan, price, display, game, help, about ; `DEV_SECTION` (mode développeur). |
| Ligne d'état | `useSectionStatus()` (`settingsSections.jsx` l. ~52) | Une phrase par section (« BUREAU · il y a 2 h », « Dernière : … », « À jour », « IA active », « Tendance · ± 15 % »…). |
| Contenu | `SectionContent({ id, batchDefaults, onUpdateDefaults })` | Tous les réglages d'une section. |
| Page PC | `src/desktop/pages/SettingsPage.jsx` | Menu à gauche (300 px) + section à droite. |
| Téléphone | `src/components/settings/SettingsTab.jsx` (dans « Plus ») | Liste des sections, puis section avec retour. |

---

## 2. Décisions
| Sujet | Décision |
|---|---|
| Principe | Les sections deviennent des **hexagones** (icône or dans un hexagone à bord or) avec leur **nom** et leur **ligne d'état** : on voit d'un coup d'œil l'état de l'app. |
| Pastille | Chaque hexagone peut porter une **pastille** : **verte** = tout va bien (synchro récente, sauvegarde récente, contenu à jour), **orange** = quelque chose à faire (mise à jour, cartes à télécharger, pas de sauvegarde depuis 7 j, pas appairé), aucune = neutre. La ligne d'état prend la même couleur. |
| PC | Grille de **5 hexagones par ligne** en haut ; la section choisie s'affiche **en dessous** dans un cadre doré. Recherche en haut à droite. |
| Téléphone | Dans « Plus › Réglages » : grille de **3 hexagones par ligne** ; toucher = la section **en page** (‹ pour revenir). |
| Développeur | En mode développeur, 10ᵉ hexagone « Développeur » (comme aujourd'hui). Sans le mode : appui long (téléphone) / clic droit (PC) sur « À propos », si c'est déjà ainsi qu'on l'active ; sinon rien ne change. |
| Contenu | `SectionContent` inchangé, restylé seulement par le cadre (titre de section avec son hexagone, bandeau d'état en tête quand il y en a un). |

---

## 3. PC — `SettingsPage.jsx`
- **En-tête** : « Réglages » (Cinzel 26 px or) · à droite, **recherche** (`qbar`, 300 px) : filtre les hexagones dont le nom, la ligne d'état ou le contenu contient le texte ; Entrée = ouvre le premier.
- **Grille d'hexagones** (`SettingsHex`) : 5 colonnes, écart 16 px, padding 22 / 28 px.
  - Hexagone 84 × 96, bord dégradé or, fond nuit, icône or 30 px (les icônes de `SECTIONS`) ; pastille hexagonale 16 × 18 en haut à droite (vert / orange).
  - Dessous : nom (Cinzel 14 px), ligne d'état (11,5 px ; vert / orange / gris).
  - Section ouverte : cadre or 40 % + fond or 6 %. Survol : fond léger.
- **Détail** sous la grille, dans un cadre doré (`gold-frame`), marge 28 px : titre (icône + nom en Cinzel 20 px or + ligne d'état), puis `SectionContent`. Le défilement de la page amène le détail en vue à l'ouverture.
- `initialSection` (ouverture directe depuis ailleurs, ex. « Mettre à jour » d'un bandeau) : la section est ouverte et le détail amené en vue.

## 4. Téléphone — `SettingsTab.jsx`
- En-tête « ‹ Réglages » ; recherche (46 px, bord or) ; **grille de 3** hexagones (76 × 86) avec nom (12,5 px) et ligne d'état (10,5 px), pastille ; petite note en bas « Pastille verte = tout va bien · orange = quelque chose à faire ».
- Toucher = la section **en page** : en-tête « ‹ Réglages », bloc titre (hexagone 54 × 62 + nom Cinzel 22 px + ligne d'état), puis `SectionContent` en une colonne (réglages empilés, contrôles à droite ou dessous selon la place). Bouton retour Android = revenir à la grille (`useBackHandler`).

## 5. Données et logique
- `useSectionStatus()` renvoie aujourd'hui des **textes** ; ajouter **`useSectionTone()`** (ou un champ `tone` à côté) → `{ sync: 'ok' | 'warn' | null, … }` :
  | Section | ok | warn |
  |---|---|---|
  | sync | appairé et synchro < 24 h | pas appairé, ou synchro > 7 j |
  | backup | sauvegarde < 7 j | aucune, ou > 7 j |
  | content | à jour | `notices.cartes` ou `notices.traductions` |
  | scan | IA prête | IA en erreur |
  | about | — | mise à jour de l'app disponible (si l'info existe) |
  | autres | — | — |
- Recherche : un index simple par section (nom + ligne d'état + **mots-clés** listés à la main dans `sectionList.js`, ex. price : « prix, cardmarket, tendance, moyenne, alerte, état, pays » ; display : « langue, texte, taille, animations ») — pour éviter de rendre tout le contenu.
- Composants : `src/components/settings/SettingsHex.jsx` (un hexagone : icône, nom, état, pastille ; tailles `lg` PC / `md` téléphone) et `SettingsGrid.jsx` (grille + recherche).
- À modifier : `SettingsPage.jsx`, `SettingsTab.jsx`, `settingsSections.jsx` (`useSectionTone`), `sectionList.js` (mots-clés), `src/index.css`, `help.js`, `en.js`, `DEV_NOTES.md`.

## 6. Ordre d'implémentation
1. `useSectionTone` + mots-clés + petit test des règles de ton (`tests/settingsSections.test.mjs`, existant).
2. `SettingsHex` / `SettingsGrid` → page PC.
3. Téléphone.
4. Aide, textes, `DEV_NOTES.md`.

Après chaque étape : `npm run lint`, `npm test`, `npm run desktop:exe:test` puis `release/RiftMancer Test Setup <version>.exe` ; téléphone `npm run android:apk:test`.

## 7. Critères d'acceptation
- [ ] PC : 9 hexagones (10 en mode développeur) sur 5 colonnes, nom + ligne d'état, pastilles vert / orange justes ; détail dans le cadre doré sous la grille ; recherche qui filtre.
- [ ] Téléphone : grille de 3 dans Plus › Réglages ; section en page ; retour Android.
- [ ] Tous les réglages existants fonctionnent comme avant (même `SectionContent`).
- [ ] Ouverture directe d'une section (`initialSection`) toujours possible.
- [ ] Textes via `tx()` + `en.js`.

## 8. Textes et aide
- Libellés : Chercher un réglage… · Pastille verte = tout va bien · orange = quelque chose à faire · Aucun réglage ne correspond.
- Aide (`help.js`, page `settings`) : `settings.grid` (les hexagones et leurs pastilles), `settings.search`.

## 9. Points ouverts
- Règles exactes des pastilles orange (seuils 24 h / 7 j proposés) : à valider.
- « À propos » en orange seulement si l'app sait qu'une mise à jour existe (dépend de ce que fournit `AboutVersions` aujourd'hui).
