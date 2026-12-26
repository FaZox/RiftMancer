// PLAN-10-SUR-10 L2 : libellés de navigation selon le mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { navLabel, navSub, pageTitle, THEMED_TABS } = await import('../src/lib/navLabels.js');

const TABLE = {
  sceau: ['Sceau', 'Liste partagée'], planche: ['Planche', 'Plateau'],
  chronique: ['Chronique', 'Historique des soirées'], reliquaire: ['Reliquaire', 'Fiche carte'], tresor: ['Trésor', 'Statistiques'],
  bourse: ['Bourse du Cercle', 'Prêts entre amis'],
};

test('table de correspondance thématique / simple', () => {
  assert.deepEqual(THEMED_TABS.sort(), Object.keys(TABLE).sort());
  for (const [k, [themed, simple]] of Object.entries(TABLE)) {
    assert.equal(navLabel(k, 'compet'), themed);
    assert.equal(navLabel(k, 'amis'), simple);
    assert.equal(navLabel(k, undefined), simple, 'défaut : simple');
  }
  assert.equal(navLabel('inconnu', 'amis'), undefined);
});

test('onglets de la barre Jeux : même nom dans les deux modes', () => {
  for (const style of ['amis', 'compet']) {
    assert.deepEqual(['qg', 'cercle', 'meta', 'codex'].map(k => navLabel(k, style)), ['Accueil', 'Cercle', 'Méta', 'Règles']);
    assert.equal(pageTitle('codex', style), 'Règles');
    assert.equal(navSub('codex', style), '');
  }
});

test('en compet un sous-titre clair accompagne le nom ; en amis aucun nom thématique', () => {
  assert.equal(pageTitle('tresor', 'compet'), 'Trésor — Statistiques');
  assert.equal(navSub('tresor', 'compet'), 'Statistiques');
  assert.equal(navSub('tresor', 'amis'), '');
  assert.equal(pageTitle('tresor', 'amis'), 'Statistiques');
  for (const k of THEMED_TABS) for (const f of [navLabel(k, 'amis'), pageTitle(k, 'amis')]) assert.ok(!Object.values(TABLE).some(([t]) => t === f && t !== TABLE[k][1]));
});
