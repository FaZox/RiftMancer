# Étude §2 du PLAN-jeux-pages.md : sources en ligne pour Méta « Monde » et Actus

> Réalisée le 2026-11-30. Critères du plan § 2.2 : lecture seule sans compte ni clé, robots.txt + CGU autorisent la lecture automatique, format stable (JSON ou HTML analysable comme `banUpdate.js`), au plus une lecture toutes les 6 h avec cache sur l'appareil.

---

## 1. Sources évaluées

| Source | robots.txt observé (2026-11-30) | CGU | Verdict |
|---|---|---|---|
| **playriftbound.com** (officiel Riot ; `riftbound.leagueoflegends.com` redirige dessus) | `User-agent: *` → `Allow: /` total, sitemap publié | Site officiel Riot (Legal Jibber Jabber pour les assets) ; déjà lu par l'app pour la banlist (`banUpdate.js`) | **Retenue** — actus officielles |
| **riftatlas.com** (résultats de tournois, données « TopDeck.gg ») | `*` → `Allow: /` sauf `/api/` (sauf `/api/og/`), `/private/`, comptes. Les crawlers IA nommés (GPTBot, anthropic-ai, ClaudeBot, PerplexityBot, Google-Extended) → `Allow: /` **sauf `/decks/view`** | `/terms` répond 403/429 aux robots : illisible, mais aucune interdiction explicite de lecture trouvée | **Retenue partiellement** — pages publiques `/events` et `/events/<slug>` uniquement |
| **riftbound.org** (site fan de référence cartes/sets/produits) | `*` → `Allow: /` sauf `/search`, `/admin`, `/login`, `/horizon`… ; sitemap publié | CGU lues : fan site, « Use the site fairly and do not overload or attack it » — pas d'interdiction de lecture automatique | **Retenue** — actus spoilers / sorties / résultats |
| **riftdecks.com** | Interdit **explicitement** les bots IA : `ChatGPT-User`, `GPTBot`, `anthropic-ai`, `Claude-Web`, `CCBot` → `Disallow: /`, plus « Scraping not allowed for competing services » | — | **Écartée** (interdiction explicite) |

Aucune API publique ouverte trouvée (`api.riftatlas.com` demande une clé et `/api/` est `Disallow` pour tous).

## 2. Ce que chaque source retenue apporte

### 2.1 playriftbound.com — actus officielles
- `https://playriftbound.com/en-us/news/` : liste des annonces (catégorie « Announcements » / « Organized Play », date `MM/DD/YYYY`, titre, résumé). Articles : `/en-us/news/<catégorie>/<slug>/` (déjà autorisé dans `contentFetch.cjs` pour les annonces de banlist).
- La page des règles de tournoi (`RULES_URL` dans `banUpdate.js`) alimente déjà le Codex.
- Format : Next.js, le contenu est dans `__NEXT_DATA__` → même lecture que `banUpdate.js` (`richText`).

### 2.2 riftatlas.com — méta « Monde » (résultats de tournois)
- `https://riftatlas.com/events` : liste des événements (date, nom, lieu, nombre de joueurs, rondes, nombre de decklists, gagnant + sa Légende) ; tableau « More events » paginé.
- `https://riftatlas.com/events/<slug>` : **Top 8** (joueur, Légende, record), **Metagame** (par Légende : % du field, nombre au Top 8, win rate), **Standings** complètes. Exemple lu : Budapest Showdown (545 joueurs, 536 decklists).
- Limites : `/decks/view` (decklists individuelles) est interdit aux crawlers IA nommés → **non utilisé** ; `/api/` interdit à tous → **non utilisé** ; la page `/meta` globale n'est pas lisible en lecture automatisée → la méta « Monde » s'appuie sur les pages événement (metagame du dernier gros événement + agrégat des événements récents).

### 2.3 riftbound.org — actus spoilers / sorties
- `https://riftbound.org/news` : articles avec tag (« Riftbound updates »), date (`Nov 27, 2026`), titre, résumé, temps de lecture. Couvre spoilers de la prochaine extension, mises à jour de banlist, produits et prix (TCGplayer / Cardmarket).

