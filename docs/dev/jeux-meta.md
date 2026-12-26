# Pages Jeux : monde, actus, codex

Voir `jeux-pages.md` (navigation) ; deck ouvert et conseils : `jeux-decks.md`.

## Sources « monde »
- Lues : riftatlas.com (`/events`, `/events/<slug>`), playriftbound.com (news, `/rules-hub/`, PDF `cmsassets.rgpub.io`), riftbound.org/news, riftboundfrance.fr (`/tournois`, `/tournois/<slug>`, `/decks/<slug>` — `deck-…` ou City Challenge `s5-…`, `/meta`, `/articles`), openrift.app (`/api/v1/meta/events`, `/events/<slug>`, `/sets`, `/rules/versions` ; API non documentée, à confirmer avec le mainteneur).
- RFR : contenu dans le payload RSC `self.__next_f.push`, lu par `src/lib/rscPayload.js` (`rscPayload`, `jsonAfter`, `strAfter`).
- **Interdits** (`ALLOWED`) : riftboundfrance.fr `/api/*`, `/admin*` ; riftatlas.com `/api/*`, `/decks/view*` ; openrift.app `/decks*`, `/collections*` ; `af.cardnexus.link`.
- Écartées : riftdecks (anti-IA), piltoverarchive (SPA), riftbound.gg (JS), mobalytics (403), topdeck (clé).
- Lecture par le process main PC seul (`electron/contentFetch.cjs`, `ALLOWED`, UA `RiftMancer/<v> (+url du dépôt; …)`) : ≤ 1 fois / 6 h / source, 2 en parallèle, 300 ms entre requêtes d'un hôte (`readAll`).
- Résultat : couche content `monde` schema 2 (`electron/content.cjs` valide, ≤ 1500 événements) → `getMatcher().monde`, donc au téléphone par synchro. Toute actu sans date est écartée ; `content:install` (`electron/main.cjs`) doit autoriser le kind `monde`.
- Client `src/lib/worldSources.js` : parseurs `parseAtlas*`, `parseRiotNewsList`, `parseOrgNews` (cartes `a.story`), `parseRulesHub`, `parseFr*`, `parseOr*`, `rfrCodeTo*` / `rfrIdToCardId` (id rfr = id catalogue en minuscules, repli promo `opp-…b` → `ogn-…`), `refreshWorld`, `refreshWorldEvent` / `refreshWorldDeck` (cache 7 j), `useMonde`, `worldNewsItems`.
- Agrégats `src/lib/worldMeta.js` (`mergeEvents`, `byZone`, `winRates`), zones `src/lib/worldRegions.js` (`countryToZone`).
- Au démarrage PC, `useStartup.js` rafraîchit si le cache a plus de 6 h. `MondeRefresh` affiche progression (`onProgress`) et refus.
- Échec ou 0 ligne : données gardées, `meta.sourceState[clé] = { error, okAt }`, « Données du JJ/MM — source indisponible / format changé ».
- Fixtures réelles `tests/fixtures/monde/` (`org-news-2026-11-30.html`, `*-2026-12-01.*`). Tests : `worldSources.test.mjs`, `worldMeta.test.mjs`, `worldGuard.test.mjs` (garde des parseurs).

