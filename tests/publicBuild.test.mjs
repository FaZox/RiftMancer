// Lot L3 (PLAN-10-SUR-10): le paquet Public ne contient aucune image de carte et porte de quoi se mettre à jour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import './helpers.mjs';

const R = await import('../scripts/lib/release.mjs');

function withDir(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'rb-l3-'));
  try {
    for (const f of files) {
      const full = join(dir, f);
      mkdirSync(join(full, '..'), { recursive: true });
      writeFileSync(full, 'x');
    }
    return fn(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('checkReleaseDir refuse un fichier de public/cards/ dans le paquet Public', () => {
  withDir(['latest.yml', 'RiftMancer-Setup-2.4.3.exe.blockmap', 'cards/ogn-001-298.webp', 'card-hashes.json'], (dir) => {
    const { problems } = R.checkReleaseDir(dir, { version: '2.4.3', publicPackage: true });
    assert.ok(problems.some(p => p.startsWith('cards/ogn-001-298.webp') && p.includes('paquet public')), problems.join('\n'));
    assert.ok(problems.some(p => p.startsWith('card-hashes.json')));
    const friends = R.checkReleaseDir(dir, { version: '2.4.3' }).problems;
    assert.ok(!friends.some(p => p.includes('paquet public')), 'les amis gardent leurs cartes');
  });
});

test('le paquet Public exige latest.yml et le .blockmap (mise à jour automatique)', () => {
  withDir(['LICENSE.txt'], (dir) => {
    const { problems } = R.checkReleaseDir(dir, { version: '2.4.3', publicPackage: true });
    assert.ok(problems.some(p => p.startsWith('latest.yml absent')));
    assert.ok(problems.some(p => p.startsWith('.blockmap absent')));
  });
  withDir(['latest.yml', 'RiftMancer-Setup-2.4.3.exe.blockmap'], (dir) => {
    const { problems } = R.checkReleaseDir(dir, { version: '2.4.3', publicPackage: true });
    assert.ok(!problems.some(p => /latest\.yml|blockmap/.test(p) && !p.includes('EMPREINTES')), problems.join('\n'));
    assert.ok(!problems.some(p => p.includes('version de test')), 'latest.yml n’est pas une version de test');
  });
});

test('releaseCheck (Android) : notification seulement si le tag est plus récent', async () => {
  const { newerRelease } = await import('../src/lib/releaseCheck.js');
  const rel = { tag_name: 'v2.5.0', html_url: 'https://github.com/FaZox/RiftMancer/releases/tag/v2.5.0', body: 'n' };
  assert.equal(newerRelease(rel, '2.4.3').version, '2.5.0');
  assert.equal(newerRelease(rel, '2.5.0'), null);
  assert.equal(newerRelease({ ...rel, prerelease: true }, '2.4.3'), null);
  assert.equal(newerRelease({ ...rel, html_url: 'https://evil.example' }, '2.4.3').url, 'https://github.com/FaZox/RiftMancer/releases/latest');
});
