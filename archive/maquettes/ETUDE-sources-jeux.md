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
