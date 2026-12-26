// @ts-check
import { compareAppVersions } from './versionCompat.js';

/**
 * Release GitHub la plus récente (Android, et notification de la version Amis) : pur, testé dans
 * tests/publicBuild.test.mjs. Aucune donnée personnelle n'est envoyée (GET anonyme).
 */
export const LATEST_RELEASE_URL = 'https://api.github.com/repos/FaZox/RiftMancer/releases/latest';
const PAGE = 'https://github.com/FaZox/RiftMancer/';

/** { version, url, notes } if `release` (réponse de l'API) est plus récente que `current`, sinon null. */
export function newerRelease(release, current) {
  if (!release || release.draft || release.prerelease || typeof release.tag_name !== 'string') return null;
  if (compareAppVersions(release.tag_name.replace(/^v/i, ''), current) <= 0) return null;
  const url = typeof release.html_url === 'string' && release.html_url.startsWith(PAGE) ? release.html_url : `${PAGE}releases/latest`;
  return { version: release.tag_name.replace(/^v/i, ''), url, notes: typeof release.body === 'string' ? release.body : '' };
}

export async function fetchLatestRelease(current, fetchFn = fetch) {
  const res = await fetchFn(LATEST_RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return newerRelease(await res.json(), current);
}
