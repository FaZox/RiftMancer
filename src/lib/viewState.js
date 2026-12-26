// @ts-check
/**
 * État d'une vue qui dépend de données : on ne confond jamais « vide » (rien à montrer, c'est normal),
 * « chargement », « erreur » et « hors ligne » (réseau absent, aucune donnée gardée).
 * Des données déjà présentes restent affichées (« ready »), même hors ligne ou en erreur.
 */
export function viewState({ loading = false, error = null, offline = false, count = 0 } = {}) {
  if (count > 0) return 'ready';
  if (loading) return 'loading';
  if (error) return 'error';
  if (offline) return 'offline';
  return 'empty';
}
