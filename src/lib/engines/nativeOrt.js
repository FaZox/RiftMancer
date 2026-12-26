// @ts-check
/**
 * Native engine (Android app): a module shaped like onnxruntime-web
 * (`InferenceSession.create`, `Tensor`, `session.run`) whose inference is done by
 * the Capacitor plugin `RiftOnnx` (ONNX Runtime Android, NNAPI then XNNPACK).
 * The detector and the AI engines get it as their `ort`; pre/post-processing
 * stays in JS. If the plugin does not answer, `pickNativeOrt` returns null and
 * the callers keep onnxruntime-web.
 */
import { registerPlugin, Capacitor } from '@capacitor/core';

const RiftOnnx = registerPlugin('RiftOnnx');

export function f32ToBase64(f32) {
  const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToF32(text) {
  const bin = atob(text);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Float32Array(u8.buffer);
}

/** `/models/foo.onnx` or a bare name → `foo.onnx` (the plugin only reads public/models/). */
export function modelFileName(urlOrName) {
  return String(urlOrName || '').split(/[?#]/)[0].split('/').pop();
}

class Tensor {
  constructor(type, data, dims) {
    this.type = type;
    this.data = data;
    this.dims = dims;
  }
}

/** @param {Record<string, any>} plugin  injected in the tests */
export function createNativeOrt(plugin = RiftOnnx) {
  class InferenceSession {
    constructor(file, info) {
      this.file = file;
      this.inputNames = info.inputs || [];
      this.outputNames = info.outputs || [];
      this.provider = info.provider || 'unknown';
    }

    /** @param {string|Uint8Array} model  URL / name of a model of public/models/, or `opts.modelFile` */
    static async create(model, opts = {}) {
      const file = modelFileName(opts.modelFile || (typeof model === 'string' ? model : ''));
      if (!file) throw new Error('Modèle natif : nom de fichier manquant');
      return new InferenceSession(file, await plugin.load({ file }));
    }

    async run(feeds) {
      const inputs = Object.entries(feeds).map(([name, t]) => ({ name, dims: t.dims, data: f32ToBase64(t.data) }));
      const res = await plugin.run({ file: this.file, inputs });
      const out = {};
      for (const o of res.outputs || []) out[o.name] = new Tensor('float32', base64ToF32(o.data), o.dims);
      return out;
    }
  }
  return { native: true, InferenceSession, Tensor, env: { wasm: {} } };
}

let probe = null;

/** The native `ort` when the app is Android and the plugin answers, otherwise null (cached). */
export function pickNativeOrt(plugin = RiftOnnx, isAndroid = Capacitor.getPlatform?.() === 'android') {
  if (plugin !== RiftOnnx) return probeWith(plugin, isAndroid);
  probe = probe || probeWith(plugin, isAndroid);
  return probe;
}

async function probeWith(plugin, isAndroid) {
  if (!isAndroid) return null;
  try {
    const r = await Promise.race([plugin.ping(), new Promise(res => setTimeout(() => res(null), 3000))]);
    return r?.ok ? createNativeOrt(plugin) : null;
  } catch {
    return null;
  }
}
