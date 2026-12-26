import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Android : R8 garde les classes d’onnxruntime (sinon plantage au démarrage)', () => {
  if (!/minifyEnabled true/.test(read('android/app/build.gradle'))) return;
  assert.match(read('android/app/proguard-rules.pro'), /^-keep class ai\.onnxruntime\.\*\* \{ \*; \}/m);
});
