## ⚙️ **Configuration**

### Fichiers importants
| Fichier | Rôle |
|---------|------|
| `CLAUDE.md` | Point d'entrée Claude Code (règles + skills) ; wrappers `.claude/skills/<nom>/SKILL.md` → contenu canonique `.vibe/skills/<nom>/SKILL.md` (`.claude/` est gitignoré) |
| `AGENTS.md` | Règles non négociables (lu aussi par Codex / Cursor / Copilot) |
| `package.json` | Version, scripts, dépendances |
| `vite.config.js` | Configuration Vite |
| `capacitor.config.json` | Configuration Capacitor |
| `electron/builder-config.js` | Configuration electron-builder |
| `android/keystore.properties` | Clé de signature Android (exclu du Git) |

### Variables d'environnement
| Variable | Usage |
|----------|-------|
| `RB_KEYSTORE` | Chemin vers keystore Android |
| `RB_KEYSTORE_PASSWORD` | Mot de passe keystore |
| `RB_KEY_ALIAS` | Alias de la clé |
| `RB_KEY_PASSWORD` | Mot de passe de la clé |
| `CSC_LINK` | Chemin vers le certificat Windows |
| `CSC_KEY_PASSWORD` | Mot de passe du certificat |

---

## 🐛 **Problèmes connus & Workarounds**

| Problème | Cause | Solution |
|----------|-------|----------|
| **SmartScreen bloque l'installeur** | Pas de signature Microsoft | "Plus d'infos" → "Exécuter quand même" |
| **Prix non mis à jour** | Échec téléchargement Cardmarket | Relancer manuellement dans Réglages → Prix |
| **Sync bloquée** | Pare-feu | Autoriser le port 47321/47322 (TCP) |
| **Cartes non reconnues** | Modèles manquants | Vérifier `public/models/` et `public/card-hashes.json` |
| **Build Android échoue** | Android SDK manquant | Installer Android Studio + SDK |
| **ONNX Runtime manquant** | Build sans dépendances | `npm install` puis rebuild |

---

## 📚 **Ressources externes**

- **API Riot** : [playriftbound.com/en-us/card-gallery/](https://playriftbound.com/en-us/card-gallery/) (source des images)
- **Cardmarket** : [cardmarket.com](https://www.cardmarket.com/) (prix)
- **Rifthunt** : [rifthunt.com/api](https://rifthunt.com/api) (IDs Cardmarket)
- **riftboundfr.fr** : [riftboundfr.fr](https://riftboundfr.fr) (traductions FR)

---

> **⚠️ IMPORTANT** : Ce fichier est **optimisé pour l'IA**. Si tu modifies le projet, mets à jour ce fichier pour que je reste efficace !

