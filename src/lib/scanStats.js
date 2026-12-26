// @ts-check
/**
 * Scan statistics on this device: how many scans, recognised, not
 * recognised, corrected, undone — in total and for the current session.
 * Kept in localStorage (a per-device convenience; not synced).
 */
const KEY = 'rb.scanStats';
const EMPTY = { scans: 0, success: 0, fail: 0, duplicate: 0, corrected: 0, undone: 0, manual: 0 };
const session = { ...EMPTY, since: Date.now() };

function readTotal() {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...EMPTY }; }
}

/** Count one event: 'scans' | 'success' | 'fail' | 'duplicate' | 'corrected' | 'undone' | 'manual'. */
export function countScan(event) {
  session[event] = (session[event] || 0) + 1;
  const total = readTotal();
  total[event] = (total[event] || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(total)); } catch { /* storage unavailable */ }
}

export function getScanStats() {
  return { session: { ...session }, total: readTotal() };
}

export function resetScanStats() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  Object.assign(session, EMPTY, { since: Date.now() });
}

const RATE_KEY = 'rb.scanBatchRate';
/** Enregistre le taux reconnu sans intervention d'un lot (suivi du progrès). */
export function recordBatchRate(rate, total) {
  try {
    const h = JSON.parse(localStorage.getItem(RATE_KEY) || '[]');
    h.push({ at: Date.now(), rate, total });
    localStorage.setItem(RATE_KEY, JSON.stringify(h.slice(-50)));
  } catch { /* storage unavailable */ }
}

/** Historique des taux de lots (le plus ancien d'abord). */
export function getBatchRates() {
  try { return JSON.parse(localStorage.getItem(RATE_KEY) || '[]'); } catch { return []; }
}
