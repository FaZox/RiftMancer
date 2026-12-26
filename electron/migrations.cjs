// @ts-check
/**
 * Versions du schéma SQLite (PRAGMA user_version).
 * Ajouter une entrée à la FIN du tableau, avec la version suivante ; ne jamais
 * modifier une entrée déjà publiée. `up(db)` est appelée dans une transaction.
 */
const MIGRATIONS = [
  {
    // Schéma d'origine : sans effet si les tables existent déjà.
    version: 1,
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS records (
          collection TEXT NOT NULL,
          id TEXT NOT NULL,
          data TEXT NOT NULL,
          updatedAt INTEGER NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          seq INTEGER NOT NULL,
          origin TEXT,
          PRIMARY KEY (collection, id)
        );
        CREATE INDEX IF NOT EXISTS records_seq ON records (seq);
        CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
    },
  },
];

const LATEST = MIGRATIONS[MIGRATIONS.length - 1].version;

const NEWER_MESSAGE = 'Base créée par une version plus récente : mets RiftMancer à jour.';

module.exports = { MIGRATIONS, LATEST, NEWER_MESSAGE };
