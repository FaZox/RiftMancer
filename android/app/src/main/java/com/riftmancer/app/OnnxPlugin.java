package com.riftmancer.app;

import android.content.res.AssetManager;
import android.os.Build;
import android.util.Base64;

import ai.onnxruntime.NodeInfo;
import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OnnxValue;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.providers.NNAPIFlags;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.Collections;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Scanner natif : ONNX Runtime Android (fournisseur NNAPI, repli XNNPACK puis CPU).
 * Les modèles (YOLO, DINOv2) sont lus dans les assets de l'application (public/models/).
 * Le prétraitement des images reste côté JS : le plugin reçoit des tenseurs float32
 * (base64, little-endian) et rend les sorties du modèle de la même façon.
 *
 *   ping()                         → { ok, provider? }
 *   load({ file })                 → { name, inputs[], outputs[], provider }  (session gardée en mémoire)
 *   run({ file, inputs:[{name,dims,data}] }) → { outputs:[{name,dims,data}], ms }
 *   detect / embed                 → alias de run (YOLO / DINOv2), voir src/lib/engines/nativeOrt.js
 */
@CapacitorPlugin(name = "RiftOnnx")
public class OnnxPlugin extends Plugin {
    private static final String MODELS_DIR = "public/models/";

    private final Map<String, OrtSession> sessions = new HashMap<>();
    private final Map<String, String> providers = new HashMap<>();
    // Un seul thread : les inférences se font l'une après l'autre, hors du fil principal.
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private OrtEnvironment env;

    private synchronized OrtEnvironment env() {
        if (env == null) env = OrtEnvironment.getEnvironment();
        return env;
    }

    @PluginMethod
    public void ping(PluginCall call) {
        JSObject r = new JSObject();
        try {
            env();
            r.put("ok", true);
            r.put("sdk", Build.VERSION.SDK_INT);
            call.resolve(r);
        } catch (Throwable e) {
            r.put("ok", false);
            r.put("error", String.valueOf(e.getMessage()));
            call.resolve(r);
        }
    }

    @PluginMethod
    public void load(PluginCall call) {
        final String file = safeName(call.getString("file"));
        if (file == null) {
            call.reject("bad-file");
            return;
        }
        worker.execute(() -> {
            try {
                OrtSession s = session(file);
                JSObject r = new JSObject();
                r.put("name", file);
                r.put("provider", providers.get(file));
                r.put("inputs", names(s.getInputInfo()));
                r.put("outputs", names(s.getOutputInfo()));
                call.resolve(r);
            } catch (Throwable e) {
                call.reject("load: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void run(PluginCall call) {
        runImpl(call);
    }

    @PluginMethod
    public void detect(PluginCall call) {
        runImpl(call);
    }

    @PluginMethod
    public void embed(PluginCall call) {
        runImpl(call);
    }

    private void runImpl(PluginCall call) {
        final String file = safeName(call.getString("file"));
        final JSArray inputs = call.getArray("inputs");
        if (file == null || inputs == null) {
            call.reject("bad-args");
            return;
        }
        worker.execute(() -> {
            Map<String, OnnxTensor> feeds = new HashMap<>();
            try {
                long t0 = System.nanoTime();
                OrtSession s = session(file);
                for (int i = 0; i < inputs.length(); i++) {
                    org.json.JSONObject in = inputs.getJSONObject(i);
                    org.json.JSONArray d = in.getJSONArray("dims");
                    long[] dims = new long[d.length()];
                    for (int k = 0; k < dims.length; k++) dims[k] = d.getLong(k);
                    byte[] raw = Base64.decode(in.getString("data"), Base64.NO_WRAP);
                    FloatBuffer fb = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer();
                    feeds.put(in.getString("name"), OnnxTensor.createTensor(env(), fb, dims));
                }
                JSArray outs = new JSArray();
                try (OrtSession.Result res = s.run(feeds)) {
                    Iterator<Map.Entry<String, OnnxValue>> it = res.iterator();
                    while (it.hasNext()) {
                        Map.Entry<String, OnnxValue> e = it.next();
                        OnnxTensor t = (OnnxTensor) e.getValue();
                        FloatBuffer ob = t.getFloatBuffer();
                        ByteBuffer bb = ByteBuffer.allocate(ob.remaining() * 4).order(ByteOrder.LITTLE_ENDIAN);
                        bb.asFloatBuffer().put(ob);
                        JSObject o = new JSObject();
                        o.put("name", e.getKey());
                        JSArray dd = new JSArray();
                        for (long v : t.getInfo().getShape()) dd.put(v);
                        o.put("dims", dd);
                        o.put("data", Base64.encodeToString(bb.array(), Base64.NO_WRAP));
                        outs.put(o);
                    }
                }
                JSObject r = new JSObject();
                r.put("outputs", outs);
                r.put("ms", (System.nanoTime() - t0) / 1_000_000L);
                r.put("provider", providers.get(file));
                call.resolve(r);
            } catch (Throwable e) {
                call.reject("run: " + e.getMessage());
            } finally {
                for (OnnxTensor t : feeds.values()) t.close();
            }
        });
    }

    /** Session du modèle, créée au premier appel : NNAPI, sinon XNNPACK, sinon CPU. */
    private synchronized OrtSession session(String file) throws Exception {
        OrtSession s = sessions.get(file);
        if (s != null) return s;
        byte[] model = readAsset(MODELS_DIR + file);
        Exception last = null;
        for (String provider : new String[] { "nnapi", "xnnpack", "cpu" }) {
            try (OrtSession.SessionOptions so = new OrtSession.SessionOptions()) {
                so.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
                if ("nnapi".equals(provider)) {
                    if (Build.VERSION.SDK_INT < 27) continue;
                    so.addNnapi(EnumSet.of(NNAPIFlags.USE_FP16));
                } else if ("xnnpack".equals(provider)) {
                    so.addXnnpack(Collections.singletonMap("intra_op_num_threads", "4"));
                }
                s = env().createSession(model, so);
                sessions.put(file, s);
                providers.put(file, provider);
                return s;
            } catch (Exception e) {
                last = e;
            }
        }
        throw last != null ? last : new IllegalStateException("aucun fournisseur");
    }

    private byte[] readAsset(String path) throws Exception {
        AssetManager am = getContext().getAssets();
        try (InputStream in = am.open(path)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 20);
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private JSArray names(Map<String, NodeInfo> info) {
        JSArray a = new JSArray();
        for (String k : info.keySet()) a.put(k);
        return a;
    }

    /** Nom de fichier simple, sans chemin : seuls les modèles de public/models/ sont lisibles. */
    private String safeName(String f) {
        if (f == null || !f.matches("[A-Za-z0-9._-]+\\.onnx")) return null;
        return f;
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
        for (OrtSession s : sessions.values()) {
            try { s.close(); } catch (Exception ignored) { }
        }
        sessions.clear();
    }
}
