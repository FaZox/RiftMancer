# PLAN d'implémentation — Tournois du monde (Jeux › Méta › Monde)

> **Statut** : prêt à coder, **rien n'est implémenté** (2026-11-30).
> **Sources de vérité** : décisions `BRIEF-tournois-monde.md` § 11 · maquette retenue `jeux/tournois-monde.html` proposition **01 « Tableau de résultats »** (+ colonne **Prix**) · contrats réseau `SPEC-sources-monde.md` · règles projet `.vibe/INIT.md`.
> **Pour l'implémenteur** : suivre les lots du § 9 dans l'ordre. Chaque lot se termine par `npm test` vert. Après le dernier lot et un build OK : `npm run desktop:exe:test:install` (jamais la prod). Les points du § 11 sont **tranchés** (réponses de l'utilisateur, 2026-11-30).

---

## 0. Résumé en 10 lignes

1. **Liste** : uniquement les tournois **passés avec résultats** : S/A riftboundfrance + « competitive » OpenRift terminés. Chaque ligne montre le **vainqueur** (portrait + joueur + légende) et le **top 3 légendes** en pastilles avec %.
2. **Lecture auto** : détail de **tous les S/A des 30 derniers jours** (au lieu des 8 derniers) + détail des « competitive » OpenRift terminés (corrige le bug `premier`, § 1.2).
3. **Decklists préchargées** : les **8 mieux classés publiés** de chaque S/A daté **≥ 2026-11-01** (et dans la fenêtre de 30 j), une seule fois (pas de relecture d'une decklist en cache).
4. **Détail** : bandeau vainqueur → « Légendes jouées » (barres + repère doré = part dans la méta de la zone sur 30 j) → « Decks publiés » : Rang · Joueur·légende · **Prix (deck complet)** · **Ma collection (il manque N · coût)** · Ouvrir.
5. **Deck ouvert** : liste des cartes, manquantes en rose, **COPIER** / **♥ MANQUANTES**.
6. **Métagame (onglet)** : parts par légende sur **30 j** + **variation** vs 30 j précédents + win rate **indicatif** (interrupteur, seuils existants).
7. **Win rates** : uniquement dans Métagame, jamais par tournoi.
8. **Mobile** : même contenu, en pile (liste → détail plein écran → deck), lecture seule ; un deck non lu affiche « lecture depuis le PC ».
9. **Prix** et **manque** : calculés **dans l'app** (prix du cache `prices.js` + collection), jamais stockés dans la couche, parce que la collection diffère d'un appareil à l'autre.
10. **Couche `monde`** : reste au **schema 2**, champs **ajoutés** (`byZonePrev`, `history`, `window`), validés dans `electron/content.cjs`.

---

## 1. État actuel (vérifié dans le code le 2026-11-30)

### 1.1 Où est quoi

| Rôle | Fichier | Éléments |
|---|---|---|
| Lecture réseau + installation de la couche | `src/lib/worldSources.js` (1 122 l.) | `FR_DETAILS = 8` (l. 61), `ORT_DETAILS = 3` (l. 58), `DECK_CACHE_MS` (l. 64), `readAll` (l. 804, 2 lectures en parallèle, 300 ms par hôte), `refreshWorld` (l. 841), `refreshWorldEvent` (l. 1020), `refreshWorldDeck` (l. 1089), `parseFrTournaments` (l. 485), `parseFrTournament` (l. 514), `parseFrDeck` (l. 543, `priceTotal`), `parseOrEvents` (l. 627), `parseOrEvent` (l. 657), `rfrCodeToDeck` (l. 746) |
| Fusion / agrégation / win rates | `src/lib/worldMeta.js` (229 l.) | `mergeEvents` (l. 39), `aggregateByZone` (l. 106), `winRateOf` (l. 159), `winRatesByZone` (l. 173), `mondeRows` (l. 201), `legendKey`, `normSlug` |
| Zones | `src/lib/worldRegions.js` | `countryToZone`, `ZONES` |
| Vue | `src/components/jeux/mondeViews.jsx` (400 l.) | `MondeRefresh`, `copyWorldDeck`, `worldMissingToWishes`, `MondeMeta` (l. 150 : liste + onglets Métagame/Tournoi + deck) |
| Hôtes de la vue | PC `src/desktop/pages/jeux/MetaPage.jsx` l. 41 · téléphone `src/components/jeux/MetaTab.jsx` l. 28 | `<MondeMeta org wishlist notify owned={meta.owned} prices={meta.prices} />` |
| Collection / prix pour la vue | `src/components/jeux/metaViews.jsx` `useMeta` (l. 22) | `owned = ownedByCard(scannedCards)` (`src/lib/friendLists.js` l. 38, **par id exact**), `prices` |
| Prix | `src/lib/prices.js` | `unitPrice(prices, cardId, foil, ref)`, `priceRef()`, `euro(v)` |
| Styles | `src/styles/arena-pages.css` l. 201-210 | `.wm-list`, `.wmev`, `.wm-detail`, `.wmrow`… |
| Validation couche | `electron/content.cjs` l. 93-131 | `schema ∈ {1,2}`, `events ≤ 1500`, `details/byZone/winRates/decks` objets |
| Liste blanche | `electron/contentFetch.cjs` l. 42-50 | `/tournois/<slug>`, `/decks/deck-<…>`, OpenRift `/meta/events(/<slug>)` |
| Tests | `tests/worldSources.test.mjs` (640 l.), `tests/worldMeta.test.mjs` (155 l.), fixtures `tests/fixtures/monde/*` ; liste des fichiers : `scripts/run-tests.mjs` `TEST_FILES` | |
| Traductions | `src/i18n/en.js` (clé = texte FR ; `tests/i18n.test.mjs` échoue s'il manque une clé) | |

### 1.2 Défauts constatés à corriger (cache du 2026-11-30 21:43Z + fixtures)

| # | Défaut | Preuve | Correctif (lot) |
|---|---|---|---|
| D1 | **Aucun détail OpenRift n'est jamais lu automatiquement** : `refreshWorld` filtre `e.tier === 'premier'` (l. 889), mais l'API renvoie `tier ∈ {'local','competitive'}` et `status ∈ {'upcoming','complete'}` (fixture `ort-event-budapest` : `competitive/complete`). D'où `winRates.EU.n = 0` et `winRates.AS.n = 0`. | cache + fixtures | `tier === 'competitive' && status === 'complete' && eventDate ≤ aujourd'hui` (lot 2) |
| D2 | **16 détails OpenRift d'événements futurs (13/12) vides** dans `details` : ce sont des lectures à la demande de l'ancienne sélection automatique. | cache `details` | `refreshWorldEvent` refuse un événement futur ; purge à chaque `refreshWorld` (lot 2) |
| D3 | `details[rfr].legends` n'est **pas trié** (ordre de `legendCounts` = alphabétique inverse). La vue trie, mais pas `aggregateByZone`. | cache | Trier au moment de l'écriture (lot 2) et dans les fonctions pures (lot 3) |
| D4 | Les **slugs de deck du `top8` de la liste** ne sont pas tous des slugs `deck-…` (ex. Chengdu : `s5-chengdu-city-challenge-2026-11-29-1st-your-lillia`). La liste blanche n'accepte que `deck-[a-z0-9-]{5,120}`. | cache `events[].top8` | Précharger **uniquement** depuis `details[].decks[].slug` (toujours `deck-…`) ; un slug `top8` sans préfixe `deck-` n'est jamais lu (lot 2) |
| D5 | `byZone` agrège **toutes les dates** (aucune fenêtre) ; pas de période précédente, donc pas de variation possible. | `aggregateByZone` | Paramètres `from`/`to` (lot 3) |
| D6 | Le placement est dans `placementNum` (`placement` = « 1st »). La vue actuelle l'utilise déjà ; à garder. | cache | — |
| D7 | `events[].legends` est vide pour les tournois rfr ; la légende du vainqueur est dans `events[].top8` (rang 1) pour les 30. | cache | Pastilles lues depuis `details` (lot 3) |

---

## 2. Décisions (rappel, à ne pas rediscuter)

| Sujet | Décision |
|---|---|
| Ligne de liste | Vainqueur + top 3 légendes (pastilles **seulement si le détail est lu**) |
| Détails lus automatiquement | Tous les S/A rfr des **30 derniers jours** |
| Decklists préchargées | **8 mieux classés publiés** par S/A daté **≥ 2026-11-01** et dans les 30 j |
| OpenRift | Seulement « competitive » **terminés** (passés) avec résultats ; locaux retirés de la vue (la bascule « Tous » disparaît, § 6.2) |
| Méta par zone | 30 j + variation vs 30 j précédents |
| Action deck | « Il me manque N cartes » + coût **dès la liste** |
| Colonne Prix | Prix du **deck complet** (au prix du marché), **avant** « Ma collection » |
| Win rates | Vue Métagame seulement |
| Mobile | Même contenu, en pile |
| Maquette | Proposition 01 « Tableau de résultats » |

---

## 3. Modèle de données — couche `monde` (schema **2**, champs ajoutés)

On **reste au schema 2** : un téléphone d'une version antérieure refuserait un schema 3 au sync (`content.cjs` l. 98). Tous les nouveaux champs sont **optionnels** ; un lecteur qui ne les connaît pas les ignore.

```jsonc
{
  "schema": 2,
  "fetchedAt": "2026-12-01T08:00:00.000Z",
  "meta": {
    "window": { "days": 30, "from": "2026-11-01", "to": "2026-12-01" },        // NOUVEAU — fenêtre utilisée pour byZone
    "events":  [ /* inchangé : mergeEvents */ ],
    "details": {
      "rfr:riftbound-showdown-budapest-2026-11-28": {
        "src": "rfr", "zone": "EU", "name": "…", "date": "2026-11-28",
        "totalCount": 67, "filteredCount": 67,
        "legends": [ { "name": "Nasus, Curator of the Sands", "count": 30, "sample": "decks" } ],   // TRIÉ par count décroissant (D3)
        "decks":   [ { "slug": "deck-ornn-…-369328", "legendName": "…", "playerName": "PoW Kapi",
                       "placement": "1st", "placementNum": 1, "record": null, "interdites": [] } ],
        "top8":    [ /* inchangé */ ],
        "fieldLegends": [ { "name": "…", "count": 61, "sample": "field" } ],   // NOUVEAU, optionnel : champ complet OpenRift du même tournoi s'il est fusionné (§ 4.5)
        "fieldTotal": 545                                                     // NOUVEAU, optionnel
      }
    },
    "byZone":     { "EU": { "n": 912, "legends": [ { "name": "…", "count": 136, "share": 0.149, "sample": "field" } ] } },  // 30 derniers jours
    "byZonePrev": { "EU": { "n": 870, "legends": [ … ] } },                    // NOUVEAU — 30 j précédents (jours −60 à −31)
    "history": [                                                              // NOUVEAU — 1 instantané par semaine ISO, 26 max
      { "week": "2026-W48", "at": "2026-11-30", "zones": { "EU": { "n": 912, "shares": { "riven the exile": 0.149 } } } }
    ],
    "winRates": { /* inchangé */ },
    "decks": {
      "deck-ornn-fire-below-the-mountain-369328": {
        /* inchangé : title, legendName, playerName, tournamentContext, code, cards, priceTotal, slug, fetchedAt */
        "event": "rfr:riftbound-showdown-budapest-2026-11-28",                // NOUVEAU — pour la purge (§ 4.4)
        "preloaded": true                                                     // NOUVEAU — lu par le préchargement (vs au clic)
      }
    }
  }
}
```

Règles :
- **Rien de propre à l'utilisateur** dans la couche (ni manque, ni coût, ni prix calculé) : elle est la même pour tous les appareils.
- `history[].zones[z].shares` est indexé par `legendKey(name)`, arrondi à 4 décimales, et ne garde que les légendes avec `share ≥ 0,005`. Taille estimée : 26 semaines × 6 zones × ~40 légendes ≈ 60 Ko.
- Tailles estimées : ~25 tournois × 8 decks = 200 decklists × ~5 Ko = **≈ 1 Mo** (acceptable : la couche est servie au téléphone par le sync, pas par Internet).

---

## 4. Lecture réseau — `src/lib/worldSources.js` (PC uniquement)

### 4.1 Constantes (remplacent / complètent l. 56-64)

```js
export const ORT_LIST_PAGES = 8;                 // inchangé
export const ORT_DETAIL_TIER = 'competitive';    // NOUVEAU (corrige D1)
export const ORT_DETAILS = 3;                    // inchangé : 3 « competitive » terminés les plus récents
export const FR_DETAIL_DAYS = 30;                // NOUVEAU — remplace FR_DETAILS = 8 (le garder exporté = 30 pour les tests existants ? non : le supprimer et adapter le test)
export const FR_DETAIL_MAX = 40;                 // NOUVEAU — garde-fou si la liste explose
export const DECK_PRELOAD_TOP = 8;               // NOUVEAU
export const DECK_PRELOAD_FROM = '2026-11-01';   // NOUVEAU — décision utilisateur
export const DECK_PRELOAD_MAX = 200;             // NOUVEAU — plafond de lectures de decklists par rafraîchissement
export const META_WINDOW_DAYS = 30;              // NOUVEAU
export const HISTORY_WEEKS = 26;                 // NOUVEAU
export const DETAIL_KEEP_DAYS = 120;             // NOUVEAU — purge des détails plus vieux
export const DECK_KEEP_DAYS = 60;                // NOUVEAU — purge des decklists d'événements plus vieux
```

### 4.2 Nouveau déroulé de `refreshWorld(api, { force, now, onProgress })`

Signature et retour inchangés ; le retour gagne `decks: <n lus>` et `progress` gagne la phase `'decks'`.

```
1. Listes (inchangé) : 15 URL via readAll, phase 'listes'.
2. Parse (inchangé) : atlList, rfrList, frMeta, ortEvents, news, rules ; events = mergeEvents(...).
3. today = isoDay(now) ; from30 = isoDay(now − 30 j).
4. Détails à lire :
   a. rfrTop  = rfrList.filter(e => /^[SA]$/.test(e.tier) && e.date && e.date <= today && e.date >= from30)
                       .slice(0, FR_DETAIL_MAX)
   b. ortTop  = ortEvents.filter(e => e.tier === ORT_DETAIL_TIER && e.status === 'complete'
                                     && e.eventDate && e.eventDate <= today)
                         .slice(0, ORT_DETAILS)
   c. readAll(api, [...rfrTop.map(frTournamentUrl), ...ortTop.map(ortEventUrl)], phase 'details')
5. details = purgeDetails(prevMeta.details, events, now)             // § 4.4
   pour chaque rfrTop lu → details[id] = { …comme aujourd'hui…, legends: trié desc (D3) }
   pour chaque ortTop lu → details[id] = { …comme aujourd'hui… }
6. Champ complet joint (§ 4.5) : pour chaque détail rfr dont l'événement fusionné a aussi src 'ort'
   et un détail ort lu → details[rfrId].fieldLegends / fieldTotal.
7. Decklists à précharger (§ 4.3) → readAll(api, urls, phase 'decks') → parseFrDeck → decks[slug].
8. byZone     = aggregateByZone({ events, tranches, details, from: from30, to: today })
   byZonePrev = aggregateByZone({ events, tranches, details, from: from60, to: from30 − 1 j })
   winRates   = winRatesByZone(details)   (inchangé ; se remplit enfin grâce à D1)
   history    = pushHistory(prevMeta.history, byZone, now)            // § 5.2
9. install('monde', { …, data: { schema: 2, meta: { window, events, details, byZone, byZonePrev, history, winRates, decks } … } })
```

Points précis :
- **Ordre des phases** : listes → détails → decks. La progression `MondeRefresh` affiche « Decklists… 12/96 » pour la phase `'decks'` (nouvelle chaîne, § 6.6).
- **Un échec de decklist** n'arrête rien : `warnings.push('rfr.deck:<slug>: format changé ou source muette')`, et la decklist reste absente (UI : « liste non lue »).
- **Refus 403/429** sur une phase : `readAll` met `null`. Si **toutes** les lectures d'une phase échouent, on arrête les phases suivantes (pas de rafale contre un site qui refuse) et on ajoute `warnings.push('<phase>: lectures refusées, arrêt')`.
- La cadence de 6 h (`MIN_REFRESH_MS`) et `force` restent inchangés.

### 4.3 Sélection des decklists à précharger — fonction pure exportée

```js
/**
 * Decklists rfr à lire d'avance : les DECK_PRELOAD_TOP mieux classées publiées de chaque
 * détail rfr S/A daté ≥ DECK_PRELOAD_FROM et dans la fenêtre, absentes du cache.
 * Tri : tournoi le plus récent d'abord, puis rang. Plafond DECK_PRELOAD_MAX.
 * @returns [{ slug, eventId }]
 */
export function decksToPreload(details, events, cachedDecks, { today, from, max = DECK_PRELOAD_MAX } = {})
```
Règles :
- Source des slugs : `details[id].decks[]` **uniquement** (D4), `slug` qui passe `/^deck-[a-z0-9-]{5,120}$/`.
- Rang : `placementNum` croissant, `null` en dernier ; à rang égal, l'ordre de la page.
- Un slug déjà dans `cachedDecks` est **ignoré quel que soit son âge** (une decklist publiée ne change pas). Le TTL de 7 j de `refreshWorldDeck` reste pour le clic « Relire ».
- Coût réseau, premier passage : ≈ 25 tournois × 8 = 200 lectures ≈ 200 × 0,3 s / 2 en parallèle ≈ **1 min 30** (affichée). Passages suivants : 8 × nouveaux tournois seulement.

### 4.4 Purge — fonction pure exportée

```js
/** Détails conservés : événements passés (date ≤ today), datés de moins de DETAIL_KEEP_DAYS. Corrige D2. */
export function purgeDetails(details, events, now)
/** Decklists conservées : celles d'un événement de moins de DECK_KEEP_DAYS, ou lues au clic depuis moins de DECK_CACHE_MS. */
export function purgeDecks(decks, details, now)
```
- Un détail **sans date** est gardé seulement s'il a un événement fusionné daté et passé.
- Un détail d'un événement **futur** est supprimé (les 16 `ort:…-12-13` du cache actuel partent au premier rafraîchissement).

### 4.5 Champ complet OpenRift joint au tournoi rfr (optionnel, sans requête en plus)

Quand `mergeEvents` a fusionné un événement rfr avec un événement OpenRift (`src` contient `'rfr'` et `'ort'`) **et** qu'un détail `ort:<slug>` existe avec `legends` (field), on copie `legends` → `details['rfr:…'].fieldLegends` et `players`/`withLists` → `fieldTotal`. La vue affiche alors « sur le champ complet (545 joueurs) » au lieu de « sur 67 decks publiés » (§ 6.4). Sans correspondance, rien ne change.

### 4.6 `refreshWorldEvent(slug)` (lecture à la demande, PC)

- **Refuser** si l'événement fusionné a `date > today` → `{ ok: false, reason: 'future', message: tx('Ce tournoi n’a pas encore eu lieu.') }` (D2).
- Après la lecture rfr : trier `legends` (D3). Puis, si le tournoi est daté ≥ `DECK_PRELOAD_FROM`, précharger ses 8 decklists (même code que § 4.3, `max = 8`).
- La vue ne l'appelle **plus automatiquement** à la sélection (§ 6.3) : seulement par le bouton « Lire ce tournoi ».

### 4.7 `refreshWorldDeck(slug)`

Inchangé, sauf : écrire `event` (id du détail qui référence ce slug, s'il existe) et `preloaded: false`.

---

## 5. Calculs purs

### 5.1 `src/lib/worldMeta.js`

1. `aggregateByZone({ events, tranches, details, from, to })` :
   - `from`/`to` optionnels (`'YYYY-MM-DD'`). S'ils sont fournis, une tranche rfr `/meta` n'est comptée que si son tournoi joint (`evByName`) a une `date` dans `[from, to]` ; un détail n'est compté que si `d.date` est dans `[from, to]`. Une tranche **sans tournoi joint** est **exclue** quand une fenêtre est demandée (aujourd'hui elle va en `OTHER`, ce qui fausse « Tous »).
   - **Double comptage** à éviter : un même tournoi présent dans `tranches` (champ complet) **et** dans `details` (decks publiés) n'est compté qu'une fois, en priorité au **champ complet**. Clé de déduplication : `normTournamentName(name)|date`.
   - Sans `from`/`to` : comportement actuel (les tests existants restent verts).
2. **Nouvelle** fonction :
```js
/**
 * Variation de part par légende entre deux périodes d'une zone.
 * → Map<legendKey, { share, prevShare, delta }> ; delta en points (0,021 = +2,1 pts).
 * delta = null si prev.n < 50 (échantillon trop faible) ou si la légende était absente.
 */
export function zoneVariation(cur, prev)
```
3. `mondeRows(byZone, winRates, zone, atlMetagame, byZonePrev?)` : ajouter `delta` (depuis `zoneVariation`) à chaque ligne. Le paramètre est optionnel, donc l'appel actuel reste valide.
4. **Nouvelle** fonction `pushHistory(history = [], byZone, now)` : remplace l'entrée de la semaine ISO courante (`week: 'YYYY-Www'`) ou en ajoute une, garde les `HISTORY_WEEKS` dernières, trie par semaine. Elle sert de repli quand une source ne remonte plus 60 jours en arrière (alors `byZonePrev` = l'instantané d'il y a 4 semaines). Elle sert aussi plus tard pour une courbe (non demandée maintenant).

### 5.2 Nouveau module `src/lib/worldTournaments.js` (pur, testé, PC et téléphone)

Aucune dépendance React. Imports permis : `worldMeta.js` (`legendKey`, `normSlug`), `worldSources.js` (`rfrCodeToDeck`), `prices.js` (`unitPrice`).

```js
/** Tiers montrés dans la liste, dans cet ordre de priorité. */
export const LIST_TIERS = { S: 0, A: 1, competitive: 2 };

/**
 * Lignes de la liste Tournois.
 * Garde : date ≤ today ; tier ∈ LIST_TIERS ; zone filtrée ; « avec résultats » =
 * vainqueur connu (winnerOf ≠ null) OU détail avec ≥ 1 légende.
 * Tri : date desc, puis tier (S, A, competitive), puis joueurs desc.
 * @returns [{ event, detail, winner, legends3, published, players, hasDetail }]
 */
export function tournamentRows(events, details, { today, zone = 'ALL', days = null } = {})

/** Vainqueur : details.decks placementNum 1 → sinon event.top8 rank 1 → sinon null.
 *  → { player, legend, deckSlug|null } ; deckSlug seulement s'il commence par « deck- » (D4). */
export function winnerOf(event, detail)

/**
 * Parts de légendes d'un tournoi, triées desc.
 * Base = detail.fieldLegends si présent (sample 'field', total fieldTotal),
 * sinon detail.legends (sample 'decks', total = Σ counts).
 * → { sample: 'field'|'decks', total, legends: [{ name, count, share }] }
 */
export function eventLegendShares(detail)

/**
 * Meilleurs decks publiés (n = 8) : detail.decks triés par placementNum (null en dernier),
 * repli sur event.top8 si pas de détail. → [{ rank, player, legend, slug|null }]
 */
export function topDecks(event, detail, n = 8)

/**
 * Résumé d'une decklist face à la collection.
 * deck = entrée meta.decks (code rfr) ; owned = Map<cardId, n> ; prices = cache prices.js ;
 * getCard = getMatcher().getCardData ; opts.includeSide = true (défaut).
 * Périmètre « deck complet » : légende + champion + main + runes + champs de bataille + side
 * (décision § 11 Q2 ; includeSide:false reste possible pour un usage futur).
 * → {
 *     cards: [{ cardId, quantity, zone, owned, missing, unit }],
 *     total,            // nb de cartes
 *     price,            // Σ quantity × unit (cartes avec prix)
 *     unpriced,         // nb de cartes sans prix (unit null)
 *     unknown,          // nb d'entrées du code non reconnues (rfrIdToCardId null)
 *     missing,          // Σ max(0, quantity − owned)
 *     missingCost,      // Σ missing × unit
 *     complete          // missing === 0 && unknown === 0
 *   }
 * Prix unitaire : unitPrice(prices, cardId, false, priceRef()) (non foil, référence de prix de l'utilisateur).
 */
export function deckCollectionSummary(deck, owned, prices, getCard, opts = {})
```

Règles d'affichage dérivées (pour la vue, § 6) :
- `price` : si `unpriced > 0`, afficher `≈ 86,40 €` avec l'infobulle « {n} cartes sans prix ». Si aucune carte n'a de prix, afficher `—`.
- `missing` : si `unknown > 0`, afficher « il manque **≥ N** » avec l'infobulle « {n} cartes non reconnues dans le catalogue ».
- Le prix **riftboundfrance** (`deck.priceTotal`) n'est **pas** utilisé pour la colonne (même référence de prix que le reste de l'app). Il reste affiché dans le deck ouvert, avec sa source : « Prix Riftbound France : 84,10 € ».

### 5.3 Collection : compter par carte, toutes impressions confondues (décidé, § 11 Q1)

`ownedByCard` compte **par id exact**. Un joueur qui possède `ven-192-166` (illustration alternative de Nasus) se verrait « manquer » `ven-145-166`. **Décision** : compter par **oracle** pour « il manque », c'est-à-dire toutes les impressions de la même carte (helper `groupKey()` de `src/lib/cardsBrowser.js`, regroupement par `oracle` comme les variantes, `src/lib/prints.js`). Implémentation : nouvelle fonction pure `ownedByOracle(stacks)` → `Map<groupKey, n>` (dans `friendLists.js`, à côté de `ownedByCard`, avec son test) ; `deckCollectionSummary` reçoit `ownedOf(cardId)` = `ownedByOracle.get(groupKey(getCard(cardId))) || 0`. « ♥ MANQUANTES » ajoute l'**impression de la liste** (id du code rfr) avec la quantité manquante calculée par oracle ; `worldMissingToWishes` est adapté de la même façon (sinon la liste et le bouton ne seraient pas d'accord).

---

## 6. Vue

### 6.1 Découpage des fichiers

| Fichier | Contenu |
|---|---|
| `src/components/jeux/mondeViews.jsx` | Garde `MondeRefresh` (+ phase `'decks'`), `copyWorldDeck`, `worldMissingToWishes`, réglage win rates. `MondeMeta` devient une **coquille** : sous-onglets `Tournois` / `Métagame` + état vide. |
| `src/components/jeux/mondeTournois.jsx` **(nouveau)** | `MondeTournois({ layout, org, wishlist, notify, owned, prices })` : liste, détail, deck ouvert. |
| `src/components/jeux/mondeMetagame.jsx` **(nouveau)** | `MondeMetagame({ layout })` : zones, barres, variation, win rates (extrait de l'actuel `sub === 'meta'`). |
| `src/styles/arena-pages.css` | Nouvelles classes `wt-*` (§ 6.7). Les classes `wm-*` restent pour Métagame. |
| `src/desktop/pages/jeux/MetaPage.jsx` | `<MondeMeta layout="pc" …/>` |
| `src/components/jeux/MetaTab.jsx` | `<MondeMeta layout="mobile" …/>` |
| `src/i18n/en.js` | Toutes les nouvelles chaînes (§ 6.6). |

`legendIdByName` (actuellement dans `mondeViews.jsx` l. 102) est déplacé dans `bits.jsx` (ou `worldTournaments.js` avec `getCards` en paramètre) pour être partagé. Il est mémoïsé par nom (cache `Map`), parce qu'il parcourt tout le catalogue à chaque appel.

### 6.2 Barre de sous-onglets (PC et téléphone)

`Mon Cercle | Monde` (existant) › `Tournois | Métagame` (nouveau, `Tabs` de `bits.jsx`). Onglet par défaut : **Tournois**. À droite : « Sources **Riftbound France** · OpenRift · RiftAtlas », « Lu le 30 nov., 22:43 », bouton **Actualiser** (PC). La bascule « Majeurs / Tous » est **supprimée** (décision : pas de locaux).

### 6.3 PC — colonne gauche « liste » (400 px)

Grille `.wt-pc { display:grid; grid-template-columns: 400px minmax(0,1fr) }`.

- **Filtres** (`.wt-filters`) : zone `Toutes zones | Europe | Asie | États-Unis | Océanie` (n'afficher une zone que si elle a ≥ 1 tournoi listé), période `30 j ▾` (30 / 60 / 90 j ; défaut 30 ; mémorisé dans `uiPrefs` clé `rf_monde_days`).
- **Ligne** (`.wt-row`, bouton, sélection `.on`) — grille `44px 1fr` :
  - portrait `Pp` md de la **légende du vainqueur** (`legendIdByName(winner.legend)`) ; sans portrait : initiale ;
  - L1 : pastille de tier (S doré, A gris, « OR » pour OpenRift competitive) + nom (ellipse) ;
  - L2 : `28 nov. · HU · 545 joueurs` (+ ` · OpenRift` si src ort seul) ;
  - L3 : `🏆 PoW Kapi · Ornn` (prénom de la légende = avant la virgule) ;
  - L4 : **3 pastilles** `[portrait] Nasus 45%`, depuis `eventLegendShares(detail).legends.slice(0,3)`, % arrondi à l'entier. **Seulement si le détail est lu** ; sinon rien (pas de placeholder).
- **Sélection initiale** : le premier tournoi de la liste. **Pas de lecture réseau automatique** à la sélection (D2).
- Liste vide : « Aucun tournoi avec résultats pour ce filtre. »

### 6.4 PC — colonne droite « détail »

Grille `grid-template-rows: auto minmax(0,1fr)`.

**Bandeau** (`.wt-banner`) : fond = illustration de la légende du vainqueur (`artOf(id)`, `100% 20% / 60% auto`) sous un dégradé carbone, barres inclinées cyan/rose à droite (comme `.a-hero:after`).
- Portrait `Pp lg` (120×156) ;
- étiquette **VAINQUEUR** (dorée) + tier ;
- titre en majuscules (Barlow Condensed italique 42 px) ;
- contexte : `28 nov. 2026 · Europe (HU) · 545 joueurs · set Radiance` + lien source `riftboundfrance ↗` (ouverture externe existante) ;
- `PoW Kapi — Ornn` (joueur en doré) ;
- actions : **Voir le deck** (ouvre § 6.5), **Copier dans Decks** (`copyWorldDeck`, désactivé si la decklist n'est pas lue), puis `Deck complet 86,40 € · ✓ complet` ou `Deck complet 112,90 € · il manque 3 · 4,20 €`.
- Si le vainqueur n'a pas de decklist en cache : « Liste non lue » + (PC) bouton **Lire la liste** (`refreshWorldDeck`).
- Si le détail du tournoi n'est pas lu (ancien tournoi) : bandeau avec le vainqueur de `top8`, puis à la place des cartes : « Détail non lu. » + (PC) **Lire ce tournoi** (`refreshWorldEvent`) ; (téléphone) « Lecture depuis le PC ».

**Corps** (`.wt-body { grid-template-columns: 270px minmax(0,1fr); gap:14px }`) :

1. **Carte « Légendes jouées » — top 5** (`.wt-legends`) :
   - par légende : portrait 30×40, nom court, « 30 decks » (ou « 61 joueurs » si sample field), barre inclinée = part (la barre de la légende du vainqueur est en cyan, les autres en gris `#4a5160`), **repère doré** = part de la même légende dans `byZone[event.zone]` (fenêtre 30 j), % à droite ;
   - échelle : 100 % de largeur de barre = 50 % de part (au-delà, barre pleine) ;
   - note sous la carte : « Parts calculées sur les **67 decks publiés** (sur 545 joueurs, 12 %) — les mieux classés sont sur-représentés. ▮ = part dans la méta {zone} sur 30 j. » ; avec `fieldLegends` : « Parts sur le **champ complet** (545 joueurs, OpenRift). ».
2. **Carte « Decks publiés » — 8 meilleurs placements · {n} au total** (`.wt-decks`) :
   - en-tête de colonnes : `RANG | (portrait) | JOUEUR · LÉGENDE | PRIX | MA COLLECTION | (action)` ;
   - grille de ligne `.wt-dk { grid-template-columns: 40px 30px minmax(0,1fr) 88px 150px 70px }` ;
   - **Rang** : `1er` (doré), `6e`, `17e`… (exposant) depuis `placementNum` ; `—` si inconnu ;
   - **Joueur · légende** : joueur en gras sur la 1ʳᵉ ligne, nom complet de la légende en gris 11,5 px sur la 2ᵉ (ellipse) ;
   - **Prix** : `86,40 €` (mono, aligné à droite) + sous-ligne « deck complet » ; `≈` / `—` selon § 5.2 ;
   - **Ma collection** : `✓ complet` (vert `#3ddc97`) | `il manque **3** · **4,20 €**` (rose) | `liste non lue` (gris italique) ;
   - **Ouvrir** : bouton fantôme ; ouvre le deck (§ 6.5) ; si non lu → PC : lecture puis ouverture ; téléphone : panneau « lecture depuis le PC » ;
   - tri par défaut : rang croissant ; menu `tri : rang ▾ | prix | il me manque` (local, non mémorisé) ;
   - sous la table : « « Prix » = deck complet au prix du marché ({référence de prix}) ; « Ma collection » compare chaque liste à ta collection. Les {n} autres decks : **lire à la demande** (PC). ».
   - « Lire à la demande » : au clic sur un deck hors top 8 → la table montre au besoin **tous** les decks publiés (pagination par 40, comme aujourd'hui), chacun avec « liste non lue » tant qu'il n'est pas lu.

### 6.5 Deck ouvert (PC : remplace le corps sous le bandeau ; téléphone : écran plein)

- En-tête : `‹ Retour au tournoi`, portrait `lg`, étiquette `1er · Budapest`, joueur, légende, set, « aucune carte interdite » ou « ⚠ {n} cartes interdites : … » en rose (depuis `detail.decks[].interdites`, **affiché, jamais masqué**).
- Résumé (`.wt-sum`, 3 cases) : `40 cartes` · `3 manquantes` · `4,20 € à compléter` ; et une ligne `Prix du deck complet : 112,90 €` (+ `Prix Riftbound France : 109,80 €` si `priceTotal`).
- Liste : 2 colonnes par section (Légende/Champion, Main, Runes, Champs de bataille, Side — le side **compte** dans le prix et le manque), `qté nom`, en **rose avec `−n`** si manquante ; clic sur une carte → fiche carte (`useReliquary` sur PC, en passant `byCard={wishlist.byCard}` : piège connu CLAUDE.md).
- Actions : **Copier dans Decks** (`copyWorldDeck`) · **♥ {n} manquantes** (`worldMissingToWishes`, désactivé si 0).
- Pied : « Source **Riftbound France** · lu le {date} ».

### 6.6 Chaînes nouvelles (FR = clé ; ajouter l'anglais dans `src/i18n/en.js`)

`Tournois`, `Métagame`, `Toutes zones`, `{n} j`, `Vainqueur`, `Voir le deck`, `Copier dans Decks`, `Deck complet`, `Lire la liste`, `Lire ce tournoi`, `Détail non lu.`, `Lecture depuis le PC`, `Légendes jouées`, `top {n}`, `{n} decks`, `{n} joueurs`, `Parts calculées sur les {n} decks publiés (sur {p} joueurs, {pct} %) — les mieux classés sont sur-représentés.`, `Parts sur le champ complet ({p} joueurs, OpenRift).`, `= part dans la méta {zone} sur {d} j.`, `Decks publiés`, `{n} meilleurs placements · {t} au total`, `Rang`, `Joueur · légende`, `Prix`, `Ma collection`, `deck complet`, `✓ complet`, `il manque {n} · {cost}`, `il manque ≥ {n} · {cost}`, `liste non lue`, `{n} cartes sans prix`, `{n} cartes non reconnues dans le catalogue`, `Ouvrir`, `tri : rang`, `tri : prix`, `tri : il me manque`, `« Prix » = deck complet au prix du marché ({ref}) ; « Ma collection » compare chaque liste à ta collection.`, `Les {n} autres decks : lire à la demande (PC).`, `Retour au tournoi`, `aucune carte interdite`, `{n} cartes interdites : {list}`, `{n} cartes`, `{n} manquantes`, `{cost} à compléter`, `Prix du deck complet : {cost}`, `Prix Riftbound France : {cost}`, `♥ {n} manquantes`, `Decklists…`, `Ce tournoi n’a pas encore eu lieu.`, `Aucun tournoi avec résultats pour ce filtre.`, `Variation sur 30 j`, `Échantillon trop faible pour la variation.`.

### 6.7 CSS (`src/styles/arena-pages.css`, scope `[data-universe="jeux"]`)

Reprendre **tel quel** le CSS de la maquette (`jeux/tournois-monde.html`, sections « PROPOSITION 1 » et « Téléphone ») en préfixant `wt-` :
`.row→.wt-row`, `.banner→.wt-banner`, `.lgr→.wt-lgr`, `.dk→.wt-dk` (colonnes du § 6.4), `.pill→.wt-pill`, `.miss→.wt-miss(.ok|.na)`, `.bar→.wt-bar`, `.filters/.fch→.wt-filters/.wt-fch`, `.sum→.wt-sum`, `.dl→.wt-dl`. Couleurs = variables Arène existantes (`#16e0ff`, `#ff2e63`, doré `#e8c973`, vert `#3ddc97`). Portraits : `Pp` (`.jp-pp` + `sm|lg`), ajouter `.jp-pp.md { width:44px; height:58px }` et `.jp-pp.xs { width:22px; height:29px }` s'ils n'existent pas.

### 6.8 Téléphone (`layout="mobile"`, scope `.mapp`)

Pile à 3 niveaux, état local `screen ∈ {'list','event','deck'}`, bouton retour matériel géré comme les autres pages Jeux.
1. **Liste** : sous-onglets `Cercle | Monde` + `Tournois | Méta`, filtres (zones uniquement, période dans un menu), lignes `.wt-row` (portrait 38 px).
2. **Tournoi** : bandeau compact (portrait md, titre 26 px), boutons `Voir le deck` / `Copier`, « Légendes jouées » (top 4), « Decks publiés » en lignes `rang · portrait xs · joueur · prix` / `il manque…` dessous, `›`.
3. **Deck** : § 6.5 en une colonne.
- **Aucune lecture réseau** : les boutons « Lire… » sont remplacés par « Lecture depuis le PC » (encadré pointillé `.wt-offline`).

### 6.9 Métagame (`MondeMetagame`)

Reprend l'actuel `sub === 'meta'` avec :
- en-tête : « Méta {zone} · 30 j · {n} joueurs » ;
- par ligne : portrait, nom, part %, barre, **variation** `▲2,1` (vert) / `▼1,4` (rose) / vide si `delta null`, win rate (si l'interrupteur est actif et qu'il passe les seuils, sinon `—`) ;
- note : « ▲▼ = variation vs les 30 j précédents (points). Win rate affiché seulement si ≥ 10 joueurs et ≥ 50 matchs ; Top 200 OpenRift, indicatif. ».

---

## 7. Validation de la couche — `electron/content.cjs` (bloc `kind === 'monde'`)

Ajouter, tous **optionnels** :
- `meta.window` : objet `{ days: entier 1..365, from: date, to: date }` ;
- `meta.byZonePrev` : même contrôle que `byZone` ;
- `meta.history` : tableau ≤ 60 ; chaque entrée `{ week: /^\d{4}-W\d{2}$/, at: date, zones: objet }` ;
- `meta.decks[slug].event` : chaîne ≤ 160 si présent ; `preloaded` : booléen si présent ;
- `details[id].fieldLegends` : tableau ≤ 200 si présent ; `fieldTotal` : entier si présent.
Mettre à jour le commentaire l. 97 (« champs additifs 2026-12 »).

---

## 8. Tests (Node, `npm test`)

### 8.1 Fixtures à enregistrer (à la main, depuis le PC, une fois — règle SPEC § 7)

| Fichier | Contenu | Pourquoi |
|---|---|---|
| `tests/fixtures/monde/rfr-tournoi-budapest-2026-11-30.html` | `/tournois/riftbound-showdown-budapest-2026-11-28` | 67 decks, placements 1/6/17…, legendCounts non triés (D3) |
| `tests/fixtures/monde/rfr-deck-369328-2026-11-30.html` | `/decks/deck-ornn-fire-below-the-mountain-369328` | Deck du vainqueur ; prix, `interdites` |
| `tests/fixtures/monde/ort-events-competitive-2026-11-30.json` | page de liste OpenRift contenant au moins un `competitive/complete` passé | D1 |

Le reste existe déjà (`rfr-tournois-…`, `rfr-tournoi-europe-…`, `rfr-deck-345106-…`, `ort-event-budapest-…`).

### 8.2 Nouveau fichier `tests/worldTournaments.test.mjs` (l'ajouter à `TEST_FILES` dans `scripts/run-tests.mjs`)

1. `tournamentRows` : exclut futur / sans date / `local` ; garde S, A, competitive passés ; tri date desc puis tier ; filtre zone.
2. `winnerOf` : rang 1 des decks du détail ; repli `top8` ; slug sans `deck-` → `deckSlug: null` (D4).
3. `eventLegendShares` : tri desc (D3), parts sur Σ decks ; `fieldLegends` prioritaire avec `sample: 'field'`.
4. `topDecks` : 8 premiers par `placementNum`, `null` en dernier, repli `top8`.
5. `deckCollectionSummary` (catalogue réel via `loadCatalog`, comme le test `rfrCodeToDeck` existant) : avec la fixture deck 345106, collection vide → `missing = total` ; collection complète → `complete` ; prix sur un `prices` factice (2 cartes à 1 €, le reste sans prix → `unpriced > 0`) ; carte inconnue → `unknown`.
6. `deckCollectionSummary` side **inclus** par défaut, exclu avec `{ includeSide: false }` ; carte possédée dans une autre impression (même oracle) → comptée possédée (Q1) ; test de `ownedByOracle`.

### 8.3 Ajouts à `tests/worldSources.test.mjs`

7. `decksToPreload` : ≤ 8 par tournoi, date ≥ `DECK_PRELOAD_FROM`, déjà en cache ignoré, plafond `max`, slugs non `deck-` ignorés.
8. `purgeDetails` : supprime futur (cas `ort:…-12-13`) et > 120 j ; garde passé récent.
9. `purgeDecks` : supprime decks d'événements > 60 j, garde les lus au clic < 7 j.
10. `refreshWorld` (api factice + fixtures) : lit les **détails des S/A ≤ 30 j** (compter les URL demandées), lit le détail OpenRift `competitive/complete` (D1) et **pas** les `upcoming`, phase `'decks'` présente dans `onProgress`, couche installée avec `window`, `byZonePrev`, `history`, `decks[*].preloaded === true`.
11. `refreshWorld` : refus 403 sur toutes les decklists → `warnings` contient l'arrêt, couche installée quand même, pas d'exception.
12. `refreshWorldEvent` sur un événement futur → `{ ok:false, reason:'future' }`, aucune lecture réseau.
13. Le test existant sur `FR_DETAILS` est adapté (constante remplacée par `FR_DETAIL_DAYS`).

### 8.4 Ajouts à `tests/worldMeta.test.mjs`

14. `aggregateByZone` avec `from/to` : tranches hors fenêtre exclues, tranche sans tournoi joint exclue, pas de double comptage tranches + détail du même tournoi.
15. `zoneVariation` : delta en points, `null` si `prev.n < 50` ou légende absente.
16. `pushHistory` : remplace la semaine courante, garde 26 semaines, triées.
17. `mondeRows(..., byZonePrev)` : `delta` présent ; appel sans 5ᵉ paramètre inchangé.

### 8.5 `tests/content.test.cjs`

18. Couche `monde` avec les nouveaux champs → acceptée ; `history` malformé → refusé avec le bon message ; couche v2 actuelle (sans nouveaux champs) → acceptée.

### 8.6 Contrôles manuels (installeur TEST)

- PC : « Actualiser » → progression `Listes… / Détails… / Decklists… n/N` ; durée du premier passage notée dans `DEV_NOTES.md`.
- Budapest : vainqueur PoW Kapi (Ornn) ; légendes Nasus 30, Orianna 20, Poppy 7, Mordekaiser 6, Ornn 4 **dans cet ordre** ; colonne Prix remplie pour les 8 ; « Ma collection » cohérent avec la Collection.
- Win rates Europe/Asie non vides dans Métagame (D1).
- Plus aucun tournoi du 13/12 dans la liste ni dans `details` (D2).
- Téléphone (après sync) : mêmes données, aucun bouton de lecture, « Lecture depuis le PC » sur un deck non lu.
- COPIER crée le deck ; ♥ MANQUANTES ajoute aux Souhaits avec quantités ; fiche carte : le cœur reflète la bonne variante (`byCard`).

---

## 9. Ordre d'implémentation (lots)

| Lot | Contenu | Fichiers | Terminé quand |
|---|---|---|---|
| **0** | Enregistrer les 3 fixtures (§ 8.1) | `tests/fixtures/monde/` | Fichiers présents, en-tête de provenance (date, URL) dans le commit |
| **1** | Fonctions pures `decksToPreload`, `purgeDetails`, `purgeDecks` + tests 7-9 | `worldSources.js`, `worldSources.test.mjs` | `npm test` vert |
| **2** | `refreshWorld` / `refreshWorldEvent` / `refreshWorldDeck` (§ 4.2-4.7 : D1, D2, D3, D4, phase decks, champ joint) + tests 10-13 | `worldSources.js` | vert ; essai réel PC : D1 corrigé (win rates non vides) |
| **3** | `worldMeta.js` (fenêtre, variation, historique) + nouveau `worldTournaments.js` + `ownedByOracle` + tests 1-6, 14-17 | `worldMeta.js`, `worldTournaments.js`, `friendLists.js`, `mondeViews.jsx` (`worldMissingToWishes`), tests | vert |
| **4** | Validation couche (§ 7) + test 18 | `electron/content.cjs`, `content.test.cjs` | vert |
| **5** | Vue PC : coquille `MondeMeta`, `MondeTournois` (liste + détail + deck), `MondeMetagame`, CSS `wt-*`, chaînes + `en.js` | `mondeViews.jsx`, `mondeTournois.jsx`, `mondeMetagame.jsx`, `arena-pages.css`, `MetaPage.jsx`, `en.js` | `npm test` (i18n) vert ; build OK ; rendu conforme à la maquette 01 |
| **6** | Vue téléphone (`layout="mobile"`, pile 3 écrans) | `mondeTournois.jsx`, `MetaTab.jsx`, CSS `.mapp` | build mobile OK ; contrôle § 8.6 téléphone |
| **7** | Docs (§ 10), `npm run desktop:exe:test:install`, contrôles manuels § 8.6 | | Validation visuelle par l'utilisateur |

Un commit par lot (convention : skill `riftmancer-git`), en français, préfixe `feat(jeux):` / `fix(jeux):` / `test(jeux):`.

---

## 10. Documentation à mettre à jour (lot 7)

- `DEV_NOTES.md` : section « Sources monde » → nouvelles constantes, phases de lecture, budget réseau (≈ 200 lectures au premier passage, puis 8 × nouveaux tournois), purge, champs additifs de la couche, module `worldTournaments.js`.
- `archive/maquettes/SPEC-sources-monde.md` : § 3 (déjà mis à jour le 2026-11-30, vérifier la cohérence), § 4 (nouveaux champs), § 8 (lever le point « tier premier »).
- `archive/maquettes/PLAN-jeux-pages.md` § 7 : « Tournois monde : fait le … ».
- `.vibe/skills/riftmancer-features/SKILL.md` : feature « Tournois monde » → fichiers.
- `CHANGELOG.md` : entrée utilisateur (« Tournois du monde : vainqueur, légendes jouées, decks publiés avec prix et cartes manquantes »).
- `archive/maquettes/BRIEF-tournois-monde.md` § 11 : statut « implémenté ».

---

## 11. Points tranchés (réponses de l'utilisateur, 2026-11-30)

| # | Question | Décision |
|---|---|---|
| Q1 | « Il me manque » : une carte possédée dans **une autre impression** (illustration alternative, promo) compte-t-elle comme possédée ? | **Oui** : comptage par oracle (§ 5.3). ♥ MANQUANTES ajoute l'impression de la liste. |
| Q2 | « Deck complet » (prix et manque) : inclure le **side** ? | **Oui** : légende + champion + main + runes + champs de bataille + **side** (§ 5.2). |
| Q3 | Prix : référence de l'utilisateur (`priceRef()`), **non foil** ? | **Oui**. |
| Q4 | Premier rafraîchissement ≈ 1 min 30 (200 decklists) en un passage ? | **Oui**, avec la progression affichée (`DECK_PRELOAD_MAX = 200`). |

## 12. Risques

- **Format RSC non contractuel** (riftboundfrance) : parseurs défensifs existants + `warnings` + conservation de la section précédente ; aucune decklist inventée.
- **Biais** : parts sur decks publiés ≠ champ complet → la note d'échantillon est **toujours** affichée (§ 6.4).
- **Charge** : 200 lectures au premier passage → plafond `DECK_PRELOAD_MAX`, arrêt sur refus, 300 ms par hôte, jamais plus d'un passage par 6 h hors « Actualiser ».
- **Taille de couche** ≈ 1 Mo → purge à 60 j des decklists et à 120 j des détails.
- **Correspondance des cartes** (`rfrIdToCardId`) : le nombre `unknown` est exposé dans l'UI ; à mesurer au lot 7 sur les 200 decks et à noter dans `DEV_NOTES.md`.
