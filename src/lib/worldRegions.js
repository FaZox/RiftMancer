// @ts-check
/**
 * Zones géographiques des sources « monde » — SPEC-sources-monde.md § 5.1.
 *
 * `countryToZone('DE')` → 'EU'. Pur, testé sous Node (tests/worldMeta.test.mjs).
 */

const EU = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'CH', 'NO', 'IS', 'UA', 'RS', 'TR', 'MD', 'BA', 'MK', 'AL', 'ME', 'XK']);
const US = new Set(['US', 'CA', 'MX']);   // affiché « US » (Amérique du Nord)
const AS = new Set(['CN', 'JP', 'KR', 'TW', 'HK', 'PH', 'TH', 'MY', 'SG', 'ID', 'VN', 'IN']);
const OC = new Set(['AU', 'NZ']);

/** Code ISO-2 (ou null) → 'EU' | 'US' | 'AS' | 'OC' | 'OTHER'. null → 'OTHER' (« pays inconnu »). */
export function countryToZone(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return 'OTHER';
  if (EU.has(c)) return 'EU';
  if (US.has(c)) return 'US';
  if (AS.has(c)) return 'AS';
  if (OC.has(c)) return 'OC';
  return 'OTHER';
}

export const ZONES = ['ALL', 'EU', 'US', 'AS', 'OC', 'OTHER'];
