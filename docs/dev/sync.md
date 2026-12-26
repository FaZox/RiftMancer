## 🔄 **Synchronisation PC ↔ Mobile**

### Protocole v3
- **Transport** : HTTP local (non chiffré, mais contenu chiffré)
- **Chiffrement** : AES-256-GCM (pour les données) + HMAC-SHA256 (pour l'intégrité)
- **Dérivation de clé** : HKDF-SHA256 (à partir du secret partagé)
- **Authentification** : 
  - Header `X-RB-Device` : ID du device
  - Header `X-RB-Time` : Timestamp UTC
  - Header `X-RB-Nonce` : Nonce unique
  - Header `X-RB-Sig` : HMAC du message (méthode + path + time + nonce + body hash)
- **Validité** : ±5 min sur le timestamp, nonces mémorisés 10 min
- **Découverte** : mDNS (`_riftbound._tcp`) ou scan /24

### Ports
| Version | Port | Dossier données | ID PC (hash) |
|---------|------|-----------------|--------------|
| Production | **47321** | `%APPDATA%\riftmancer` | Change tous les jours (UTC) |
| Test | **47322** | `%APPDATA%\riftmancer-test` | Change tous les jours (UTC) |

### Points de terminaison
| Endpoint | Méthode | Description |
|----------|---------|-------------|
| `/api/pair` | POST | Appairage (QR code, validité 5 min) |
| `/api/hello` | GET | Ping public (retourne `app`, `proto`, `pcIdHash`) |
| `/api/sync` | POST | Sync des données (chiffré) |
| `/api/prices` | GET | Récupération des prix |
| `/api/catalog` | GET | Récupération du catalogue |

### Données synchronisées
- `copies` (collection)
- `wishlist` (records `wish:<cardId>`, quantité voulue — hook `src/hooks/useWishlist.js`)
- `boxes`
- `decks`
- `people`
- `loans`
- `trades`
- `matches`
- `learned` (corrections scanner)
- `sealed` / `sealed_exits` (produits scellés et sorties de stock — IndexedDB v9/v10)
- `boards` (annotations de la planche de deck, `deck:<id>` / `world:<slug>` — IndexedDB v8, Planche de deck)

---

