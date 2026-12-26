// « Discord » sur la planche (src/lib/shareDiscord.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const S = await import('../src/lib/shareDiscord.js');

function fake({ native, discord = true, sizes = {} }) {
  const log = [];
  return {
    log,
    render: async (w) => { log.push(`render ${w}`); return { size: sizes[w] ?? 1000 }; },
    deps: {
      native,
      send: async (name) => { log.push(`send ${name}`); return { discord }; },
      copy: async () => { log.push('copy'); },
      open: async () => { log.push('open'); },
    },
  };
}

test('PC : l’image est copiée avant d’ouvrir Discord', async () => {
  const f = fake({ native: false });
  assert.equal(await S.shareBoardToDiscord('p.png', f.render, f.deps), 'copied');
  assert.deepEqual(f.log, ['render 2000', 'copy', 'open']);
});

test('téléphone : envoi à Discord, sinon menu de partage', async () => {
  const a = fake({ native: true });
  assert.equal(await S.shareBoardToDiscord('p.png', a.render, a.deps), 'sent');
  assert.deepEqual(a.log, ['render 2000', 'send p.png']);
  const b = fake({ native: true, discord: false });
  assert.equal(await S.shareBoardToDiscord('p.png', b.render, b.deps), 'chooser');
});

test('image trop lourde pour Discord : version 1500 px', async () => {
  const f = fake({ native: false, sizes: { 2000: S.DISCORD_MAX_BYTES + 1 } });
  await S.shareBoardToDiscord('p.png', f.render, f.deps);
  assert.deepEqual(f.log.slice(0, 2), ['render 2000', 'render 1500']);
});

test('échec de la copie : Discord n’est pas ouvert', async () => {
  const f = fake({ native: false });
  f.deps.copy = async () => { throw new Error('refus'); };
  await assert.rejects(S.shareBoardToDiscord('p.png', f.render, f.deps));
  assert.deepEqual(f.log, ['render 2000']);
});
