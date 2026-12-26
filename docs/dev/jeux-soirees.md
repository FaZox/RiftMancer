# Pages Jeux : soirées, salle, Cercle, chronique

Voir `jeux-pages.md` (navigation).

## Soirées
- `tournoiFlow.jsx`, même parcours PC et téléphone : Créer · Joueurs · Rondes (`useTournoiSteps` reprend la soirée en cours).
- `CreateTournoi` : « Un seul appareil » (`src/lib/tournoi.js`, `rf_tournoi`, joueurs par nom, Légende facultative) ou « Chacun son téléphone » (salle Wi-Fi).
- Suisses Bo3 : `src/lib/swiss.js` (départage OMW% min 33 % puis GW%).
- Minuteur 50 min **par ronde** ; pas de ronde suivante s'il manque un score (`roundDone`). Résultats → `org.matches`.
- `history` garde les rondes terminées : passer par `resultsOf` / `playedOf`, pas `t.pairs`.
- Le compteur garde un id de match par partie (nouveau à la revanche) et `match.eventId` ; titre et invités restent sur l'appareil.
- Préparer un tournoi : `PrepWizard.jsx` (deck → feuille + légalité `prepWizardSteps` → jour J), `requestOpen({kind:'page', id:'compet', prep:true})`.
- Compétition (mode `compet`) : `CompetTab`, périodes 30 / 90 j / début, filtre deck + version, matrice (< 5 grisé), premier/second, 3 match-ups à travailler ; `src/lib/competBoard.js` (`performanceInsights`, `computeStats`, `trainingMatchups`). Dans une salle, `setMine` garde mon deck et les Légendes adverses pour les stats.

## Salle de tournoi (hôte PC)
- `electron/salle.cjs` (logique pure : code 6 caractères, lobby, appariements, Bo3, clôture → matchs `salle:<code>:r<r>:m<i>`), routes non chiffrées `/api/salle/*` dans `electron/server.cjs` (code requis, sinon 404 + rate-limit ; `store.setMeta('salleActuelle')`, une salle à la fois, `port` passé par `main.cjs`).
- **Piège** : `salle.cjs` fait un `require` ESM de `src/` ; tout fichier requis (`swiss.js`, `i18n.js`, `uiLang.js`, `src/i18n/{en,fr}/`, `flatten.js`) doit être dans `package.json → build.files`, sinon l'appli packagée plante au démarrage (`tests/salle.test.cjs` le vérifie).
- Client `src/lib/salleClient.js` (`parseSalleQr`, `salleIdOf` `rb.salle.id`, `useSalle`, sondage `/api/salle/etat` 2 s, clôture → `org.matches.save` dédupliqué).
- `salleViews.jsx` (`SalleLobby`, `SalleRoom`) : `TournoisPage` sous-onglet « Salle » (`canHost` = `window.riftboundDesktop`), `TournoiTab`.
- QR = `{app:'riftmancer',kind:'salle',code,host,port}` (adresse LAN).

## Salle hébergée par le téléphone
- `android/app/src/main/java/com/riftmancer/app/HostPlugin.java` (`RiftboundHost`, `ServerSocket`, port 47322, 120 requêtes/min/adresse → 429, réponse JS 5 s max → 504) ; `HostService.java` (premier plan dataSync, `POST_NOTIFICATIONS`, `START_NOT_STICKY`).
- Logique en Java (`SalleHost.java`, JSON `Json.java`), sans WebView : répond écran éteint (la WebView suspendue donnait 504).
- Référence JS `src/lib/salleHost.js` ; pont `src/lib/salleHostBridge.js` (`startPhoneHost`, `stopPhoneHost`, `phoneHostBase`).
- `TournoiTab.jsx` : `phoneSalleApi` démarre avant `creer`, arrête à `supprimer` ; `useSalle.heberger(name, baseOverride)` ; `SalleLobby` `hostLabel` / `hostSub`.
- **Piège batterie** (OnePlus, OxygenOS) : appli optimisée = processus gelé ; régler RiftMancer sur « Sans restriction ».
- Parité : `node tests/fixtures/make-salle-parity.mjs` → `tests/fixtures/salle-parity.json` ; `tests/java/com/riftmancer/app/SalleHostParityTest.java` doit donner 0 écart (commandes dans le fichier).
- Tests : `tests/salle.test.cjs`, `tests/salleClient.test.mjs`, `tests/salleHost.test.mjs`.

## Reprise de la salle
- Téléphone : écrite après chaque POST réussi (SharedPreferences `riftmancer-salle`, `SalleHost.serialize` / `restore`) ; salle terminée non reprise, effacée quand l'hôte la supprime.
- PC et téléphone : `salleClient.js` retient `rb.salle.room`, reprise à l'ouverture de **Tournois** (le serveur du téléphone ne repart qu'alors) ; un 404 l'oublie.
- Tests : `salleClient.test.mjs`, `SalleHostPersistTest.java`.

## « Ma ronde » et appel arbitre
- Résultat `pending` confirmé par l'adversaire ou l'hôte ; `/api/salle/confirmer`, `appel`, `appel-fin`, `calls` ; à la clôture les saisies non contestées comptent.
- **À garder identique** : `electron/salle.cjs` + `server.cjs`, `src/lib/salleHost.js`, `SalleHost.java`.
- `maRonde.jsx` (chrono à l'heure de l'hôte, vibration `VIBRATE`, écran allumé sur la page Salle) ; arbitrage `DuelExpress` (`codexViews.jsx`).

## Cercle
- Joueurs = `people` + « moi » + invités des matchs + sceaux reçus `rf_sceaux` (`src/lib/cercle.js`).
- Elo `src/lib/elo.js` (K=32, départ 1500, déterministe, remise à zéro `rf_elo_reset`).
- Sceau `src/lib/sceau.js` (`riftmancer-sceau` v1, `.rmsceau`, doublon jour+paire+issue+vainqueur ; deux matchs identiques d'une même liste comptent, `mergeMatches`). Champs facultatifs `badges`, `hideElo` (`rf_show_elo`).
- **Matchs des sceaux** : les ids sont ceux de l'autre appareil, `sealMatches` retrouve par nom (`meName` / `oppName` ; « Ton nom dans le Cercle » `rb.playerName`, requis pour exporter).
- Saisons (mois UTC) `src/lib/seasons.js`, 7 défis `src/lib/challenges.js` (`matchesOf`, plutôt que `m.me === ME_ID`) ; écrans `saisonViews.jsx`.
- Tests : `challenges.test.mjs`, `elo.test.mjs`, `cercle.test.mjs`.

## Bourse du Cercle
- `src/lib/bourse.js` (prêteurs = doubles des sceaux, par nom de carte), écrans `bourse.jsx` (« Qui me les prête ? », « J'emprunte » dans Prêts).
- Emprunt = `loans` avec `dir: 'in'`, `items`, `dueAt` : tout code qui lit les prêts de **mes** cartes l'écarte (`isBorrow`).
- Rappels téléphone : `src/lib/loanReminders.js` → `NotifyPlugin.sync` → `ReminderReceiver.java` (alarmes non exactes, `RECEIVE_BOOT_COMPLETED`). Test : `bourse.test.mjs`.

## Chronique
- Soirées finies `rf_soirees` (`src/lib/soirees.js`, Légendes corrigées `rf_chronique_lg`) ; récit `src/lib/chronique.js`.
- Affiche canvas `src/lib/chroniquePaint.js` (aperçu = PNG) ; écrans `chroniqueViews.jsx` (fin de soirée ou de salle, Mes tournois, saisons).
- Tests : `chronique.test.mjs`, `tournoi.test.mjs`.
