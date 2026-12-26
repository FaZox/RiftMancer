// Noms français des mots-clés Riftbound : titres du glossaire des règles de base officielles
// (PDF français de Riot, révision du 09/10/2026, règles 805-832 ; actions de jeu 424-441).
// Le lien anglais → français est établi par le sens de chaque définition. « Buff » et « Mighty »
// n'y ont pas de titre : ils restent en anglais. Le texte des règles n'est jamais copié ici.
const FR = {
  Accelerate: 'Accélération', Action: 'Action', Assault: 'Assaut', Deathknell: 'Agonie', Deflect: 'Protection',
  Ganking: 'Gank', Hidden: 'Caché', Legion: 'Légion', Reaction: 'Réaction', Shield: 'Bouclier', Tank: 'Tank',
  Temporary: 'Temporaire', Vision: 'Vision', Equip: 'Équiper', 'Quick-Draw': 'Dégainer', Repeat: 'Répétition',
  Weaponmaster: 'Expert en armes', Ambush: 'Embuscade', Hunt: 'Chasse', Level: 'Niveau', Unique: 'Unique',
  Backline: 'Arrière-ligne', Empower: 'Amplification', Empowered: 'Amplification', Flow: 'Flux', Deploy: 'Déploiement',
  Disarm: 'Désarmement', 'Show Off': 'Dévoiler', Stun: 'Étourdissement', Predict: 'Prédiction', Burn: 'Brûler', Add: 'Ajouter',
};

/** Nom français officiel, ou le nom anglais. */
export const keywordFr = (k) => FR[k] || k;

/** « Amplification » titre deux règles : l'action (Empower), puis l'état (Empowered). */
export const keywordRank = (k) => (k === 'Empowered' ? 1 : 0);
