import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeOrt, pickNativeOrt, f32ToBase64, base64ToF32, modelFileName } from '../src/lib/engines/nativeOrt.js';

test('base64 float32 : aller-retour', () => {
  const v = new Float32Array([0, 1.5, -2.25, 1e-3]);
  assert.deepEqual([...base64ToF32(f32ToBase64(v))], [...v]);
});

test('modelFileName : nom seul', () => {
  assert.equal(modelFileName('/models/yolo.onnx?v=2'), 'yolo.onnx');
  assert.equal(modelFileName('dino.onnx'), 'dino.onnx');
});

test('session native : load puis run via le plugin', async () => {
  const calls = [];
  const plugin = {
    load: async a => { calls.push(['load', a.file]); return { inputs: ['images'], outputs: ['out'], provider: 'nnapi' }; },
    run: async a => { calls.push(['run', a.file, a.inputs[0].dims]); return { outputs: [{ name: 'out', dims: [1, 2], data: f32ToBase64(new Float32Array([3, 4])) }] }; },
  };
  const ort = createNativeOrt(plugin);
  const s = await ort.InferenceSession.create('/models/m.onnx', {});
  assert.deepEqual(s.inputNames, ['images']);
  const out = await s.run({ images: new ort.Tensor('float32', new Float32Array(4), [1, 4]) });
  assert.deepEqual([...out.out.data], [3, 4]);
  assert.deepEqual(out.out.dims, [1, 2]);
  assert.deepEqual(calls, [['load', 'm.onnx'], ['run', 'm.onnx', [1, 4]]]);
});

test('choix du moteur : natif seulement sur Android quand le plugin répond', async () => {
  assert.equal(await pickNativeOrt({ ping: async () => ({ ok: true }) }, false), null);
  assert.equal(await pickNativeOrt({ ping: async () => ({ ok: false }) }, true), null);
  assert.equal(await pickNativeOrt({ ping: async () => { throw new Error('absent'); } }, true), null);
  assert.equal((await pickNativeOrt({ ping: async () => ({ ok: true }) }, true)).native, true);
});
