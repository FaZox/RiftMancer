const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Store } = require('../electron/store.cjs');
const { LATEST } = require('../electron/migrations.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rm-mig-'));
const version = (file) => { const d = new DatabaseSync(file); const v = d.prepare('PRAGMA user_version').get().user_version; d.close(); return v; };
const rec = (id) => ({ id, updatedAt: 1, deleted: false, name: id });

test('base neuve : user_version = dernière version, sans sauvegarde', () => {
  const dir = tmp(); const file = path.join(dir, 'c.sqlite');
  const s = new Store(file); s.db.close();
  assert.equal(version(file), LATEST);
  assert.equal(fs.existsSync(path.join(dir, 'backups')), false);
});

test('base v0 existante : sauvegarde puis passage à v1 sans perte', () => {
  const dir = tmp(); const file = path.join(dir, 'c.sqlite');
  const s0 = new Store(file); s0.putLocal('copies', [rec('a')]); s0.db.exec('PRAGMA user_version = 0'); s0.db.close();
  const s = new Store(file);
  assert.equal(s.load('copies').length, 1);
  s.db.close();
  assert.equal(version(file), LATEST);
  assert.ok(fs.existsSync(path.join(dir, 'backups', `collection-avant-migration-v${LATEST}.sqlite`)));
});

test('migration qui échoue : rollback complet, base intacte', () => {
  const dir = tmp(); const file = path.join(dir, 'c.sqlite');
  const s0 = new Store(file); s0.putLocal('copies', [rec('a')]); s0.db.exec('PRAGMA user_version = 0'); s0.db.close();
  const bad = [
    { version: 1, up(db) { db.exec('CREATE TABLE nouvelle (x INTEGER)'); } },
    { version: 2, up() { throw new Error('boum'); } },
  ];
  assert.throws(() => new Store(file, { migrations: bad }), /boum/);
  const d = new DatabaseSync(file);
  assert.equal(d.prepare('PRAGMA user_version').get().user_version, 0);
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'nouvelle'").get().n, 0);
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM records').get().n, 1);
  d.close();
});

test('base plus récente : lecture seule, écriture refusée', () => {
  const dir = tmp(); const file = path.join(dir, 'c.sqlite');
  const s0 = new Store(file); s0.putLocal('copies', [rec('a')]); s0.db.exec(`PRAGMA user_version = ${LATEST + 5}`); s0.db.close();
  const s = new Store(file);
  assert.equal(s.readOnly, true);
  assert.match(s.schemaStatus().message, /version plus récente/);
  assert.equal(s.load('copies').length, 1);
  assert.throws(() => s.putLocal('copies', [rec('b')]), /plus récente/);
  s.db.close();
  assert.equal(version(file), LATEST + 5);
});
