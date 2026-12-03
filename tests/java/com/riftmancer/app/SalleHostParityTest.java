package com.riftmancer.app;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Parité SalleHost (Java) / salleHost.js (référence) : rejoue tests/fixtures/salle-parity.json
 * (généré par tests/fixtures/make-salle-parity.mjs) et compare statut + corps de chaque réponse.
 * Les codes de salle (tirés au hasard) et le QR sont ignorés ; le reste doit être identique.
 *
 * Lancer depuis la racine du projet :
 *   javac -d tests/java/out android/app/src/main/java/com/riftmancer/app/SalleHost.java android/app/src/main/java/com/riftmancer/app/Json.java tests/java/com/riftmancer/app/SalleHostParityTest.java
 *   java -cp tests/java/out com.riftmancer.app.SalleHostParityTest
 */
public final class SalleHostParityTest {
    private static int checks;
    private static int fails;

    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        String text = new String(Files.readAllBytes(Paths.get("tests/fixtures/salle-parity.json")), StandardCharsets.UTF_8);
        Map<String, Object> root = Json.parseObject(text);
        if (root == null) throw new IllegalStateException("fixture illisible");
        for (Object so : (List<Object>) root.get("scenarios")) {
            Map<String, Object> sc = (Map<String, Object>) so;
            String name = (String) sc.get("name");
            SalleHost host = new SalleHost();
            String code = null;
            int k = 0;
            for (Object stepO : (List<Object>) sc.get("steps")) {
                Map<String, Object> step = (Map<String, Object>) stepO;
                long now = ((Number) step.get("now")).longValue();
                String method = (String) step.get("method");
                String path = (String) step.get("path");
                String query = sub((String) step.get("query"), code);
                Map<String, Object> body = subBody((Map<String, Object>) step.get("body"), code);
                SalleHost.Response r = host.handle(method, path, SalleHost.parseQuery(query), body,
                        "192.168.50.155", 47322, now);
                if ("/api/salle/creer".equals(path) && r.status == 200) {
                    code = (String) ((Map<String, Object>) r.json).get("code");
                }
                Map<String, Object> expect = (Map<String, Object>) step.get("expect");
                int wantStatus = ((Number) expect.get("status")).intValue();
                String want = Json.write(canon(expect.get("body")));
                String got = Json.write(canon(r.json));
                checks++;
                if (wantStatus != r.status || !want.equals(got)) {
                    fails++;
                    System.out.println("ÉCART " + name + " — étape " + k + " " + method + " " + path);
                    System.out.println("  attendu " + wantStatus + " " + want);
                    System.out.println("  obtenu  " + r.status + " " + got);
                }
                k++;
            }
        }
        System.out.println("parité salle : " + checks + " requêtes, " + fails + " écart(s)");
        if (fails > 0) System.exit(1);
    }

    private static String sub(String s, String code) {
        if (s == null) return "";
        return code == null ? s : s.replace("{CODE}", code);
    }

    private static Map<String, Object> subBody(Map<String, Object> body, String code) {
        if (body == null) return null;
        Map<String, Object> out = new TreeMap<>();
        for (Map.Entry<String, Object> e : body.entrySet()) {
            Object v = e.getValue();
            out.put(e.getKey(), v instanceof String ? sub((String) v, code) : v);
        }
        return out;
    }

    /** Ordre des clés trié, codes de salle et QR retirés (tirés au hasard). */
    @SuppressWarnings("unchecked")
    private static Object canon(Object o) {
        if (o instanceof Map) {
            TreeMap<String, Object> t = new TreeMap<>();
            for (Map.Entry<String, Object> e : ((Map<String, Object>) o).entrySet()) {
                if (e.getKey().equals("code") || e.getKey().equals("qr")) continue;
                t.put(e.getKey(), canon(e.getValue()));
            }
            return t;
        }
        if (o instanceof List) {
            List<Object> l = new ArrayList<>();
            for (Object v : (List<Object>) o) l.add(canon(v));
            return l;
        }
        return o;
    }
}