## Tournois du monde et métagame
- 3 phases `listes → details → decks`. Détails : tous les S/A rfr de 30 j (`FR_DETAIL_DAYS`, max `FR_DETAIL_MAX=40`) + 3 « competitive » OpenRift terminés (`ORT_DETAIL_TIER` ; le tier « premier » n'existe pas dans l'API).
- Decklists préchargées (`decksToPreload`) : 8 mieux classées par S/A depuis `DECK_PRELOAD_FROM='2026-11-01'`, slugs `deck-…`, jamais une en cache, max `DECK_PRELOAD_MAX=200`. Si toute une phase est refusée, les suivantes s'arrêtent (`warnings`).
- Purges : `purgeDetails` (passés ≤ 120 j, futurs retirés), `purgeDecks` (≤ 60 j, ou lues au clic < 7 j). `refreshWorldEvent` refuse un futur (`reason:'future'`).
- Champs : `meta.window`, `meta.byZonePrev` (▲▼), `meta.history` (hebdo, 26, `pushHistory`), `details[].fieldLegends` / `fieldTotal`, `decks[].event` / `preloaded`.
- `src/lib/worldTournaments.js` : `tournamentRows`, `winnerOf`, `eventLegendShares`, `topDecks` (constructibles d'abord), `deckCollectionSummary` (prix non foil, side, `unknown` / `unpriced`). « Il me manque » par **oracle** (`ownedByOracle`, `friendLists.js`) ; rien de personnel dans la couche.
- Vues : `mondeViews.jsx` (coquille, période `rf_monde_days`, `MondeRefresh`, `MondeMeta`), `mondeTournois.jsx` (téléphone : 3 écrans, « Lecture depuis le PC »), `mondeMetagame.jsx` (parts 30 j, win rates).
- Win rates : seuils n ≥ 10 et w+l+d ≥ 50, mention « Top 200 » pour l'échantillon OpenRift, interrupteur `rf_monde_winrates` (défaut on).
- Decklists : COPIER (`copyWorldDeck` → `org.decks.save`), ♥ MANQUANTES. Branché : Méta « Monde » (`MetaPage`/`MetaTab`), Actus, Règles.
- Fraîcheur : `metaFreshness` (`worldMeta.js`) + `MetaFreshness.jsx`. L'en-tête du volet Monde groupe onglets et avertissements ; le résumé de couverture a sa ligne et se replie dans Monde et Mon Cercle.
- Méta « Mon Cercle » locale : `src/lib/metaStats.js` (présence, victoires, tendance, matchups, liste type, tiers S-A-B-C).
- Test : `tests/worldTournaments.test.mjs`.

## Actus
- `refreshWorld` lit aussi les news officielles FR puis EN (FR prioritaire, `mergeOfficial`), sets et versions de règles OpenRift (`releases.XX = { releasedAt, precision }`, codes majuscules).
- Vignettes : phase `images` via `content:fetchImage`, `THUMB_MAX_PER_REFRESH=40`, `makeThumb` (`src/lib/newsThumbs.js`, WebP 320 px, ≤ 40 000 car.) ; chaque URL doit passer `ALLOWED` (testé).
- Classement `src/lib/newsRules.js` (`classifyItem` R1–R17, `classifyNews` 60 j + Jaccard, `buildCalendar`, `importantNewItems`, `NEWS_RULES`) → `news.items` (≤ 200) et `news.calendar`.
- `worldNewsItems(monde, { lang })` ne met pas les événements, sauf grand tournoi tier S ≤ 7 j.
- `actusViews.jsx` (`THEME_TABS`, `PourToi` / `pourToi` de `src/lib/news.js`, fil `ac-*`, `pinnedBan`, `CalSide` / `CalBand`, `useNews`), hôtes `ActusPage.jsx` / `ActusTab.jsx`, CSS `ac-*` dans `arena-pages.css`, onglet `uiPrefs.actusTab`.
- « Pour toi » : `decksHitByBan` (Standard, par `groupKey`), `rf_new_cards` (écrit par `CardsUpdate.jsx`, ≤ 14 j).
- Bandeau QG « Infos » : `tickerMessages({ news })` (`src/lib/arena.js`, ≤ 3 actus ≤ 14 j, banlist en tête).
- `src/lib/news.js` fusionne banlist, contenu, soirée, sceaux (sources `rf_news_srcs`).
- « Voir dans Tournois › » : `src/lib/worldNav.js` (`requestWorldEvent`). Navigation : PC `onNavigate={goPage}`, téléphone `requestOpen({ kind: 'page' | 'more', id })`.
- Tests : `newsRules.test.mjs`, `news`, `arena`, `content`.

## Notifications banlist / règles
- `src/lib/actusNotify.js` : `notifyAfterRefresh(r)` (`MondeRefresh`, `useStartup`, `r.newsItems` / `r.prevNewsItems`), clic → Actus. PC : `notifyNewActus` (`mondeViews.jsx`, `rf_actus_notified`, `uiPrefs.actusNotify`, Réglages › Contenu).
- Téléphone : `notifyFromLayer` compare aux ids vus (`rf_actus_seen`), `NotifyPlugin.java` (`RiftboundNotify`, canal `riftmancer-actus`). Pas de lecture en arrière-plan : arrive avec la synchro.

## Codex et règles
- `src/lib/codex.js` : mots-clés du catalogue (variantes ignorées par oracle), arbitrage express. Noms français officiels : `codexKeywordsFr.js` ; définition sans rappel de carte : `officialKeywordText` (couche `regles`, jamais copiée dans le code).
- Règles : le PC lit le PDF FR (Rules Hub) avec `electron/pdfText.cjs` (export Word seulement), `src/lib/regles.js` découpe et cherche ; couche `regles` (`userData/catalogue/couches/regles/`, jamais livrée ni commitée) → `getMatcher().regles` ; écran `reglesViews.jsx`. Test : `tests/regles.test.mjs`.

- Jouer : Victoire, Défaite, Nul en un clic (`VersusScreen`) ; derniers matchs avec portrait et date. Méta « Mon cercle » et « Moi » vides : bouton `openPlay` (`featureTips.js`).
