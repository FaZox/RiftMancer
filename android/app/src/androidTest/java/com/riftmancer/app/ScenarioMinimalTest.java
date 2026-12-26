package com.riftmancer.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Scénario Android minimal (lot L18), lancé par `npm run release:check -- --android`
 * (gradlew connectedDebugAndroidTest, téléphone ou émulateur branché) :
 *  1. lancement : l'activité démarre et l'interface React s'affiche ;
 *  2. scan : les modules natifs du scanner (RiftOnnx, RiftboundScreen) sont enregistrés auprès de Capacitor ;
 *  3. sync : les modules natifs de la synchronisation (RiftboundHost, RiftboundDiscovery) le sont aussi.
 * Il ne photographie pas de carte : la reconnaissance d'une image de test reste dans
 * `npm run eval:matcher` / `eval:detector` (PC).
 */
@RunWith(AndroidJUnit4.class)
public class ScenarioMinimalTest {

    private static String js(MainActivity activity, String code) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> out = new AtomicReference<>("");
        activity.runOnUiThread(() -> {
            WebView web = activity.getBridge().getWebView();
            web.evaluateJavascript(code, value -> { out.set(value == null ? "" : value); done.countDown(); });
        });
        assertTrue("le WebView ne répond pas", done.await(10, TimeUnit.SECONDS));
        return out.get();
    }

    private static String waitFor(MainActivity activity, String code, String expected, int seconds) throws Exception {
        long end = System.currentTimeMillis() + seconds * 1000L;
        String last = "";
        while (System.currentTimeMillis() < end) {
            last = js(activity, code);
            if (expected.equals(last)) return last;
            Thread.sleep(500);
        }
        return last;
    }

    @Test
    public void packageDeLApplication() {
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertTrue(ctx.getPackageName().startsWith("com.riftmancer.app"));
    }

    @Test
    public void lancementScanSync() throws Exception {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            AtomicReference<MainActivity> ref = new AtomicReference<>();
            scenario.onActivity(ref::set);
            MainActivity activity = ref.get();
            // 1. lancement : l'interface est affichée
            assertEquals("true", waitFor(activity,
                "(document.readyState==='complete' && !!document.getElementById('root') && document.getElementById('root').children.length>0)",
                "true", 60));
            // 2. scan et 3. sync : modules natifs enregistrés
            assertEquals("true", js(activity, "window.Capacitor.isPluginAvailable('RiftOnnx')"));
            assertEquals("true", js(activity, "window.Capacitor.isPluginAvailable('RiftboundScreen')"));
            assertEquals("true", js(activity, "window.Capacitor.isPluginAvailable('RiftboundHost')"));
            assertEquals("true", js(activity, "window.Capacitor.isPluginAvailable('RiftboundDiscovery')"));
        }
    }
}
