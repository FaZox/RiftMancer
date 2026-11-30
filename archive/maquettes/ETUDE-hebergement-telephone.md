# Étude §5 du PLAN-jeux-pages.md : héberger une salle de tournoi depuis un téléphone

> Réalisée le 2026-11-30. Objet : « étude et prototype de l'hébergement sur téléphone », point technique le plus risqué du lot Tournois (PLAN § 5). Décision utilisateur (2026-11-29) : **un téléphone peut héberger**, comme un PC. Ce rapport couvre l'étude ; le prototype reste à faire.

---

## 1. Ce qui existe aujourd'hui

- **PC** (`electron/server.cjs`, `electron/salle.cjs`) : serveur HTTP `http.createServer` sur le port **47321**, routes `/api/salle/*` (`creer`, `etat`, `rejoindre`, `quitter`, `demarrer`, `ronde`, `resultat`, `terminer`, `supprimer`). Le client interroge `etat` (pas de WebSocket). Le code de salle à 6 caractères est le seul secret.
- **Client** (`src/lib/salleClient.js`) : parle à `${base}/api/salle/...` ; `base` vient du QR (`{ app:'riftmancer', kind:'salle', code, host, port }`). Le côté « rejoindre » n'a donc rien à changer si le téléphone hôte affiche son IP et son port dans son QR.
- **Téléphone** : Capacitor 8.4.3, `usesCleartextTraffic="true"` déjà défini (AndroidManifest). Permissions déjà présentes : `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_LOCAL_NETWORK`. Il n'existe **aucun serveur HTTP natif** : seul `DiscoveryPlugin.java` (NsdManager, découverte uniquement) et `ScreenPlugin.java` sont là.
- **`TournoiTab.jsx`** passe `canHost={false}` au lobby : le téléphone rejoint seulement.

## 2. Ce qu'il faut ajouter

| Brique | Rôle | Remarque |
|---|---|---|
| Serveur HTTP dans l'app | Écouter sur le Wi-Fi, port choisi libre, reprendre le contrat `/api/salle/*` | Voir options § 3 |
| Service de premier plan (`dataSync`) | Garder le serveur vivant écran éteint | Notification obligatoire ; `POST_NOTIFICATIONS` à demander sur Android 13+ |
| Écran allumé pendant la soirée | Éviter que l'OS coupe le réseau | Existe déjà : `ScreenPlugin.keepAwake({ on })` |
| Annonce de l'adresse | Le QR contient `host` (IP LAN) et `port` | `NsdManager.registerService` (mDNS) optionnel : le QR suffit |
| Logique de salle côté téléphone | Réutiliser `swiss.js` (ESM pur) et porter `salle.cjs` | `salle.cjs` est en CommonJS : à porter ou à rendre partageable |

## 3. Options pour le serveur HTTP

