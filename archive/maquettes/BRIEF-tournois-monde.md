# BRIEF — Résultats de tournois (Jeux › Méta › « Monde »)

> **Pour Claude Code** : ce document décrit l'intention de l'utilisateur et l'état réel du code. Il ne décide rien à sa place. Lis-le, vérifie les faits (§ 3) sur le cache et les fixtures, puis **discute avec l'utilisateur** les questions du § 8 avant d'écrire du code. Références : `SPEC-sources-monde.md` (contrats techniques des sources), `PLAN-jeux-pages.md` § 2.4, `ETUDE-sources-jeux.md` §§ 5-8.

## 1. Intention de l'utilisateur

- L'utilisateur trouve que **riftboundfrance.fr est le meilleur site pour consulter les résultats de tournois**, parce qu'on y voit :
  1. les **légendes les plus jouées** (top légendes) d'un tournoi ;
  2. surtout les **decks réellement joués**, avec le placement et le joueur.
- Il veut que la page Tournois de RiftMancer apporte **cette même valeur** : ouvrir un tournoi → comprendre en 10 secondes *qui a gagné, avec quoi, quelles légendes dominent* → pouvoir **ouvrir, copier ou compléter** un deck.
- Il ne veut **pas** d'une liste de noms de tournois vides. Une ligne sans résultat n'a pas sa place dans la vue principale.
- Il veut réfléchir **avec Claude Code** à : (a) *ce qui est important à récupérer*, (b) *comment le récupérer*, (c) *comment l'afficher*. Pas de décision unilatérale : proposer, comparer, recommander.

