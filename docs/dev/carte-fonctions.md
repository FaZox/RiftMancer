# Carte des fonctions — une action = un endroit (lot L12, étape 1)

Statut : **proposition à valider par le pilote et l'utilisateur. Aucune suppression n'est appliquée.**
Relevé par grep dans `src/` le 2026-12-19. Pages PC : `src/desktop/DesktopApp.jsx` (`page === '…'`). Pages téléphone : `src/App.jsx` (`activeTab === '…'`).
Abréviations : **Coll** = Collection, **Cartes**, **Val** = Valeur, **Boîtes** (`boxes`), **Éch/Prêts** (`loans`, `trades` ouvre la même page `ExchangesPage`), **Plus** = `MoreTab` (téléphone).

## 1. Tableau action → pages

| Action | Où elle existe aujourd'hui (fichiers) | Décision : maison principale → les autres deviennent des liens |
|---|---|---|
| Ajouter une carte (scan) | Scanner (`ScanPage`, onglet `scan`) ; vide de Coll (`CollectionTreasure` : bouton « Scanner ») | **Scanner** ; le vide de Coll garde un lien |
| Ajouter une carte (manuel / quantité) | Fiche carte `CardReliquary` → `AddCopiesPanel` (ouverte depuis Cartes, Coll, Val, Souhaits via `useReliquary`) ; `onQuickAdd` dans Cartes ; recherche globale `GlobalSearch` | **Cartes** (grille + fiche). Les autres ouvrent la même fiche : c'est déjà un seul composant, rien à supprimer |
| Importer un CSV | `CollectionTreasure` (état vide) ; Réglages | **Réglages › Données** ; le vide de Coll reste un raccourci (lien) |
| Lister / chercher / filtrer des cartes | **Cartes** (`CardsTab`, `CardsPage`, filtre `ownership: all/owned/missing`) ; Coll › page d'extension (`CollectionSetPage`, `SetPageMobile` : grille de cartes) ; Coll mobile (`TreasureMobile`, `JournalMobile`) ; Val (`ValueTile` : grille de cartes avec prix) ; Souhaits (`WishlistView`) ; Boîtes (contenu d'une boîte) | **Cartes**, avec le filtre **Possédées**. Coll : la page d'extension devient un lien « Voir dans Cartes » (extension + Possédées). Val : la grille reste (c'est un tri par prix, voir §2). Souhaits et contenu de boîte : spécifiques (liste d'envies, rangement), conservés |
| Voir la valeur de la collection | Coll (`CollectionTreasure` : médaillon « Valeur », courbe 30 j) ; **Val** (`ValuePage`, `ValueView`, `ValueHeader`, courbe, `PlusValueTable`) ; Plus ; Boîtes (valeur par boîte) | **Val** (valeur globale + historique). Le médaillon de Coll devient un lien vers Val |
| Voir la valeur d'une boîte | **Boîtes** (`boxSummary` : `BoxRoom` › `BoxLibrary`) | **Boîtes** (déjà le cas, voir §2) |
| Plus-value / prix payé | Fiche carte › Prix (`PurchaseEditor`, `ReliquaryPrice`) ; Val (`PlusValueTable`, `gain`) | **Fiche carte** pour la saisie ; **Val** pour le total. Pas de doublon à supprimer |
| Mettre à jour les prix | Val (bouton `usePriceRefresh`) ; Coll (via `useValueData`) ; Réglages | **Val** ; les autres lisent seulement |
| Statistiques (domaines, raretés, « pour finir chaque extension ») | `StatsView` : appelée **seulement depuis `ValueTab` (téléphone, bouton « Statistiques »)** ; PC : bandeau de `CollectionTreasure` | **Coll** (tableau de bord Trésor / Statistiques). `StatsView` quitte Val |
| Progression par extension / complétion | Coll (`CollectionTreasure` « Extensions », `SetPageMobile`) ; Cartes (tri/filtre par extension) | **Coll** (tableau de bord) ; clic sur une extension ou « Voir tout » = page d’extension |
| Journal / derniers ajouts | Coll (`CollectionJournal`, `JournalMobile`, étagère « Derniers ajouts ») | **Coll** (aucun doublon) |
| Liste de souhaits | Souhaits (`WishlistPage` PC ; `WishlistView` via Plus et `CollectionTab` téléphone) ; cœur dans toutes les fiches ; « missingToWish » dans Coll ; « Ce qui me manque pour tous mes decks » (`MissingForDecks`) | **Souhaits** (`wishlist`). Coll mobile : l'entrée devient un lien |
| Prêter / emprunter | `ExchangeRoom` (PC et téléphone), `BorrowForm`, `LoansBoard` | **Éch/Prêts** (page unique, `trades` y mène déjà) |
| Échanger (propositions, doubles, calculateur) | `ExchangeRoom` (`TradesView`, `FriendsView › Calculator`, `TradeProposal`) | **Éch/Prêts** ; `ExchangesPage.jsx` est à contrôler : s'il double `OrganizePages › LoansPage`, il devient un simple alias |
| Amis / listes partagées (`.rmsceau`) | `FriendsView` (via Éch/Prêts) ; Plus › Cercle | **Éch/Prêts** pour échanger ; **Cercle** pour la vie sociale ; lien entre les deux |
| Ranger dans une boîte / classeur | `Boîtes` (`OrganizePages › BoxesPage`, `OrganizeTab` mobile, `BoxRoom` : `StoreCards`, `BoxMosaic`, `OpenBinder`, `MoveDialog`) | **Boîtes** |
| Créer / éditer un deck | `Decks` (`DecksPage`, `DeckWorkspace`, `DeckEditor`, `DeckLibrary`, `DeckCatalog`) ; Arène QG (raccourci) ; `OrganizeTab` onglet « Decks » (téléphone) | **Decks** ; le raccourci du QG reste un lien |
| Decks constructibles / cartes manquantes | `BuildableDecks`, `MissingForDecks`, `PurchasePlan`, `DeckStockSummary` (Decks) | **Decks** |
| Imprimer des proxys | `ProxyDialog`, ouvert **uniquement** depuis `DeckDialogs` (menu du deck) | **Decks** (aucun doublon) |
| Simuler une main / courbe de mana | `DeckTools` (`handSim`), `DeckCurve` | **Decks** |
| Journal de matchs / matrice | `MatchesView` (`matches`) ; Arène | **Matchs** |
| Tournois / minuteur de ronde | `tournois`, `compet`, `table` (`maRonde`) | **Tournois** pour le calendrier ; **Table** pour le minuteur ; liens croisés |
| Méta / légendes / actus | `meta` (hub : `legendes`, `actus`), `codex` | **Méta** (hub déjà unifié) |
| Sauvegarde / restauration / sync | `BackupsSection`, `SyncSection` (Réglages) ; `SyncButtons` dans Plus | **Réglages**. Plus garde les boutons de sync (raccourci) |
| Langue / mode (amis/compet) | Réglages (`uiLang`) | **Réglages** |

## 2. Fusions décidées par l'audit — état réel constaté

**A. Cartes + Collection.** Collection devient le tableau de bord (Trésor / Statistiques) ; toute liste de cartes passe par Cartes + filtre Possédées.
- `TreasureMobile` / `CollectionTreasure` : conservent médaillons, extensions, derniers ajouts (ce sont des aperçus, pas des listes complètes ; « Voir tout » mène à Cartes/Journal).
- `StatsView` (aujourd'hui sous Valeur, téléphone) **rejoint Coll › Statistiques** ; `ValueTab` perd le bouton « Statistiques ».
- Prérequis technique : Cartes doit accepter une demande de navigation avec filtre (extension, `ownership: 'owned'`). Mécanisme existant à réutiliser : `src/lib/navRequest.js`.

**B. Boîtes + Valeur.** Constat : le grep ne trouve **aucune** valeur par boîte dans les fichiers Valeur (`ValueTab`, `ValuePage`, `useValueView`, `ValueFilters`, `ValueHeader`). La valeur par boîte n'existe que dans **Boîtes** (`boxSummary` de `src/lib/boxes.js`). Il n'y a donc pas de double affichage à supprimer côté Valeur ; la décision est : **Boîtes garde la valeur par boîte, Valeur garde valeur globale + historique + plus-value**. À confirmer par le pilote : si l'« ancien » double affichage visé est le filtre de Valeur par rangement, il faudra le chercher ailleurs (aucun résultat à ce jour).

## 3. Liste fermée des fichiers touchés par les suppressions (proposée)

À valider avant toute modification. Rien d'autre ne doit être touché.

| Fichier | Changement prévu |
|---|---|
| `src/components/collection/CollectionTab.jsx` | ajout de l'entrée Statistiques ; entrée Souhaits → lien |
| `src/components/collection/StatsView.jsx` | déplacé de Valeur vers Collection (appelant changé, composant gardé) |
| `src/components/value/ValueTab.jsx` | retrait du bouton/vue « Statistiques » |
| `src/desktop/pages/CollectionTreasure.jsx` | médaillon Valeur et courbe → lien vers Valeur ; « Extensions » → lien vers Cartes |
| `src/components/cards/CardsTab.jsx`, `src/desktop/pages/CardsPage.jsx` | lecture d'une demande de filtre (extension + Possédées) |
| `src/lib/navRequest.js` | éventuel ajout d'un type de requête « Cartes filtrées » |

Hors périmètre (aucun changement) : Scanner, Decks, Matchs, Tournois, Méta, Réglages, Boîtes (hors lien), `ProxyDialog`, fiche carte.

## 4. Questions pour le pilote / l'utilisateur
2. Confirmer que `StatsView` va dans Coll (et non Valeur).
3. Fusion Boîtes + Valeur : rien à supprimer côté Valeur (voir §2.B) — accepter, ou préciser le doublon visé.

## 5. Décisions validées et appliquées (L12, étape 2)
- Validé par l'utilisateur : les 3 points du §4.
- **Cartes + Collection** : page d'extension **rétablie le 22/12/2026 à la demande de l'utilisateur, ne pas la retirer** (`CollectionSetPage.jsx` PC, `SetPageMobile.jsx` téléphone). « Voir tout », un portail ou une requête `set` l'ouvre ; elle ne redirige plus vers Cartes. `StatsView` est dans Collection (lien « Statistiques », vue `stats` PC et téléphone) ; `ValueTab` n'a plus son bouton.
- **Boîtes + Valeur** : la valeur par boîte existait déjà dans Boîtes (`boxSummary`) ; Valeur n'en affichait aucune. Rien à ajouter ni à retirer.
- **Toasts** : `src/lib/notify.js` (`success/error/info/undo`, `toastMsg` pour les anciens `setMsg`), 4 s, `role="status"`, bas centre (téléphone) / bas droite (PC). `showNotification` y passe ; les `setMsg` locaux des Réglages, BorrowForm, règles et DevMode aussi. Restent hors périmètre : `DeckBoard` (toast propre au plateau), `ReadOnlyBanner` (bandeau permanent).
