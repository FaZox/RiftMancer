package com.riftmancer.app;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

/** Sauvegarde de la salle du téléphone : une salle reprise se comporte comme l'originale. */
public final class SalleHostPersistTest {
    private static final String HOST = "hote-00000001";

    public static void main(String[] args) {
        SalleHost a = new SalleHost();
        check(a.serialize() == null, "sans salle : rien à sauver");
        post(a, "creer", "hostId", HOST, "name", "Soirée « test »", "hostName", "Hôte");
        String code = (String) Json.parseObject(a.serialize()).get("code");
        for (int i = 2; i <= 5; i++) post(a, "rejoindre", "code", code, "id", "joueur-0000000" + i, "name", "J" + i);
        same(a, code, "lobby");

        post(a, "demarrer", "code", code, "hostId", HOST);
        pending(a, code);
        same(a, code, "résultat en attente et appel arbitre");

        score(a, code);
        same(a, code, "ronde 1 notée");

        SalleHost b = copy(a);
        post(a, "ronde", "code", code, "hostId", HOST);
        post(b, "ronde", "code", code, "hostId", HOST);
        check(state(a, code).equals(state(b, code)), "mêmes appariements après reprise");
        score(a, code);
        same(a, code, "ronde 2 avec historique");

        post(a, "terminer", "code", code, "hostId", HOST);
        check(!new SalleHost().restore(a.serialize()), "salle terminée non reprise");
        check(!new SalleHost().restore(null), "rien à reprendre");
        check(!new SalleHost().restore("{abîmé"), "texte illisible");
        check(!new SalleHost().restore("{\"code\":\"ABC23K\",\"hostId\":\"" + HOST + "\",\"status\":\"lobby\"}"), "salle incomplète");
        System.out.println("OK");
    }

    /** Un résultat en attente et un appel à la première table (jouée par un joueur invité ou l'hôte). */
    private static void pending(SalleHost h, String code) {
        Map<?, ?> p = (Map<?, ?>) ((java.util.List<?>) ((Map<?, ?>) Json.parseObject(h.serialize())).get("pairs")).get(0);
        post(h, "resultat", "code", code, "by", (String) p.get("a"), "match", "0", "score", "2-0");
        post(h, "appel", "code", code, "by", (String) p.get("b"));
    }

    private static void score(SalleHost h, String code) {
        Object pairs = ((Map<?, ?>) Json.parseObject(h.serialize())).get("pairs");
        int i = 0;
        for (Object o : (java.util.List<?>) pairs) {
            if (((Map<?, ?>) o).get("b") != null) {
                post(h, "resultat", "code", code, "by", HOST, "match", String.valueOf(i), "score", "2-1");
                Map<?, ?> now = (Map<?, ?>) ((java.util.List<?>) ((Map<?, ?>) Json.parseObject(h.serialize())).get("pairs")).get(i);
                if (now.get("pending") != null) post(h, "confirmer", "code", code, "by", HOST, "match", String.valueOf(i));
            }
            i++;
        }
    }

    private static SalleHost copy(SalleHost h) {
        SalleHost out = new SalleHost();
        check(out.restore(h.serialize()), "reprise");
        return out;
    }

    private static void same(SalleHost h, String code, String label) {
        SalleHost b = copy(h);
        check(h.serialize().equals(b.serialize()), "aller-retour : " + label);
        check(state(h, code).equals(state(b, code)), "même état : " + label);
    }

    private static String state(SalleHost h, String code) {
        Map<String, String> q = new HashMap<>();
        q.put("code", code);
        SalleHost.Response r = h.handle("GET", "/api/salle/etat", q, null, "192.168.1.2", 47322, 1000L);
        check(r.status == 200, "état lisible");
        return Json.write(r.json).replaceAll("\"timerEndsAt\":\\d+", "");
    }

    private static void post(SalleHost h, String route, String... kv) {
        Map<String, Object> body = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) body.put(kv[i], kv[i + 1]);
        SalleHost.Response r = h.handle("POST", "/api/salle/" + route, new HashMap<>(), body, "192.168.1.2", 47322, 1000L);
        check(r.status == 200, route + " : " + Json.write(r.json));
    }

    private static void check(boolean ok, String label) {
        if (!ok) {
            System.out.println("ÉCHEC " + label);
            System.exit(1);
        }
    }
}
