# SPEC technique : sources « Monde » (Méta, Tournois, Actus) : révision v2

> Rédigée le 2026-11-30 à partir des tests réels de `ETUDE-sources-jeux.md` §§ 5 à 8. Complète `PLAN-jeux-pages.md` § 2.4. **Implémentée le 2026-11-30** (voir § 9 pour l'ordre suivi ; fixtures réelles dans `tests/fixtures/monde/`, tests `tests/worldSources.test.mjs` + `tests/worldMeta.test.mjs`). Décision utilisateur du 2026-11-30 : **les win rates par Légende sont affichés** (voir § 5.4 pour les garde-fous).
> État du code après implémentation : `src/lib/worldSources.js` lit riftatlas + playriftbound + riftbound.org + riftboundfrance.fr (RSC via `src/lib/rscPayload.js`) + openrift.app ; `src/lib/worldMeta.js` (fusion, zones, win rates) + `src/lib/worldRegions.js` ; `electron/contentFetch.cjs` (ALLOWED v2, UA avec contact GitHub) ; couche `monde` **schema 2** de `electron/content.cjs` (rétrocompatible v1) ; UI `src/components/jeux/mondeViews.jsx` (zones, win rates « Top 200 », decklists COPIER).

---

## 0. Vue d'ensemble

```
PC (process main)                          Renderer / téléphone
electron/contentFetch.cjs  ──fetch──►  texte brut
        │ (ALLOWED, UA, 6 h)                 │
        ▼                                    ▼
src/lib/worldSources.js  (parseurs PURS, testés sur fixtures)
        │  → objets normalisés (§ 4)
        ▼
api.content.install('monde', {data})  → electron/content.cjs → catalogue servi
        │                                    │ (sync téléphone, comme les rulings)
        ▼                                    ▼
getMatcher().monde  →  useMonde() → pages Jeux (Méta Monde, Actus)
```

Tout le réseau reste dans le process main (règle du lot 4). Les parseurs sont purs (`html|json → objets`), donc testables sous Node.

### 0.1 Fichiers à créer / modifier

| Fichier | Action |
|---|---|
| `electron/contentFetch.cjs` | Ajouter les regex `ALLOWED` du § 6.1 ; UA inchangé (`RiftMancer/<version> (collection app, content update)`) |
| `src/lib/worldSources.js` | Garder riftatlas / playriftbound / riftbound.org ; **ajouter** les parseurs `parseFrTournaments`, `parseFrTournament`, `parseFrDeck`, `parseFrMeta`, `parseFrArticles`, `parseOrEvents`, `parseOrEvent` |
| `src/lib/rscPayload.js` (nouveau) | `rscPayload(html)` + `jsonAfter(payload, anchor)` (§ 2.1) |
| `src/lib/worldMeta.js` (nouveau, pur) | Agrégation par zone et win rate (§ 5) |
| `src/lib/worldRegions.js` (nouveau, pur) | `countryToZone(code)` (§ 5.1) |
| `tests/worldSources.test.mjs` + `tests/fixtures/monde/*` | § 7 |
| `DEV_NOTES.md` | Documenter les sources, le TTL, les limites |

---

## 1. Matrice des sources

| Id | Source | URL lue | Format réel | Rôle |
|---|---|---|---|---|
| `prb` | playriftbound.com | `/en-us/news/` + article | Next.js pages-router `__NEXT_DATA__` (JSON) | Actus officielles |
| `rfr` | riftboundfrance.fr | `/tournois`, `/tournois/<slug>`, `/decks/deck-…`, `/meta`, `/articles` | Next.js app-router : **JSON dans `self.__next_f.push` (RSC)** + HTML | Tournois, decklists, méta FR, actus FR |
| `ort` | openrift.app | `/api/v1/meta/events`, `/api/v1/meta/events/<slug>` | JSON pur | Tournois (volume, `country`), W-L-D par joueur |
| `ora` | openrift.app | `/api/v1/sets`, `/rules/versions`, `/prices` | JSON pur, **documenté** | Hors lot Jeux (prix, règles) |
| `atl` | riftatlas.com | `/events`, `/events/<slug>` | HTML rendu React (texte), pas de JSON propre | Win rate par Légende déjà calculé (complément) |
| `org` | riftbound.org | `/news` | HTML + JSON-LD | Spoilers, produits |

Écartées (aucun accès tenté au-delà du test) : riftdecks, piltoverarchive, riftbound.gg, mobalytics (403), topdeck (clé).

---

## 2. Contrat de lecture par source

### 2.1 Utilitaire RSC (riftboundfrance)

Les pages `riftboundfrance.fr` sont rendues côté serveur (Next.js app-router). Leur contenu structuré est dans le HTML sous forme de `<script>self.__next_f.push([1,"…"])</script>`.

```js
// src/lib/rscPayload.js
const RSC = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
export function rscPayload(html) {
  let out = '';
  for (const m of String(html).matchAll(RSC)) { try { out += JSON.parse(`"${m[1]}"`); } catch { /* chunk ignoré */ } }
  return out;                      // texte RSC décodé (liste de lignes « id:payload »)
}
/** Tableau/objet JSON qui suit `anchor` (ex. '"tournaments":['), par comptage de crochets sensible aux chaînes. */
export function jsonAfter(payload, anchor) {
  const i = payload.indexOf(anchor); if (i < 0) return null;
  const start = i + anchor.length - 1;                 // le « [ » ou « { » final de l'ancre
  const open = payload[start], close = open === '[' ? ']' : '}';
  let depth = 0, inStr = false;
  for (let k = start; k < payload.length; k++) {
    const c = payload[k];
    if (inStr) { if (c === '\\') k++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === open) depth++; else if (c === close && --depth === 0) {
      try { return JSON.parse(payload.slice(start, k + 1)); } catch { return null; }
    }
  }
  return null;
}
```

Taille observée : `/tournois` 67 Ko de payload, événement 60 Ko, deck 55 Ko, `/meta` 552 Ko. **Si `rscPayload` est vide ou si une ancre manque → le parseur renvoie `null` et le cache précédent est conservé** (§ 6.4).

### 2.2 `rfr` · liste des tournois — `GET https://riftboundfrance.fr/tournois`

Ancre : `"tournaments":[`. Chaque objet (champs observés, tous présents sur les 24 entrées) :

| Champ | Type | Exemple | Usage |
|---|---|---|---|
| `name` | string | `"Europe Regional Championship 2026"` | titre |
| `slug` | string | `"europe-regional-championship"` | clé + URL `/tournois/<slug>` |
| `tier` | `"S"\|"A"` | `"S"` | importance |
| `set` | string | `"Radiance"` | filtre d'ère |
| `date` | ISO UTC | `"2026-11-08T00:00:00.000Z"` | → `YYYY-MM-DD` (`isoDateIso`) |
| `location` | string | `"Stuttgart, Allemagne"` | affichage |
| `playerCount` | int | `315` | |
| **`countryCode`** | ISO-2 | `"DE"` | **zone Europe/US** (pas besoin de mapper le lieu) |
| `deckCount` | int | `57` | decklists publiées |
| `articles[]` | `{slug,title,isTop8,isBestOf}` | « Best of Stuttgart… » | lien vers actus |
| `topDecks[]` | `{placement,placementNum,playerName,legendName,legendIcon,slug,record}` | `{"placement":"1st","playerName":"ASC Evansrhim","legendName":"Kennen, Heart of the Tempest","slug":"deck-kennen-heart-of-the-tempest-345106","record":null}` | **Top 8 + slug de la decklist** |

⚠ `record` est `null` partout (pas de W-L sur ce site). Filtre `?set=<Radiance|Vendetta|Unleashed|Spiritforged|Origins|all>` : sans paramètre, la page ne renvoie que l'ère courante (24 tournois). Pas de pagination observée (24 sur 173).

### 2.3 `rfr` · un tournoi — `GET /tournois/<slug>`

- **JSON-LD** (`<script type="application/ld+json">`, `@type:"Event"`) : `name`, `startDate`, `location.name`, `maximumAttendeeCapacity`, `description` → vérification croisée uniquement.
- **RSC** :
  - ancre `"decks":[` → objets `{id,slug,legendName,playerName,placement,placementNum,record,tournamentTier,featured,sourceArticleId,legendIcon,bannerUrl,interdites:[noms de cartes bannies]}` : **toutes les decklists publiées** (57 à Stuttgart, 47 liens sur la page).
  - `"legendCounts":{"Riven, The Exile":13,…}` → **représentation par Légende dans les decklists publiées** (≠ champ complet).
  - `"totalCount"`, `"filteredCount"` → nombre de decklists.
- **Pas de win rate, pas de W-L.**

### 2.4 `rfr` · une decklist — `GET /decks/deck-<légende>-<id>`

RSC, objets utiles :

| Ancre | Contenu |
|---|---|
| `"cards":[` | `{cardId, name, artUrl, type, cost, power, energy, might, rarity, domains[], description, quantity, section}` avec `section ∈ legend\|main\|rune\|battlefield\|side` |
| `"deckbuilderCode":"` | **base64** d'un texte `L:<id>\|C:<id>\|M:<id>.<qté>,…\|R:…\|B:…\|S:…` |
| `"prix":{"total":…,"lignes":[` | `{riftboundId:"sfd-209-221", nom, quantite, eur, eurUnitaire, lien}` (prix en € + lien d'affiliation CardNexus : **ne pas relayer les liens**) |
| `"deckTitle":"` | `« Akali, Rogue Assassin · NRG Gorica (127th) »` |

Format du code décodé (vérifié sur le deck 345198) :
`L:ven-139-166|C:ven-021-166|M:ven-044-166.3,unl-042-219.2,…|R:opp-042b-298.5,…|B:sfd-209-221,…|S:ven-038-166,…`
- `L` légende, `C` champion, `M` deck principal, `R` runes, `B` terrains (battlefields), `S` réserve.
- Identifiant de carte : `<set>-<numéro>-<total du set>` (minuscules), suffixe `.<n>` = quantité (absente = 1). `opp` = promos.
- **Mapping vers le catalogue de l'app** : normaliser `ven-139-166` → `VEN-139/166` (cf. `formatCode` de `src/lib/deckCodes.js`) puis `getMatcher().byCode`. **À valider par un test sur fixture** (cas promos `opp-042b`, `OGS`, variantes `*`).
- « COPIER » (PLAN § 7) : transformer en deck via le chemin d'import existant (`deckList.js` / `deckCodes.js`), pas de code propre.
- Bannies : `interdites[]` (au niveau tournoi) + bandeau HTML « Liste injouable aujourd'hui » → afficher le badge « bannie depuis le … ».

### 2.5 `rfr` · méta FR — `GET /meta`

Ancre `"tranches":[` : `[{legendName, tournament, set, count}, …]` → **nombre de joueurs classés par Légende et par tournoi** (23 tournois, 5 135 joueurs, 56 Légendes). Ancre `"legendes":[` : `{legendName, shortName, iconUrl}`.
→ C'est la **représentation sur le champ complet** (pas seulement les decklists publiées). Joindre `tournament` à `/tournois` (par `name`) pour obtenir `countryCode` → **représentation par zone**.

### 2.6 `rfr` · actus — `GET /articles`

HTML (pas de JSON). Par carte : catégorie (`Tournoi|Actualité|Guide|Méta|Notes de patch`), drapeau `<img src="/img/flags/<cc>.svg" alt="<CC>">` pour les tournois, date FR `« 23 novembre 2026 »`, titre `<h2>`, résumé `<p>`, lien `/articles/<slug>`. Date FR → `isoDateFr` (nouveau : mois français). Les articles « Best of … » pointent vers les decklists d'un tournoi.

### 2.7 `ort` · OpenRift événements (JSON)

> Les endpoints `/api/v1/meta/*` ne sont **pas dans la liste documentée** de `/developers` (seuls catalog, cards, search, sets, prices, rules le sont). Ils sont ceux que le site utilise et répondent sans clé, mais **à confirmer auprès du mainteneur** avant de s'y engager (voir § 8).

- **Liste** `GET /api/v1/meta/events?limit=50&offset=<n>` → `{events:[…], total}` (50 par page, du plus récent au plus ancien, 93 099 au total). Objet : `{id, slug, name, eventDate, format, tier, status, recordedStatus, country, location, playerCount, organizer, playerRowCount, deckCount, topFinishes[]}`. `tier ∈ premier|competitive|local`, `status ∈ upcoming|complete`, `country` ISO-2 (peut être `null`).
  - **Les filtres `country`, `tier` sont ignorés côté serveur** (testé) : paginer et filtrer côté client. Budget : 8 pages max par rafraîchissement (≈ 400 événements, 8 requêtes).
- **Détail** `GET /api/v1/meta/events/<slug>` → `{event, standings:{players[],total}, field, bestPerLegend[], cutMatches[], phases[]}` :
  - `players[]` : `{id, rank, rankIsTier, playerName, playerKey, wins, losses, draws, legend:{cardId,name,character,epithet,slug,domains[]}, champion, deckId, deckName, shareToken, listStatus, listShape, rounds:[{phaseOrder,roundNumber,isCut,outcome:'win'|'loss'|'draw'}]}`.
  - ⚠ **`players` contient 200 joueurs sur `total`=315** (les mieux classés) : `wins/losses` calculés sur cet échantillon sont **biaisés vers le haut** (§ 5.3).
  - `field.legends[]` : `{cardId,name,count}` → **représentation sur le champ complet** (315) ; `field.withLists` = decklists (309).
  - `bestPerLegend[]` : meilleur joueur par Légende.
  - `cutMatches[]` : `{player1Id,player2Id,winnerId,gamesWonP1,gamesWonP2,…}` → bracket du Top 8.
  - `event.sources[]` : `{provider:'uvsgames'|…, sourceUrl}` → crédit.
- `deckId` / `shareToken` : **non exploités** (accès aux decks non vérifié, endpoints non documentés).

### 2.8 `atl` · riftatlas (complément, déjà codé)

`parseAtlasEvents` / `parseAtlasEvent` existent. Tableau « Metagame » : colonnes `Légende | % du field | joueurs | Top 8 | win rate` (ex. `Evelynn|7%|39|0|46%`). Réutilisé tel quel pour le **win rate source de référence** (§ 5.4). Fragile : texte aplati d'une page React (flight) ; garder les tests actuels et un contrôle de cohérence (somme des joueurs ≈ `playerCount`).

### 2.9 `prb` / `org` (déjà codés)

- `prb` `/en-us/news/` → `__NEXT_DATA__` : objets avec `title`, `action.payload.url`, `publishedAt`, `category.title`, `description.body`, `imageMedia.url` → **137 articles** lus. Ajouter : **rejeter toute `url` hors `/en-us/news/…`** (un article pointe vers `teamfighttactics.leagueoflegends.com`).
- `org` `/news` → liens `/news/<slug>` ; date `datePublished` ISO (JSON-LD) sur l'article ; liste = 12 articles/page.

---

## 3. Fraîcheur et fréquence

| Source | TTL | Déclencheur | Max requêtes / rafraîchissement |
|---|---|---|---|
| `prb`, `org`, `rfr` actus | 6 h (`MIN_REFRESH_MS`) | « Actualiser » ou contrôle hebdomadaire | 1 par page |
| `rfr` tournois | 6 h | idem | liste (1) + détail de **tous les S/A des 30 derniers jours** (≈ 30, décision 2026-11-30, `BRIEF-tournois-monde.md` § 11) ; jamais de détail pour un événement futur |
| `rfr` decklist | **préchargée** pour les 8 mieux classés publiés de chaque S/A daté ≥ 2026-11-01 ; sinon à la demande ; cache 7 j (une decklist en cache n'est jamais relue) | rafraîchissement + action utilisateur | ≤ 8 × tournois nouveaux |
| `rfr` `/meta` | 6 h | idem | 1 (552 Ko) |
| `ort` | 6 h | idem | 8 pages liste + détail des 3 derniers `premier` ; **seuls les « competitive » passés avec résultats** sont montrés dans Tournois (locaux retirés de la vue) |
| `atl` | 6 h | idem | liste (1) + détail à la demande |

Tous : lecture en parallèle limitée à 2, délai de 300 ms entre requêtes d'un même hôte, `If-None-Match` / `If-Modified-Since` si présents (`fetchContent` le gère déjà).

---

## 4. Modèle de données `monde` v2

Ajouts à l'objet existant (`fetchedAt`, `sources`, `meta`, `news`, `rules`) :

```jsonc
{
  "schema": 2,
  "meta": {
    "events": [ {                     // fusion rfr + ort + atl, clé = slug normalisé
      "id": "rfr:europe-regional-championship",
      "src": ["rfr","ort"], "name": "...", "date": "2026-11-08",
      "country": "DE", "zone": "EU",  // zone via worldRegions.js
      "tier": "S", "set": "Radiance", "players": 315, "decks": 57,
      "top8": [ {"rank":1,"player":"ASC Evansrhim","legend":"Kennen, Heart of the Tempest","deckSlug":"deck-kennen-…-345106","record":"12-2-1"} ],
      "legends": [ {"name":"Riven, The Exile","count":84,"share":0.267,"sample":"field|decks"} ]
    } ],
    "details": { "<id>": { "standingsSample": 200, "standingsTotal": 315, "legendRecords": {"Riven": {"n":84,"w":438,"l":299,"d":49}} } },
    "byZone": { "EU": {...}, "US": {...}, "ALL": {...} },        // calculé par worldMeta.js, § 5
    "decks": { "<deckSlug>": { "legend":"…","player":"…","event":"…","code":"L:…|C:…","banned":["…"],"fetchedAt":"…" } }
  },
  "news": { "riot": [], "community": [], "fr": [ {"date":"2026-11-23","title":"…","text":"…","url":"https://riftboundfrance.fr/articles/…","cat":"Tournoi","country":"CN"} ] },
  "credits": ["OpenRift", "Riftbound France", "RiftAtlas", "UVS Games Organized Play"]
}
```

Règles : dates en `YYYY-MM-DD` ; noms de Légendes normalisés (apostrophe `’`→`'`, casse, `"Kai'Sa"` vs `"Kai’Sa"` observés **dans OpenRift** : normaliser avant jointure) ; une clé inconnue est ignorée, jamais fatale.

---

## 5. Agrégation Europe / États-Unis et win rates

### 5.1 Zones (`src/lib/worldRegions.js`)

`EU` = pays européens (ISO-2 : AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE GB CH NO IS UA RS TR…), `NA` = `US` `CA` `MX` (US affiché seul : zone `US`), `AS` = Asie (CN, JP, KR, TW, HK, PH, TH, MY, SG…), `OC` = AU NZ, `OTHER`. `country: null` (OpenRift) → `OTHER`, signalé « pays inconnu ».
Observé (Radiance, `rfr`) : DE = 1 tournoi, US = 3, AU = 1, CN = 19 → pour l'Europe, **OpenRift est la seule source avec du volume** (`country` par événement).

### 5.2 Représentation par Légende

- `rfr /meta` : `tranches[]` regroupées par tournoi → zone (jointure `tournament` ↔ `tournaments[].name`) → `Σ count` par Légende ; `share = count / Σ zone`.
- `ort` : `field.legends[].count` (champ complet) par événement.
- Toujours indiquer la **taille de l'échantillon** (`n`).

### 5.3 Win rate calculé (OpenRift)

Pour un événement : `legendRecords[L] = Σ wins, Σ losses, Σ draws` sur `standings.players` (200 premiers). Par zone : somme sur les événements retenus.
`winRate = (w + 0,5 × d) / (w + l + d)`. Affiché seulement si `n ≥ 10` joueurs **et** `w+l+d ≥ 50` ; sinon « — ».
**Biais obligatoire à afficher** : l'échantillon = les mieux classés (200/315) → win rate sur-estimé ; la mention « Top 200 » est affichée à côté du taux (info-bulle : « joueurs les mieux classés, taux indicatif »). Ne **jamais** comparer un win rate OpenRift à celui de riftatlas sans le dire.

### 5.4 Win rate source riftatlas

Valeur reprise telle quelle du tableau Metagame de l'événement, étiquetée `src:'atl'`. Les deux sources ne sont pas fusionnées.

### 5.5 Garde-fous (décision d'afficher les win rates)

- Étiquette « Données : OpenRift · Riftbound France · RiftAtlas » + date de lecture.
- Pas de table de **matchups** (non demandé ; politique Riot : `ETUDE-sources-jeux.md` § 6.1).
- Les win rates ne sont pas écrits dans le sceau du Cercle ni partagés hors de l'appareil (restent dans la couche `monde`, comme les rulings).
- Interrupteur « Afficher les win rates » (réglage, activé par défaut) pour pouvoir le couper sans livraison.

---

## 6. Réseau

### 6.1 Ajouts à `ALLOWED` (`electron/contentFetch.cjs`)

```js
// riftboundfrance.fr — tournois, decklists, méta, actus (HTML + RSC)
/^https:\/\/riftboundfrance\.fr\/tournois\/?(\?set=[A-Za-z]{3,20})?$/,
/^https:\/\/riftboundfrance\.fr\/tournois\/[a-z0-9-]{3,100}\/?$/,
/^https:\/\/riftboundfrance\.fr\/decks\/deck-[a-z0-9-]{5,120}\/?$/,
/^https:\/\/riftboundfrance\.fr\/meta\/?$/,
/^https:\/\/riftboundfrance\.fr\/articles\/?$/,
/^https:\/\/riftboundfrance\.fr\/articles\/[a-z0-9-]{3,120}\/?$/,
// openrift.app — événements (JSON utilisé par le site) ; API documentée catalogue/prix/règles
/^https:\/\/openrift\.app\/api\/v1\/meta\/events(\?limit=\d{1,3}&offset=\d{1,6})?$/,
/^https:\/\/openrift\.app\/api\/v1\/meta\/events\/[a-z0-9-]{3,120}$/,
/^https:\/\/openrift\.app\/api\/v1\/(sets|rules\/versions)$/,
```
Interdits (jamais dans la liste) : `riftboundfrance.fr/api/*`, `/admin*`, `riftatlas.com/api/*`, `riftatlas.com/decks/view*`, `openrift.app/decks*`, `/collections*`, tout hôte d'affiliation (`af.cardnexus.link`).

Note : `riftboundfr.fr` (déjà dans `ALLOWED` pour `repertoire-cartes.json`) est **un autre site** que `riftboundfrance.fr`.

### 6.2 En-têtes

`User-Agent: RiftMancer/<version> (+https://github.com/FaZox/RiftMancer; collection app, content update)` — décidé le 2026-11-30 : le dépôt GitHub du projet sert de moyen de contact (OpenRift demande un nom de projet et un moyen de joindre l'auteur). Aucune adresse e-mail. À appliquer dans `fetchContent` (`electron/contentFetch.cjs`) pour **toutes** les sources, pas seulement OpenRift.

### 6.3 Refus

403 / 429 / 503 / CAPTCHA → `looksRefused` (existant) → message à l'écran, **aucun contournement**, cache précédent conservé.

### 6.4 Résilience au changement de format

Chaque parseur renvoie `null` (jamais d'exception) si l'ancre RSC / la clé JSON attendue manque ; `refreshWorld` garde alors `prev.<section>` et ajoute `warnings:["rfr.tournaments: format changé"]` affiché dans l'écran des sources. Un parseur « réussit » seulement si le résultat contient ≥ 1 élément **et** les champs obligatoires du § 2.

---

## 7. Tests et fixtures

Fixtures **réelles** à enregistrer sous `tests/fixtures/monde/` (page brute, date de capture dans le nom) :

| Fichier | Source | Test |
|---|---|---|
| `rfr-tournois-2026-11-30.html` | `/tournois` | 24 tournois ; `europe-regional-championship` → `countryCode:'DE'`, `playerCount:315`, `topDecks[0].legendName:'Kennen, Heart of the Tempest'`, 8 Top 8 |
| `rfr-tournoi-europe-2026-11-30.html` | `/tournois/europe-regional-championship` | 57 decks ; `legendCounts['Riven, The Exile']===13` ; `interdites` ne contient que des noms |
| `rfr-deck-345198-2026-11-30.html` | decklist | Σ `quantity` des cartes `section:'main'` = 39 ; code décodé commence par `L:ven-139-166\|C:ven-021-166` ; somme des quantités = 66 |
| `rfr-meta-2026-11-30.html` (réduit à `tranches` + `legendes`) | `/meta` | Σ `count` = 5 135 |
| `rfr-articles-2026-11-30.html` | `/articles` | ≥ 1 article `Tournoi` ; date `2026-11-23` |
| `ort-events-p1.json`, `ort-event-europe.json` | OpenRift | `total:93099` ; `standings.players.length===200` ≠ `total:315` ; `field.legends` Σ = 315 ; champ `country:'DE'` |
| `prb-news-2026-11-30.html` | playriftbound | 137 articles ; **aucune** URL externe après filtre |
| `atl-event-budapest.html` | riftatlas | 42 lignes Metagame ; 8 Top 8 (existant à reprendre) |

Cas négatifs : HTML sans RSC → `null` ; JSON tronqué → `null` ; page 403 simulée → `looksRefused` ; `country:null` → zone `OTHER`.
Cas de calcul : `worldMeta.test.mjs` — win rate `(w+0,5d)/(w+l+d)` ; seuils `n<10` → `null` ; somme des zones = total.
Brancher dans `scripts/run-tests.mjs` (déjà modifié localement) comme les autres `*.test.mjs`.

---

## 8. Points non vérifiés (à lever avant ou pendant l'implémentation)

1. **OpenRift** : `/api/v1/meta/*` stable ? autorisé pour une appli tierce ? limites de débit ? paramètre pour récupérer **tous** les joueurs d'un événement (aujourd'hui 200/315) ? Décklists accessibles par une voie documentée ? → contacter le mainteneur (Discord / GitHub `openriftapp/openrift`).
2. **riftboundfrance.fr** : pas de CGU trouvées (`/cgu` = 404). Demander un accord de lecture ou documenter le refus d'en obtenir. Les `<script>` RSC peuvent changer à chaque mise à jour de Next.js (§ 6.4).
3. **Mapping des identifiants de cartes** `ven-139-166` → catalogue de l'app (promos `opp-…`, variantes) : à prouver sur fixture.
4. **Win rates** : la validité statistique (échantillon Top 200, parties bye, phases multiples) reste indicative ; formulation de l'info-bulle à valider.
6. **Pays `null`** sur une part d'événements OpenRift : proportion non mesurée.
7. Attribution TopDeck : non applicable tant que topdeck.gg n'est pas lu directement.

---

## 9. Ordre d'implémentation proposé

1. `rscPayload.js` + `jsonAfter` + tests sur les fixtures `rfr` (pas de réseau).
2. `parseFrTournaments` / `parseFrTournament` / `parseFrDeck` / `parseFrMeta` / `parseFrArticles` + tests.
3. `worldRegions.js` + `worldMeta.js` (représentation par zone) + tests.
4. `parseOrEvents` / `parseOrEvent` + win rate (§ 5.3) + tests.
5. `ALLOWED` + `refreshWorld` v2 (fusion, `schema:2`, `warnings`) + migration : un `monde` v1 est relu sans erreur.
6. UI : onglet Méta « Monde » (zone EU / US / Tous, représentation + win rate + n), Actus FR, fiche decklist avec « COPIER ».
7. `DEV_NOTES.md`, build, `npm run desktop:exe:test`.