Public : joueur de Riftbound (FR surtout, collection + decks dans l'app), qui veut se tenir au courant du méta et **construire ou compléter un deck vu en tournoi**.

## 2. Contraintes non négociables (déjà actées)

- Lecture seule, sans compte, sans contournement (403/429/CAPTCHA = on s'arrête). Cadence ≤ 1 lecture / 6 h / source, cache local.
- Réseau **uniquement côté PC** (`electron/contentFetch.cjs`, liste blanche `ALLOWED`) ; résultat installé comme couche `monde` (`electron/content.cjs`), envoyé au téléphone au sync. Le téléphone ne lit jamais Internet.
- User-Agent : `RiftMancer/<version> (+https://github.com/FaZox/RiftMancer; collection app, content update)`, pas d'e-mail.
- Parseurs **purs**, testés sur fixtures enregistrées (`tests/fixtures/monde/`, `tests/worldSources.test.mjs`).
- Win rates : décision prise le 2026-11-30 → **affichés**, avec taille d'échantillon, mention « Top 200 » et interrupteur. Formule `(v + 0,5·n)/(v+d+n)`, seulement si ≥ 10 joueurs et ≥ 50 matchs.
- Liens affiliés de riftboundfrance (prix) **non relayés**. Crédits des sources toujours affichés.
- Règles projet : `.vibe/INIT.md`, notes techniques dans `DEV_NOTES.md`, après modif + build OK → `npm run desktop:exe:test:install` (jamais la prod).

## 3. État réel (constaté le 2026-11-30, cache `%APPDATA%\riftmancer-test\catalogue\couches\monde\layer.json`)

### 3.1 Ce qui est déjà récupéré (et correct)

| Donnée | Source | Où dans `layer.json` |
|---|---|---|
| 28 tournois **tiers S/A** (nom, date, pays, zone, joueurs, nb de decks publiés, set) | riftboundfrance `/tournois` | `meta.events[]` (`src:['rfr']`) |
| Pour les ~8 derniers S/A : **liste des decks publiés** (slug, légende, joueur, placement, `record` presque toujours `null`) et **comptage des légendes** | riftboundfrance page tournoi | `meta.details['rfr:<slug>']` → `decks`, `legends`, `totalCount`, `top8` |
| Méta par zone (EU 912 joueurs, AS, etc.) avec part par légende | riftboundfrance `/meta` + OpenRift | `meta.byZone` |
| Win rates par légende | OpenRift (calcul local, Top 200) / riftatlas | `meta.winRates` (zones AS, EU seulement pour l'instant) |
| 623 événements fusionnés | OpenRift (354 locaux, 16 « competitive »), riftatlas (223, sans date), rfr (30) | `meta.events` |
| Decklist complète d'un deck, à la demande | riftboundfrance page deck (`deckbuilderCode` → cartes) | `meta.decks[slug]` (vide au départ, rempli au clic) |

Exemple (Riftbound Showdown Budapest, 2026-11-28, tier S, 545 joueurs) : 67 decks publiés ; légendes : Nasus 30, Orianna 20, Poppy 7, Mordekaiser 6, Ornn 4 ; vainqueur **PoW Kapi (Ornn)** ; autres placements publiés : 6ᵉ, 17ᵉ, 42ᵉ, 45ᵉ…

### 3.2 Ce qui a posé problème (corrigé en partie le 2026-11-30)

- La liste était triée par date décroissante sur **tous** les événements. OpenRift renvoie surtout des **tournois à venir ou locaux sans résultat** (274 datés dans le futur, 222 sans date) → ils passaient en tête et le premier était sélectionné. L'utilisateur voyait « 12.13 Sunday Afternoon… 40 joueurs · ORT » sans aucune donnée.
- Correctif déjà en place dans `src/components/jeux/mondeViews.jsx` : liste filtrée sur les tournois **passés avec résultats**, bascule « Majeurs / Tous », filtre de zone, vainqueur affiché dans la ligne, panneau « Légendes jouées », « Meilleurs placements », « Decks publiés » (40 max). Installé en test (2.4.3), **non validé visuellement par l'utilisateur**.
- Ce qui était appelé « Top 8 » n'est **pas** un top 8 : riftboundfrance ne publie qu'une partie des decks (67/545 à Budapest, 43/556 à Orlando, 24/251 à Melbourne mais 706/755 à Sacramento et 489/513 à Manille). Les « top decks » sont les mieux classés **parmi les decks publiés** (rangs 1, 6, 17, 42…).

### 3.3 Trous de données connus

- **Pas de classement complet ni de résultats par ronde** côté riftboundfrance (seulement placement des decks publiés). `record` (V-D-N) est `null` presque partout.
- **Détails limités aux 8 derniers S/A** (`FR_DETAILS = 8`) : un tournoi plus ancien n'a ni légendes ni decks tant qu'on ne le « lit à la demande » (`refreshWorldEvent`, PC seulement).
- **OpenRift** : `standings.players` ne renvoie que 200 joueurs sur `total` (ex. 200/315) ; filtres serveur `country`/`tier` ignorés ; pas de decklists vérifiées via une route documentée.
- Les événements OpenRift « competitive » passés n'ont souvent ni top 8 ni légendes tant que le détail n'est pas lu (3 max par rafraîchissement).
- `legends` est vide au niveau de `meta.events[]` pour les événements rfr : la légende dominante n'est connue qu'après lecture du détail.
- Aucune notion de **format / set / banlist en vigueur** exposée dans la vue, alors que riftboundfrance donne `set` et `interdites` par deck.

## 4. Ce qui compte le plus pour l'utilisateur (hypothèse à valider)

Ordre d'importance proposé — **à confirmer avec l'utilisateur** :

1. **Vainqueur + son deck** (légende, joueur, placement) — réponse immédiate à « qu'est-ce qui gagne ? ».
2. **Légendes les plus jouées** du tournoi (part en %, comparées à la zone) — le « top légendes ».
3. **Decks publiés** triés par placement, un clic → liste de cartes → **COPIER** dans Decks / **♥ MANQUANTES** dans les Souhaits (valeur unique de RiftMancer : il connaît la collection).
4. Méta **par zone** (Europe / US / Asie / Océanie) agrégée sur une fenêtre récente, avec évolution (tendances).
5. Win rate par légende (déjà décidé, secondaire, étiqueté « indicatif »).
6. Contexte : date, lieu, nb de joueurs, tier, set, lien vers la source.

## 5. Ce qui est récupérable (et d'où) — rappel opérationnel

Détail complet dans `SPEC-sources-monde.md` §§ 2-3. Résumé :

| Besoin | Source | Format | Remarque |
|---|---|---|---|
| Liste des tournois S/A, pays, joueurs, nb decks | riftboundfrance `/tournois` | RSC `self.__next_f.push` → JSON (`"tournaments":[`) | **Fiable, en français** |
| Decks publiés + placements + légendes comptées | riftboundfrance `/tournois/<slug>` | RSC (`"decks":[`, `"legendCounts"`) | 1 requête par tournoi |
| Liste de cartes d'un deck | riftboundfrance `/decks/<slug>` | RSC (`"cards":[`, `"deckbuilderCode"`) | 1 requête par deck, cache 7 j |
| Méta par tranche (`tranches`) | riftboundfrance `/meta` | RSC | Parts par légende |
| Tournois locaux / à venir, W-L-D, champ complet (`field.legends`) | OpenRift `/api/v1/meta/events(/<slug>)` | JSON (non documenté mais utilisé par le site) | Top 200 seulement ; pagination 50 ; filtrage côté client |
| Win rate précalculé | riftatlas | texte React aplati (regex) | Fragile |
| Prix, catalogue, règles | OpenRift API documentée | JSON | Hors sujet ici |

## 6. Questions de conception à trancher (propositions, non décidées)

### 6.1 Quoi récupérer en plus ?
- Étendre le détail à **tous** les S/A récents (ex. 30 derniers jours) plutôt que 8 ? Coût : ~1 requête/tournoi, 300 ms entre requêtes — acceptable ; à chiffrer dans le budget SPEC § 3.
- Récupérer **les decklists des 8 premiers placements** dès le rafraîchissement (pour tous les tournois S) afin d'afficher le « deck du vainqueur » sans clic ? (≈ 8 requêtes × tournoi).
- Calculer une **légende dominante** par événement dès la liste (depuis `topDecks` de `/tournois`, déjà présent, sans requête supplémentaire) pour remplir `events[].legends`.
- Conserver un **historique** (par semaine) pour tracer l'évolution d'une légende ? Ou seulement l'état courant ?
- Garder ou non OpenRift pour les tournois ? Il apporte les petits tournois et le champ complet, mais pollue la liste ; peut-être limité aux « competitive » + enrichissement du champ.

### 6.2 Comment le traiter ?
- **Clé d'événement unique** (slug normalisé + date) pour fusionner rfr / OpenRift / riftatlas sans doublon (déjà fait par `mergeEvents`, à vérifier sur cas réels).
- **Part de légende** : sur decks publiés (biaisé vers le haut du classement) ou sur le champ complet quand OpenRift le donne ? Toujours **dire laquelle** à l'écran.
- **Fenêtre de méta par zone** : 14 / 30 / 60 jours ? Pondérer par taille de tournoi ?
- **Correspondance carte** : `ven-139-166` → identifiant catalogue de l'app (fonction `rfrIdToCardId`, à éprouver sur tous les decks récupérés ; taux d'échec à mesurer et afficher).
- Gérer les **decks avec cartes interdites** (`interdites`) : les signaler plutôt que les masquer.

### 6.3 Comment l'afficher ?
Hypothèse de structure (à valider/dessiner avec l'utilisateur) :
- **Colonne gauche — liste** : tournois passés S/A en premier, une ligne = nom, date, zone, joueurs, **vainqueur + légende (portrait)**. Filtres : Majeurs/Tous, zone, période.
- **Colonne droite — détail du tournoi** : bandeau (vainqueur en grand) → « Légendes jouées » (barres) → « Meilleurs placements » → « Decks publiés » avec **COPIER / ♥ MANQUANTES** et **coût des cartes manquantes**.
- **Onglet Métagame (zone)** : barres de légendes + variation vs période précédente + win rate optionnel.
- **Mobile** : même contenu en pile (liste → détail plein écran), lecture seule depuis la couche synchronisée.
- États vides explicites : « pas de decks publiés pour ce tournoi », « lecture requise depuis le PC », « données de X heures ».
- Maquettes : 3 propositions sobres dans le thème validé (cf. mémoire « Mockup style feedback »), à faire **avant** le code.

## 7. Risques

- Format RSC de riftboundfrance non contractuel (pas de CGU consultables : `/cgu` = 404) → parseurs défensifs, `warnings`, conservation de la section précédente en cas d'échec (déjà en place : `keep()` dans `refreshWorld`).
- Biais statistique : decks publiés ≠ champ complet ; win rate Top 200 ≠ win rate global.
- Dépendance à un seul site pour le cœur de la valeur (riftboundfrance) → prévoir un message clair si la source change, et un contact avec les mainteneurs si l'usage grandit.
- Cohérence des noms de légendes entre sources (« Riven, The Exile » vs « Riven ») → utiliser `legendKey`.

## 8. Questions à poser à l'utilisateur avant de coder

1. Dans la liste, que doit-on voir **en un coup d'œil** sur chaque ligne : vainqueur ? légende dominante ? top 3 légendes en pastilles ?
2. Veux-tu que **tous les tournois S/A récents** soient lus en détail automatiquement (plus de requêtes, mais tout est prêt hors-ligne) ou seulement à la demande ?
3. Les **petits tournois OpenRift** (locaux) : les garder (onglet « Tous »), les retirer, ou ne garder que les « competitive » ?
4. Méta par zone : quelle **fenêtre** (récent = 30 j ?) et veux-tu l'**évolution** d'une légende dans le temps ?
5. Dans le détail d'un deck : priorité à **COPIER**, à **♥ MANQUANTES** avec le **coût**, ou à la comparaison avec **ma collection** (« il me manque N cartes ») dès la liste ?
6. Les win rates doivent-ils apparaître **par tournoi** ou seulement dans la vue Méta par zone ?
7. Mobile : même richesse que sur PC, ou une version réduite (vainqueur + légendes + decks) ?

## 9. Méthode proposée pour la session avec Claude Code

1. Lire ce brief, puis `SPEC-sources-monde.md` §§ 2.2-2.4 et 5, et `src/components/jeux/mondeViews.jsx` (`MondeMeta`).
2. Relire le cache `layer.json` et vérifier les chiffres du § 3 (un script Python suffit).
3. Répondre ensemble aux questions du § 8, puis **mettre à jour `SPEC-sources-monde.md`** (modèle de données `monde` v2 si de nouveaux champs sont nécessaires) et `PLAN-jeux-pages.md`.
4. Faire 3 maquettes (liste + détail tournoi, PC et mobile) dans `archive/maquettes/jeux/`, les faire valider.
5. Implémenter : fixtures d'abord → parseurs → agrégation → vue → test installeur TEST. Documenter dans `DEV_NOTES.md`.

## 10. Fichiers concernés

- `electron/contentFetch.cjs` (liste blanche, User-Agent), `electron/content.cjs` (couche `monde`)
- `src/lib/worldSources.js` (parseurs, `refreshWorld`, `refreshWorldEvent`, `refreshWorldDeck`, `rfrCodeToDeck`)
- `src/lib/rscPayload.js`, `src/lib/worldMeta.js` (fusion, agrégation, win rates), `src/lib/worldRegions.js`
- `src/components/jeux/mondeViews.jsx` (`MondeMeta` : liste, détail, deck, COPIER / ♥ MANQUANTES)
- `tests/worldSources.test.mjs`, `tests/worldMeta.test.mjs`, `tests/fixtures/monde/*`

## 11. Décisions (session du 2026-11-30 avec l'utilisateur)

### 11.1 Écarts constatés dans le cache (fetchedAt 2026-11-30T21:43Z)
- 30 tournois rfr (7 S, 23 A, du 2026-10-23 au 2026-11-29), pas 28.
- `events[].top8` est **déjà rempli pour les 30** depuis `/tournois` (rang, joueur, légende, deckSlug) → vainqueur + légende disponibles **sans requête**. `events[].legends` reste vide.
- `details` = 8 rfr + **16 OpenRift à venir (13/12) vides** : lectures à la demande inutiles (ancienne sélection automatique du 1ᵉʳ de la liste) → à purger, ne jamais lire le détail d'un événement futur.
- Dans `details[rfr].decks`, le placement est `placementNum` (et `placement` = « 1st ») ; `legends` n'est **pas trié par nombre** (ordre alphabétique inverse) → trier à l'affichage/agrégation.
- `winRates` EU/AS : `n = 0` → aucun win rate affichable aujourd'hui.
- Ningbo Regional Open : 1 204 decks publiés / 1 280 joueurs → plafonner toute lecture de decklists.
- OpenRift : 16 « competitive », dont 8 passés.

### 11.2 Réponses aux questions du § 8
| # | Question | Décision |
|---|---|---|
| 1 | Ligne de la liste | **Vainqueur (portrait légende + joueur) + top 3 légendes** en pastilles avec % (pastilles seulement si détail lu) |
| 2 | Lecture auto des détails | **Tous les S/A des 30 derniers jours** (≈ 30 req. / 6 h, 300 ms) — remplace `FR_DETAILS = 8` |
| 2b | Decklists lues d'avance | **8 mieux classés publiés** par tournoi S/A, **seulement tournois à partir du 2026-11-01** ; cache 7 j ; le reste à la demande |
| 3 | Petits tournois OpenRift | **Seulement les « competitive » passés avec résultats** ; locaux retirés de la vue ; OpenRift reste source des win rates / champ complet |
| 4 | Méta par zone | **Fenêtre 30 j + variation** vs 30 j précédents (instantané hebdo conservé dans la couche) |
| 5 | Action deck | **« Il me manque N cartes » + coût dès la liste des decks** ; COPIER et ♥ MANQUANTES dans le détail |
| 6 | Win rates | **Vue Méta par zone uniquement** (pas par tournoi : `record` null chez rfr) |
| 7 | Mobile | **Même contenu, en pile** (liste → détail plein écran), lecture seule ; deck non lu → « lecture depuis le PC » |

Prochaine étape (§ 9.4) : 3 maquettes sobres (liste + détail tournoi, PC et mobile) dans `archive/maquettes/jeux/`, à valider avant le code.

### 11.3 Maquette retenue (2026-11-30)
`archive/maquettes/jeux/tournois-monde.html` → **proposition 01 « Tableau de résultats »** (liste à gauche, détail à droite).
Ajout demandé : dans « Decks publiés », une colonne **Prix** (prix du **deck complet** au marché, cache des prix) **avant** « Ma collection » (il manque N · coût). Joueur et légende fusionnés dans une cellule. Le bandeau vainqueur affiche aussi « Deck complet X € ». Mobile : prix à côté du joueur.
Conséquence données : le prix du deck complet demande la decklist → seulement pour les decks préchargés (8 meilleurs, tournois ≥ 2026-11-01), « — » sinon.

### 11.4 Points d'implémentation tranchés (2026-11-30)
Plan complet : `PLAN-tournois-monde.md`. Réponses : carte possédée dans une autre impression = **possédée** (comptage par oracle) ; « deck complet » **inclut le side** ; prix = référence de l'utilisateur, **non foil** ; premier rafraîchissement ≈ 1 min 30 (200 decklists) **accepté**.