## 3. Recommandation retenue

- **Méta « Monde »** : riftatlas `/events` + `/events/<slug>` (résultats, metagame par Légende, win rates). Pas de decklists individuelles.
- **Actus « Monde »** : playriftbound.com `/en-us/news/` (officiel) + riftbound.org `/news` (spoilers). La banlist officielle reste gérée par `banUpdate.js`.
- **Fréquence** : une lecture au plus toutes les 6 h par source, déclenchée manuellement (« Actualiser ») ou par le contrôle hebdomadaire ; résultat mis en cache dans une **couche de contenu `monde`** du catalogue (`electron/content.cjs`), donc servi aussi au téléphone à la synchro (comme les rulings).
- **Mécanisme réseau** : uniquement via le processus principal PC (`electron/contentFetch.cjs`, adresses whitelistées, UA honnête `RiftMancer/<version>`, aucun contournement de refus — règle du lot 4). Hôtes à ajouter à `ALLOWED` :
  - `^https://riftatlas\.com/events/?$` et `^https://riftatlas\.com/events/[a-z0-9-]+/?$`
  - `^https://playriftbound\.com/en-us/news/?$`
  - `^https://riftbound\.org/news/?$`
- **Lecture testable** : parseurs purs dans `src/lib/worldSources.js` (HTML → objets), fixtures enregistrées, tests sur le modèle de `tests/banUpdate.test.mjs`.

## 4. Limites connues

- riftatlas : pas de decklists individuelles ni d'API ; la page `/meta` globale n'est pas lisible automatiquement → agrégat calculé localement à partir des pages événement.
- riftbound.org : CGU « ne pas surcharger » → 1 lecture / 6 h max, cache local obligatoire, jamais de boucles de relecture.
- Si une source refuse la lecture automatique (403/429/CAPTCHA), l'app l'affiche et ne tente aucun contournement (déjà le comportement de `contentFetch.cjs`).

---

## 5. 2ᵉ passe (2026-11-30) : 5 sources proposées par l'utilisateur

> Mêmes critères que § 1. Tests faits avec un UA honnête `RiftMancer/1.0`, lecture seule, sans compte.