### Option A : plugin Capacitor existant, `@cantoo/capacitor-http-server`
- Plugin iOS + Android, routage **délégué à JavaScript**, service de premier plan `dataSync` intégré, port libre si omis, permissions déclarées dans le manifeste du plugin. Source : [@cantoo/capacitor-http-server, page socket.dev](https://socket.dev/npm/package/@cantoo/capacitor-http-server) (permissions, service de premier plan, port libre, routage JS).
- **Limites** : très peu de téléchargements ; dépendance externe sur le cœur de la synchro-soirée ; le routage en JS suppose que la WebView tourne. Il faut l'auditer (code, mainteneur) avant de l'utiliser.

### Option B : plugin natif maison, serveur NanoHTTPD (recommandé)
- NanoHTTPD est une bibliothèque Java légère, licence **BSD-3-Clause** (compatible, à confirmer sur le fichier LICENSE complet). Le plugin Android passerait par `NanoHTTPD.serve()` et un service de premier plan. Sources : [article Wikipédia](https://en.wikipedia.org/wiki/NanoHTTPD), [copie AOSP, licence BSD](https://android.googlesource.com/platform/external/nanohttpd/).
- **Limites** : pas de WebSocket intégré (inutile : le client interroge déjà `etat`) ; API ancienne ; code natif à maintenir.
- Avantage : on contrôle tout, et on peut **router les appels en Java** sans dépendre de la WebView (voir § 4).

### Option C : Ktor ou serveur complet
Écartée : trop lourde pour un petit contrat de quatre routes.

**Recommandation** : option B. Si l'audit de l'option A est satisfaisant, A est un raccourci acceptable, mais la dépendance à la WebView pour le routage reste le même risque.

## 4. Risque principal : la WebView en arrière-plan

Un téléphone posé sur la table, écran éteint, peut voir sa WebView **suspendue ou bridée** par Android. Si chaque requête `/api/salle/*` attend une réponse de JavaScript, les appareils des joueurs ont des timeouts. Les retours de la communauté Capacitor le confirment pour les requêtes WebView après 5 min en arrière-plan.

Deux parades, à comparer au prototype :
1. **Routage JS + service de premier plan** : simple, réutilise `swiss.js` et la logique existante, mais dépend de la WebView réveillée. À tester 30 min écran éteint.
2. **Routage Java** : la logique de salle est portée en Java (`creer`, `rejoindre`, `ronde`, `resultat`, appariement suisse). Plus de code à écrire et deux implémentations de l'appariement à garder cohérentes (tests de parité avec `tests/salle.test.cjs` et `tests/swiss.test.mjs`). Indépendant de la WebView.

Proposition : prototype en option 1 ; si la WebView ne tient pas 30 min, passer en option 2.

## 5. Sécurité et données

- Le serveur sert le même contrat que le PC : même code de salle requis, même limitation de débit (à porter depuis `server.cjs`). Pas de compte, pas de serveur extérieur.
- Le trafic reste en HTTP clair sur le LAN (déjà accepté par le projet pour la synchro PC). Rien de personnel n'est échangé hors salle : la salle ne contient que pseudos et résultats.
- Aucun port ouvert sur Internet : le serveur n'écoute que sur le Wi-Fi local (à vérifier : écoute sur `0.0.0.0` avec filtrage, ou sur l'adresse LAN).

## 6. Prototype proposé (étape suivante, non faite)

1. Plugin `RiftmancerHost` (Java) : `start({port})`, `stop()`, notification de premier plan, événement `request` vers JS, réponse par `respond`.
2. Routes `etat` et `creer` seulement, appelées depuis un deuxième appareil (ou un navigateur sur le même Wi-Fi).
3. Tests : (a) latence et réponse correcte ; (b) écran éteint 30 min ; (c) appli en arrière-plan 10 min ; (d) changement de Wi-Fi ; (e) code de salle faux refusé.
4. Décision sur l'option 1 ou 2 selon (b) et (c).

Critère de réussite : un joueur rejoint par QR et voit l'état pendant 30 min écran éteint.

## 7. Prototype : état au 2026-11-30

Fait (code écrit, compilé, tests Node verts) :
- `android/app/src/main/java/com/riftmancer/app/HostPlugin.java` : plugin `RiftboundHost` (`start`, `stop`, `respond`), serveur HTTP minimal sur `ServerSocket` sans dépendance externe ; chaque requête part vers JS (événement `request`), réponse en 5 s max sinon 504 ; CORS ouvert pour que les autres téléphones lisent les réponses.
- Enregistré dans `MainActivity.java`.
- `src/lib/salleHost.js` : logique pure (créer, état, rejoindre), routage `handleSalleRequest`. Sous-ensemble de `electron/salle.cjs` : **démarrer, ronde, résultat, terminer ne sont pas portés**.
- `src/lib/salleHostBridge.js` : pont JS ↔ plugin.
- `tests/salleHost.test.mjs` : 7 tests, verts.
- Compilation Gradle `compileBetaDebugJavaWithJavac` et `compileDailyDebugJavaWithJavac` : réussie, `HostPlugin.class` produit.

Non fait :
- **Aucun test sur appareil** : écran éteint 30 min, arrière-plan 10 min, changement de Wi-Fi. C'est le critère qui tranche entre routage JS et routage Java (§ 4).
- **Pas de service de premier plan** : le serveur meurt si l'appli est tuée ou si Android suspend le processus. À ajouter avant tout test d'arrière-plan.
- **Pas de limitation de débit** (le PC en a une) et pas de `rate-limit` sur le code.
- **Pas branché sur l'interface** : `TournoiTab` garde `canHost={false}`. Aucun APK installé.
- **Duplication** : `salleHost.js` copie une partie de `salle.cjs`. Il faudra une seule source de vérité avant la version finale.

## 7 bis. Test sur téléphone (A142P, 2026-11-30)

Fait :
- APK test signé installé par-dessus (données conservées) ; « Démarrer le serveur » dans Tournois → serveur sur `192.168.50.155:47322`, code `R7SSEM`.
- Via `adb forward` depuis le PC : `etat` bon code → 200 ; mauvais code → 404 ; route inconnue → 404 ; `rejoindre` bon code → 200 (2 joueurs dans la salle) ; mauvais code → 404.
- Accès direct sur le Wi-Fi (`192.168.50.155:47322`) : `etat` → 200.
- Serveur toujours joignable 120 s après une tentative de mise en veille (requête → 200).

Non concluant :
- **Écran éteint** : le téléphone est resté `Display State=ON` malgré l'événement de mise en veille : le test de 120 s ne prouve donc pas que le serveur tient écran éteint. À refaire avec l'écran réellement éteint (délai de veille réglé, ou bouton marche/arrêt) et une durée de 30 min.
- **Arrière-plan** : non testé.

Constat : le plugin fonctionne du PC au téléphone, ce qui valide la couche HTTP et le pont JS. Le routage JS n'a pas encore été mis à l'épreuve sur la durée.

## 7 ter. Écran éteint : résultat et correction (2026-11-30)

- **Écran éteint = serveur KO** (mesure réelle, téléphone A142P) : une minute après la mise en veille, l'API répond encore (200) ; ensuite elle répond **504** (le serveur Java accepte la connexion, mais la logique JavaScript ne répond plus dans les 5 s). `dumpsys activity` montre l'activité en `STOPPED` : Android suspend la WebView, donc le JavaScript qui traite les routes `/api/salle/*`.
- Le service de premier plan n'empêche pas cette suspension : il garde le **processus** en vie, pas la **WebView** active.
- **Correction appliquée** (TournoiTab, `phoneSalleApi`) : l'écran reste allumé pendant l'hébergement (`keepAwake(true)` existant, `FLAG_KEEP_SCREEN_ON`), et est libéré à la suppression de la salle. Test écran allumé : salle `CHABE4`, 8 requêtes sur 4 min, 8 × 200, drapeau actif.
- **Décision suivante** : porter la logique de salle en Java (§ 7 quater), au lieu de garder l'écran allumé.

## 7 quater. Logique portée en Java (2026-11-30)

- `SalleHost.java` (règles et routes), `Json.java` (JSON minimal), `HostPlugin.java` sert `/api/salle/*` directement : plus de WebView dans la boucle.
- Parité avec la référence JS : `tests/fixtures/make-salle-parity.mjs` → 78 requêtes (5 scénarios : 4, 5 avec bye, 8 joueurs, quitter, erreurs) ; `SalleHostParityTest.java` : 0 écart. Test de contrôle : une valeur modifiée produit 32 écarts.
- Écran éteint, téléphone A142P : **5 min, 5 requêtes Wi-Fi sur 5 en 200** (salle `AEEX8N`).
- Écarts connus : tri des noms égaux via `Collator` Java (FR) au lieu de `localeCompare` ; `\s` Java = ASCII (JS = Unicode) pour les noms.

## 7 quinquies. Tests finaux sur téléphone (2026-11-30)

| Test | Téléphone | Résultat |
|---|---|---|
| Écran éteint 5 min | A142P (salle `AEEX8N`) | 5 × 200 |
| Arrière-plan 10 min, optimisation batterie active | OnePlus 7 (`62Q6YX`) | 1 × 200, puis 9 × 000 : processus gelé |
| Arrière-plan 10 min, « Sans restriction » | OnePlus 7 (`62Q6YX`) | 10 × 200 |
| Redémarrage (force-stop) | OnePlus 7 | serveur down ; ancienne salle 404 ; nouvelle salle (`HNYGPB`) 200 sur le même port |

Constats :
- Le service de premier plan ne protège pas contre la gestion de batterie OEM : l'utilisateur doit mettre l'appli en « Sans restriction » (documenté dans `DEV_NOTES.md`).
- La salle n'est pas persistée : un arrêt du processus efface la salle en cours.

## 8. Points ouverts

1. Port fixe ou libre choisi à chaque soirée ? (le QR le transporte dans tous les cas)
2. Faut-il le mDNS pour que le PC voie la salle d'un téléphone, ou le QR suffit-il ?
3. Plugin existant (A) accepté après audit, ou plugin maison (B) préféré ?