| Source | robots.txt | Format / données | Verdict |
|---|---|---|---|
| **openrift.app** | `*` → `Allow: /` ; Disallow seulement sur `/collections`, `/decks`, `/profile`, `/admin`, auth, `/meta/submit`. Aucune restriction des bots IA | **API JSON publique, sans clé, annoncée** (`/developers`) : `/api/v1/catalog`, `/cards`, `/search`, `/sets`, `/prices` (TCGplayer, Cardmarket, CardTrader), `/rules` (règles core + tournoi, multilingue). Demande un UA avec nom de projet + contact. Code open source (GitHub `openriftapp/openrift`). **Méta** : archive de 10 237 événements / 201 643 résultats / 12 083 decklists (sources UVS Games, PlayLoLTCG, TopDeck). Pages `/meta`, `/meta/events`, `/meta/legends`, `/meta/<slug>` en HTML ; le site appelle aussi `/api/v1/meta/events` et `/api/v1/meta/events/<slug>` (JSON : Top 8, rangs, Légende, record, nb de decklists) — **fonctionne sans clé mais n'est pas dans la liste documentée** | **Retenue — source n°1 pour la méta « Monde »** (la plus propre) ; les endpoints `/meta/*` JSON sont à confirmer auprès du mainteneur (Discord) avant d'en dépendre |
| **riftboundfrance.fr** | `*` → `Allow: /` sauf `/admin`, `/api/`. GPTBot, ClaudeBot, PerplexityBot explicitement `Allow: /` | HTML rendu côté serveur + **JSON-LD `Event`** (nom, date, lieu, capacité) ; page événement : vainqueur + Légende, nb joueurs/decklists, méta du tournoi (% par Légende, Top 8). `/meta` : 23 tournois, 5 135 joueurs, filtre par set. `/decks/deck-<légende>-<id>` : decklists. Sitemap 3 Mo. Tout en **français**. CGU introuvables (`/cgu` 404) | **Retenue — source FR** (méta + decklists + actus) ; `/api/` interdit → HTML + JSON-LD uniquement ; vérifier mentions légales avant livraison |
| **topdeck.gg** | `*` → `Allow: /` | **API REST v2 officielle gratuite** (tournois, standings, rondes, decklists). **Clé obligatoire** (`Authorization`), limites 50–100 req/min, 1 M documents/jour, **crédit visible « Data provided by TopDeck.gg » obligatoire**, Developer Terms à lire. Site lui-même = SPA (rien d'exploitable en HTML) | **Possible, avec réserve** : une clé ne peut pas être embarquée dans l'appli distribuée. Soit clé saisie par l'utilisateur (option avancée), soit on passe par OpenRift qui agrège déjà TopDeck |
| **piltoverarchive.com** | `*` → `Allow: /` mais `Disallow: /api/`, `/decks?…`, `/cards?…`, `/admin` | HTML (Cloudflare devant). Decks de la communauté (`/decks/view/<uuid>`) : titre, auteur, sets, vues. Pas d'`/events` (404). CGU non lues | **À écarter pour l'instant** : decks postés par des joueurs (contenu utilisateur), pas d'API ni de format stable, tri/pagination interdits par robots.txt. Lien externe « ouvrir sur Piltover » seulement |
| **riftbound.gg** | `*` → `Disallow:` vide (tout permis) **mais** bloc « Raptive » qui interdit `anthropic-ai`, `Claude-Web`, `GPTBot`, `ChatGPT-User`, `CCbot` ; site financé par la pub/affiliation | Guides et actus en HTML (WordPress, JSON-LD) ; **méta et tier list chargées en JavaScript** (« Loading… » dans le HTML) → rien à lire sans navigateur | **Écartée** : méta illisible sans JS, ligne éditoriale anti-IA ; liens externes vers les guides uniquement |

### 5.1 Ce que ça change à la recommandation (§ 3)

- **Méta « Monde » : OpenRift passe devant riftatlas.** Données plus complètes (decklists, 10 k événements), JSON au lieu de HTML fragile, aucune restriction. Riftatlas reste en secours.
- **Source française** : riftboundfrance.fr pour la méta FR et les actus/tournois, décrit en JSON-LD + HTML.
- **Données « jeu » gratuites en bonus** (hors périmètre Jeux, à noter) : `/api/v1/prices` (TCGplayer, Cardmarket, CardTrader) et `/api/v1/rules` (règles core + tournoi multilingues) — pourraient alimenter Valeur et Codex.
- Hôtes à ajouter à `ALLOWED` de `contentFetch.cjs` :
  - `^https://openrift\.app/api/v1/(meta/events(/[a-z0-9-]+)?|rules|prices|sets)/?(\?.*)?$`
  - `^https://riftboundfrance\.fr/(tournois|meta)(/[a-z0-9-]+)?/?$`
- UA : `RiftMancer/<version> (+contact)` — OpenRift le demande explicitement.
- Mentions obligatoires dans l'appli : « Données : OpenRift / Riftbound France » (+ « TopDeck.gg » si utilisé).

### 5.2 Points à vérifier avant d'implémenter

1. OpenRift : confirmer avec le mainteneur (Discord / GitHub) que `/api/v1/meta/*` est stable et autorisé pour une appli tierce, et connaître les limites de débit.
2. Riftbound France : trouver leurs mentions légales / CGU, éventuellement demander un accord de lecture.
3. TopDeck : lire les Developer Terms (redistribution des decklists) avant tout usage de la clé.
4. Piltover Archive : lire ses CGU si on veut un jour aller plus loin.

---

## 6. 3ᵉ passe (2026-11-30) : recherche web d'autres sources

| Source | Constat | Verdict |
|---|---|---|
| **riftcodex.com** | API REST ouverte pour les cartes/sets (inspirée de Scryfall), sans clé, 100 req/min/IP. Pas de decks ni de tournois | Alternative à OpenRift pour le catalogue ; **hors périmètre Jeux** |
| **github.com/openriftapp/openrift** + `openrift-data` | Code (AGPL-3.0) et données de cartes ouverts | Référence si OpenRift change son API |
| **mobalytics.gg/riftbound** | robots.txt `Allow: /` (pages localisées `/fr_fr/` etc. interdites ; la version anglaise reste permise). Tier list + tournois (taux de conversion). Format non testé | Piste secondaire, à tester (SPA ?) |
| **riftdecks.com** | Déjà écarté : robots.txt interdit les bots IA et le scraping « pour services concurrents » (cite riftbound.gg, riftbound.org…) | Écartée |
| **playriftbound.com / riftbound.leagueoflegends.com** | Articles officiels « Top Decks » après chaque grand événement (Bologne, Las Vegas, Lille, Houston) : éditorial, pas de données structurées | Déjà retenue pour les actus (§ 2.1) ; ces articles = contenu « méta officiel » à lister |
| **TopDeck.gg API** | Confirmée : Riftbound supporté, decklists renvoyées une fois le tournoi terminé, crédit obligatoire | Voir § 5 |
| **developer.riotgames.com (API officielle Riftbound)** | Accès sur candidature ; **la politique interdit aux apps utilisant l'API de « publier ou conserver des données de méta »** (taux de jeu / de victoire par deck ou carte, différentiels de matchup) | Non utilisée par l'app ; **mais signal à respecter** (voir ci-dessous) |

Aucune autre API de tournois ouverte trouvée : OpenRift, Riftbound France et TopDeck restent les seules sources exploitables.

### 6.1 Point d'attention : taux de victoire / de jeu

La politique Riot (Riftbound) vise les apps branchées sur **son** API, pas la lecture de sites tiers. RiftMancer ne l'utilise pas, donc ce n'est pas une interdiction directe. Mais Riot montre qu'il ne veut pas de stats de méta dérivées. **Recommandation** : la méta « Monde » affiche des **résultats factuels** (podiums, Top 8, Légende jouée, nombre de decklists, répartition des Légendes dans un tournoi) et **évite win rates par deck/carte et tables de matchups**. À trancher par l'utilisateur.

---

## 7. Tests de récupération réels (2026-11-30)

Lectures simples (UA `RiftMancer/1.0`, 1 requête par page, aucune API devinée).

| Source | Page testée | Résultat | Extractible ? |
|---|---|---|---|
| playriftbound.com | `/en-us/news/` | 200 en 0,5 s ; `__NEXT_DATA__` présent ; ~12 liens d'articles (`/en-us/news/<catégorie>/<slug>`) | Liste d'articles : oui (liens + titres) |
| playriftbound.com | article `best-ofs-for-the-european-championship` | `__NEXT_DATA__` 91 Ko ; titre, résumé, corps HTML (`richText`), catégorie | Texte : oui. Decklists : **non** (images, pas de données) |
| riftbound.org | `/news` | 200 ; 12 articles/page, 1 JSON-LD, titre/date/tag en HTML | Liste : oui. Détail d'article non testé |
| riftatlas.com | `/events` | 200 ; ~950 Ko ; événements avec date, joueurs, vainqueur + Légende | Oui (HTML) |
| riftatlas.com | `/events/budapest-showdown-main-event` | **Top 8** (joueur, Légende, record), **tableau Métagame par Légende : % du field, joueurs, Top 8, win rate** (ex. Kennen 59 %) | Oui — win rate **déjà calculé** sur la page. Decklists via `/decks/view?code=…` (interdit aux crawlers IA nommés : non utilisé) |
| openrift.app | `/meta` + `/meta/<slug>` | Événements, Top 8, bracket, standings, légende par joueur | Oui (HTML) |
| openrift.app | JSON `/api/v1/meta/events/<slug>` | Standings complets (rang, joueur, Légende, W-L-D), `deckCount`, `bestPerLegend`, `cutMatches`, `phases` | Oui. **Decklists non testées** : l'accès aux decks demandait de deviner des endpoints non documentés → arrêté |
| riftboundfrance.fr | `/tournois` | 173 tournois, 36 242 decklists, 65 602 joueurs, 10 pays ; 24 liens/page | Oui |
| riftboundfrance.fr | `/tournois/europe-regional-championship` | JSON-LD `Event` + vainqueur, joueurs, méta (% par Légende), 47 liens decklists | Oui |
| riftboundfrance.fr | `/decks/deck-akali-…-345198` | **Decklist complète** : Légende, Champion, 39 cartes du deck principal avec quantités, énergie moyenne, rang, auteur, **cartes bannies signalées** (« Liste injouable aujourd'hui ») | Oui (HTML) |
| riftboundfrance.fr | `/articles` | Actus FR par catégorie (Actualité, Guide, Tournoi, Méta, Patch) avec date et résumé | Oui |
| riftboundfrance.fr | `/meta` | Représentation par Légende filtrable par set et par tournoi ; **pas de win rate** | Oui |

### 7.1 Conclusions

- **Tournois** : riftboundfrance (FR, 173 tournois) et OpenRift (JSON) sont les plus complets. Riftatlas est le seul à fournir un **win rate par Légende déjà calculé**.
- **Decklists** : seul riftboundfrance a été vérifié (carte par carte, avec bannies). OpenRift probablement aussi, mais non vérifié.
- **Actus** : playriftbound (officiel, texte riche) + riftboundfrance `/articles` (FR) + riftbound.org.
- **Zones géographiques** : OpenRift (`country` par événement) et riftboundfrance (10 pays) permettent de séparer Europe / États-Unis ; riftatlas affiche la ville.
- Rien n'a été écrit dans l'app : tests faits hors du projet, fixtures non enregistrées.

### 7.2 Test Europe / États-Unis (riftboundfrance.fr, 2026-11-30)

Région déduite du **lieu** affiché sur la liste `/tournois` (« Stuttgart, Allemagne », « Orlando, FL, USA ») : pas de champ pays structuré, à mapper côté parseur.

| Zone | Événement | Joueurs | Decklists lues | Légende n°1 | Légende n°2 |
|---|---|---|---|---|---|
| Europe | Regional Championship Stuttgart (8 nov.) | 315 | 57 | Riven 22,8 % | Kennen 14,0 % |
| USA | Showdown Orlando (1 nov.) | 556 | 43 | Riven 16,3 % | Kennen 9,3 % |
| USA | Showdown Sacramento (24 oct.) | — | 706 | Riven 13,5 % | Kennen 7,9 % |
| USA | CCS Houston Invitational (14 nov.) | — | 70 | Riven 40,0 % | Kennen 21,4 % |

- Sur les 24 tournois « Radiance » listés, **1 seul est européen** (Stuttgart) ; 3 sont américains ; **la plupart sont chinois** (City Challenges, Ningbo).
- Les % sont calculés sur les **decklists publiées** (57 sur 315 à Stuttgart, 706 à Sacramento) : échantillons très inégaux, donc comparables seulement avec prudence. OpenRift donne plus de decklists (309 sur 315 à Stuttgart) et un champ `country` par événement.
- Une vue « Europe vs États-Unis » est donc faisable, mais pour l'Europe elle repose sur un seul grand événement ; pour plus de volume il faut OpenRift (`country`) ou riftatlas.

---

## 8. Tests exhaustifs : quoi récupérer et comment (2026-11-30)

Même protocole : UA `RiftMancer/1.0`, 1 requête par page, aucune API devinée.

| # | Source | Donnée | Comment (méthode) | Résultat du test |
|---|---|---|---|---|
| A | playriftbound.com | Liste d'actus | GET `/en-us/news/` → `<script id="__NEXT_DATA__">` → parcourir le JSON, objets ayant `publishedAt` + `action.payload.url` ; champs `title`, `category.title`, `description.body`, `imageMedia.url` | **137 articles** lus. ⚠ Certaines URL sont **externes** (ex. teamfighttactics.leagueoflegends.com) → filtrer sur le chemin `/en-us/news/` |
| A | playriftbound.com | Texte d'article | GET de l'article → `__NEXT_DATA__` → `body` HTML (`richText`) | OK (« Best Ofs » : texte seul, decklists en images) |
| B | riftbound.org | Liste + article | GET `/news` → liens `a[href^="/news/"]` + titre ; article → JSON-LD `datePublished`, texte HTML | 12 articles/page, date ISO OK. Texte de page ~16 Ko avec menus à retirer |
| C | riftatlas.com | Liste d'événements | GET `/events` → HTML (date, nom, joueurs, ville, vainqueur + Légende) | OK |
| C | riftatlas.com | Top 8 + méta + **win rate** | GET `/events/<slug>` → texte aplati, regex sur lignes `Légende|%|joueurs|Top8|win%` | **8 Top 8** + **42 Légendes** lus (Evelynn 7 %, 39 joueurs, 46 %). Page rendue par React Flight (`self.__next_f`), pas de JSON propre |
| D | openrift.app | Sets, règles, prix (**API documentée**) | GET `/api/v1/sets`, `/rules/versions`, `/prices`, `/catalog` | 15 sets, 12 versions de règles, prix (547 Ko) OK, JSON propre |
| D | openrift.app | Événements (JSON utilisé par le site) | GET `/api/v1/meta/events?limit=&offset=` ; `.../events/<slug>` → `standings.players[]` (rang, joueur, `legend`, W-L-D, `deckId`), `bestPerLegend`, `phases` | OK, mais **filtres `country` / `tier` ignorés côté serveur** (pages HTML idem) : paginer du plus récent au plus ancien et filtrer côté client (`country`, `tier` sont dans chaque objet). Un événement peut renvoyer moins de joueurs que `playerCount` (200/315 à Stuttgart) |
| E | riftboundfrance.fr | Tournoi | GET `/tournois/<slug>` → JSON-LD `Event` (nom, date ISO, lieu texte, capacité) + HTML (méta %, Top 8, 47 liens decklists) | OK : 24 Légendes + effectifs, % par Légende |
| E | riftboundfrance.fr | Decklist | GET `/decks/deck-<légende>-<id>` → sections « Légende », « Champion », « Deck principal », « Réserve », « Runes » ; lignes `quantité|nom` ; mention « Banni » ; « Copier le deck code » | 39 cartes lues avec quantités, cartes bannies marquées |
| E | riftboundfrance.fr | Liste tournois / actus | `/tournois` (24 liens/page, filtre `?set=`), `/articles` (catégorie, date FR, résumé) | OK. Pas de champ pays : lieu en texte |
| G | mobalytics.gg | Tournois | GET `/riftbound/tournaments` | **403** (refus des clients automatisés) → **abandonné**, aucun contournement |
| H | piltoverarchive.com | Deck | GET `/decks/view/<uuid>` | 200 mais page = SPA + pubs (535 Ko) ; **cartes non extraites** ; titre/auteur seulement → peu fiable |
| I | riftbound.gg | Guides | GET `/guides/` → 65 liens d'articles ; article → JSON-LD `datePublished` | Lisible (WordPress), mais méta/tier list non lisibles (JS) et robots.txt anti-IA : liens externes seulement |
| J | topdeck.gg | API v2 | GET `/api/v2/tournaments` sans clé | **401 « API key is required »** : clé obligatoire, non testable sans compte |

### 8.1 Verdict de faisabilité

- **Fiable (JSON ou HTML stable)** : playriftbound (actus), OpenRift (catalogue/prix/règles + événements), riftboundfrance (tournois + decklists + actus FR).
- **Faisable mais fragile (regex sur texte aplati)** : riftatlas (seul à donner un win rate par Légende).
- **Non exploitable** : mobalytics (403), piltover (SPA), riftbound.gg (méta en JS), topdeck (clé requise).
- **Contraintes d'implémentation** : whitelist stricte des chemins ; ignorer les liens sortants ; fixtures enregistrées pour chaque parseur ; 1 lecture / 6 h par source avec cache ; UA honnête.
