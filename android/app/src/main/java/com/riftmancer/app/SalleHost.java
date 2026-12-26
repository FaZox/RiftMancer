package com.riftmancer.app;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.text.Collator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Salle de tournoi hébergée par le téléphone, en Java : port de src/lib/salleHost.js et
 * de src/lib/swiss.js (ETUDE-hebergement-telephone.md § 7 quater). Les routes /api/salle/*
 * sont servies ici, sans passer par la WebView (qui est suspendue écran éteint).
 *
 * Pur : aucun Android. Testé sur le PC (tests/java/SalleHostTest.java) avec les mêmes
 * cas que tests/salleHost.test.mjs, et la parité des appariements avec swiss.js.
 * Une seule instance par serveur ; toutes les méthodes publiques sont synchronisées.
 */
public final class SalleHost {
    static final String CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I/L
    static final int CODE_LEN = 6;
    static final int MAX_PLAYERS = 32;
    static final int MAX_NAME = 40;
    static final long ROUND_MS = 50L * 60L * 1000L; // 50 min par ronde, comme le PC
    static final List<String> BO3 = Arrays.asList("2-0", "2-1", "1-2", "0-2");

    private static final Pattern ID = Pattern.compile("^[a-z0-9-]{8,60}$", Pattern.CASE_INSENSITIVE);
    private static final Pattern BO3_RE = Pattern.compile("^(\\d+)-(\\d+)$");
    private static final Pattern CONTROL = Pattern.compile("[\\u0000-\\u001f]");
    private static final Pattern SPACES = Pattern.compile("\\s+");

    private final SecureRandom rnd = new SecureRandom();
    private final Collator fr = Collator.getInstance(Locale.FRENCH);
    private Salle salle; // null = pas de salle

    /** Erreur métier (même codes que salleHost.js : locked, full, bad-id, no-match, …). */
    public static final class HostError extends RuntimeException {
        final String code;

        HostError(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    /** Réponse HTTP : statut et corps JSON (Map / List / String / Number / Boolean / null). */
    public static final class Response {
        public final int status;
        public final Object json;

        Response(int status, Object json) {
            this.status = status;
            this.json = json;
        }
    }

    // ── modèle ────────────────────────────────────────────────────────────────

    static final class Player {
        final String id;
        final String name;
        final boolean host;
        final long joinedAt;

        Player(String id, String name, boolean host, long joinedAt) {
            this.id = id;
            this.name = name;
            this.host = host;
            this.joinedAt = joinedAt;
        }
    }

    static final class Pair {
        final String a;
        final String b; // null = bye
        String score;
        String pending; // saisi par un joueur, en attente de confirmation
        String by;

        Pair(String a, String b) {
            this.a = a;
            this.b = b;
        }
    }

    static final class Result {
        final int i;
        final int round;
        final String a;
        final String b;
        final String score;

        Result(int i, int round, String a, String b, String score) {
            this.i = i;
            this.round = round;
            this.a = a;
            this.b = b;
            this.score = score;
        }
    }

    /** Appel arbitre de la ronde en cours. */
    static final class Call {
        final int match;
        final String by;
        final long at;
        final String reason; // call | dispute

        Call(int match, String by, long at, String reason) {
            this.match = match;
            this.by = by;
            this.at = at;
            this.reason = reason;
        }
    }

    static final class Salle {
        String code;
        String name;
        String hostId;
        String seed;
        String status = "lobby"; // lobby | running | done
        final List<Player> players = new ArrayList<>();
        int rounds;
        int round = -1;
        final List<Pair> pairs = new ArrayList<>();
        final List<Result> history = new ArrayList<>();
        final List<Call> calls = new ArrayList<>();
        Long timerEndsAt;
        long createdAt;
        long updatedAt;
        Long closedAt;
    }

    // ── règles (salleHost.js) ─────────────────────────────────────────────────

    static String genCode(byte[] b) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < CODE_LEN; i++) out.append(CODE_ALPHABET.charAt((b[i] & 0xFF) % CODE_ALPHABET.length()));
        return out.toString();
    }

    static boolean isValidCode(Object code) {
        if (!(code instanceof String)) return false;
        String s = (String) code;
        if (s.length() != CODE_LEN) return false;
        for (int i = 0; i < s.length(); i++) if (CODE_ALPHABET.indexOf(s.charAt(i)) < 0) return false;
        return true;
    }

    static boolean isValidId(Object id) {
        return id instanceof String && ID.matcher((String) id).matches();
    }

    static String cleanName(Object n, String fallback) {
        String raw = n instanceof String ? (String) n : "";
        String s = CONTROL.matcher(raw).replaceAll(" ");
        s = SPACES.matcher(s).replaceAll(" ").trim();
        if (s.length() > MAX_NAME) s = s.substring(0, MAX_NAME);
        return s.isEmpty() ? fallback : s;
    }

    static int proposeRounds(int n) {
        n = Math.max(2, n);
        if (n == 2) return 1; // comme swiss.js : deux joueurs, un seul match
        if (n <= 8) return 3;
        if (n <= 16) return 4;
        return (int) Math.ceil(Math.log(n) / Math.log(2));
    }

    /** FNV-1a sur les points de code (identique à swiss.js hashSeed), non signé. */
    static long hashSeed(String s) {
        int h = 0x811C9DC5;
        for (int k = 0; k < s.length(); ) {
            int cp = s.codePointAt(k);
            h ^= cp;
            h *= 16777619;
            k += Character.charCount(cp);
        }
        return h & 0xFFFFFFFFL;
    }

    static List<String> shuffleSeed(List<String> arr, String seed) {
        List<String> out = new ArrayList<>(arr);
        for (int i = out.size() - 1; i > 0; i--) {
            int j = (int) (hashSeed(seed + "|" + i) % (i + 1));
            String t = out.get(i);
            out.set(i, out.get(j));
            out.set(j, t);
        }
        return out;
    }

    static String pairKey(String a, String b) {
        return a.compareTo(b) <= 0 ? a + "|" + b : b + "|" + a;
    }

    /** Appariements de la ronde (swiss.js pairRound). b = null → bye. */
    static List<Pair> pairRound(List<String> ids, List<String[]> played, Map<String, Integer> points, int round, String seed) {
        List<Pair> pairs = new ArrayList<>();
        if (round <= 0) {
            List<String> shuffled = new ArrayList<>(shuffleSeed(ids, seed));
            while (shuffled.size() > 1) pairs.add(new Pair(shuffled.remove(0), shuffled.remove(0)));
            if (!shuffled.isEmpty()) pairs.add(new Pair(shuffled.get(0), null));
            return pairs;
        }
        Set<String> playedSet = new HashSet<>();
        for (String[] m : played) playedSet.add(pairKey(m[0], m[1]));
        Map<Integer, List<String>> byPts = new LinkedHashMap<>();
        for (String id : ids) {
            Integer p = points.get(id);
            int pts = p == null ? 0 : p;
            byPts.computeIfAbsent(pts, k -> new ArrayList<>()).add(id);
        }
        List<Integer> keys = new ArrayList<>(byPts.keySet());
        Collections.sort(keys, Collections.reverseOrder());
        List<String> rest = new ArrayList<>();
        for (Integer key : keys) {
            List<String> pool = new ArrayList<>(byPts.get(key));
            while (pool.size() > 1) {
                String a = pool.remove(0);
                int bi = -1;
                for (int k = 0; k < pool.size(); k++) {
                    if (!playedSet.contains(pairKey(a, pool.get(k)))) { bi = k; break; }
                }
                if (bi < 0) bi = 0; // revanche seulement en dernier recours
                pairs.add(new Pair(a, pool.remove(bi)));
            }
            if (!pool.isEmpty()) rest.add(pool.get(0));
        }
        while (rest.size() > 1) {
            String a = rest.remove(0);
            int bi = -1;
            for (int k = 0; k < rest.size(); k++) {
                if (!playedSet.contains(pairKey(a, rest.get(k)))) { bi = k; break; }
            }
            if (bi < 0) bi = 0;
            pairs.add(new Pair(a, rest.remove(bi)));
        }
        if (!rest.isEmpty()) pairs.add(new Pair(rest.get(0), null));
        return pairs;
    }

    /** « 2-1 » → {2, 1} ; null si ce n'est pas un score Bo3. */
    static int[] parseBo3(String s) {
        if (s == null) return null;
        Matcher m = BO3_RE.matcher(s);
        if (!m.matches()) return null;
        return new int[] { Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)) };
    }

    /** Une ligne du classement (swiss.js standings). */
    static final class Row {
        final String id;
        final String name;
        int pts, w, l, d, gw, gl, omw, gwp;
        final List<String> opp = new ArrayList<>();

        Row(String id, String name) {
            this.id = id;
            this.name = name;
        }
    }

    List<Row> standings(List<Player> players, List<Result> results) {
        Map<String, Row> st = new LinkedHashMap<>();
        for (Player p : players) st.put(p.id, new Row(p.id, p.name == null || p.name.isEmpty() ? p.id : p.name));
        for (Result r : results) {
            int[] p = parseBo3(r.score);
            if (p == null || !st.containsKey(r.a) || !st.containsKey(r.b) || r.a.equals(r.b)) continue;
            Row A = st.get(r.a);
            Row B = st.get(r.b);
            String res = p[0] > p[1] ? "win" : p[1] > p[0] ? "loss" : "draw";
            A.pts += pointsOf(res);
            B.pts += pointsOf("win".equals(res) ? "loss" : "loss".equals(res) ? "win" : "draw");
            if ("win".equals(res)) { A.w++; B.l++; } else if ("loss".equals(res)) { A.l++; B.w++; } else { A.d++; B.d++; }
            A.gw += p[0];
            A.gl += p[1];
            B.gw += p[1];
            B.gl += p[0];
            A.opp.add(r.b);
            B.opp.add(r.a);
        }
        List<Row> rows = new ArrayList<>(st.values());
        for (Row row : rows) {
            if (!row.opp.isEmpty()) {
                double sum = 0;
                for (String oid : row.opp) {
                    Row o = st.get(oid);
                    int g = o.gw + o.gl;
                    sum += g > 0 ? Math.max(0.33, (double) o.gw / g) : 0.33;
                }
                row.omw = (int) Math.round(100 * sum / row.opp.size());
            } else {
                row.omw = 0;
            }
            row.gwp = (row.gw + row.gl) > 0 ? (int) Math.round(100.0 * row.gw / (row.gw + row.gl)) : 0;
        }
        Collections.sort(rows, new Comparator<Row>() {
            @Override
            public int compare(Row a, Row b) {
                if (a.pts != b.pts) return b.pts - a.pts;
                if (a.omw != b.omw) return b.omw - a.omw;
                if (a.gwp != b.gwp) return b.gwp - a.gwp;
                return fr.compare(a.name, b.name);
            }
        });
        return rows;
    }

    static int pointsOf(String res) {
        return "win".equals(res) ? 3 : "draw".equals(res) ? 1 : 0;
    }

    static List<Result> resultsOf(Salle s) {
        List<Result> out = new ArrayList<>(s.history);
        int i = 0;
        for (Pair p : s.pairs) {
            if (p.b != null && p.score != null) out.add(new Result(i++, s.round, p.a, p.b, p.score));
        }
        return out;
    }

    static List<String[]> playedOf(Salle s) {
        List<String[]> out = new ArrayList<>();
        for (Result r : s.history) out.add(new String[] { r.a, r.b });
        for (Pair p : s.pairs) if (p.b != null) out.add(new String[] { p.a, p.b });
        return out;
    }

    static boolean allScored(Salle s) {
        for (Pair p : s.pairs) if (p.b != null && p.score == null) return false;
        return true;
    }

    /** Vue envoyée aux clients (même forme que salleHost.js snapshot). */
    Map<String, Object> snapshot(Salle s, long now) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", s.code);
        m.put("name", s.name);
        m.put("hostId", s.hostId);
        m.put("status", s.status);
        m.put("round", s.round);
        m.put("rounds", s.rounds);
        List<Object> players = new ArrayList<>();
        for (Player p : s.players) players.add(playerMap(p));
        m.put("players", players);
        List<Object> pairs = new ArrayList<>();
        for (Pair p : s.pairs) {
            Map<String, Object> pm = new LinkedHashMap<>();
            pm.put("a", p.a);
            pm.put("b", p.b);
            pm.put("score", p.score);
            pm.put("pending", p.pending);
            pm.put("by", p.by);
            pairs.add(pm);
        }
        m.put("pairs", pairs);
        m.put("calls", callMaps(s.calls));
        m.put("results", resultMaps(resultsOf(s)));
        List<Object> st = new ArrayList<>();
        for (Row r : standings(s.players, resultsOf(s))) st.add(rowMap(r));
        m.put("standings", st);
        m.put("timerEndsAt", s.timerEndsAt);
        m.put("serverNow", now);
        return m;
    }

    static Map<String, Object> playerMap(Player p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.id);
        m.put("name", p.name);
        m.put("host", p.host);
        m.put("joinedAt", p.joinedAt);
        return m;
    }

    static List<Object> resultMaps(List<Result> rs) {
        List<Object> out = new ArrayList<>();
        for (Result r : rs) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("i", r.i);
            m.put("round", r.round);
            m.put("a", r.a);
            m.put("b", r.b);
            m.put("score", r.score);
            out.add(m);
        }
        return out;
    }

    static Map<String, Object> rowMap(Row r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.id);
        m.put("name", r.name);
        m.put("pts", r.pts);
        m.put("w", r.w);
        m.put("l", r.l);
        m.put("d", r.d);
        m.put("gw", r.gw);
        m.put("gl", r.gl);
        m.put("opp", new ArrayList<Object>(r.opp));
        m.put("omw", r.omw);
        m.put("gwp", r.gwp);
        return m;
    }

    // ── routes (electron/server.cjs /api/salle/*) ─────────────────────────────

    /**
     * Traite une requête. `host`/`port` = adresse LAN du téléphone (QR de la salle créée).
     * Synchronisé : les requêtes arrivent de plusieurs threads.
     */
    public synchronized Response handle(String method, String path, Map<String, String> query,
                                        Map<String, Object> body, String host, int port, long now) {
        try {
            if ("/api/salle/creer".equals(path) && "POST".equals(method)) {
                if (body == null || !isValidId(body.get("hostId"))) return refused();
                if (salle != null && !"done".equals(salle.status)) closeSalle(salle, now); // remplacée
                Salle s = createSalle(str(body, "name"), (String) body.get("hostId"), str(body, "hostName"), now);
                salle = s;
                Map<String, Object> qr = new LinkedHashMap<>();
                qr.put("app", "riftmancer");
                qr.put("kind", "salle");
                qr.put("code", s.code);
                qr.put("host", host);
                qr.put("port", port);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("code", s.code);
                out.put("host", host);
                out.put("port", port);
                out.put("qr", Json.write(qr));
                out.put("salle", snapshot(s, now));
                return new Response(200, out);
            }

            if ("/api/salle/etat".equals(path) && "GET".equals(method)) {
                String code = query.get("code");
                if (!isValidCode(code) || salle == null || !salle.code.equals(code)) return refused();
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("salle", snapshot(salle, now));
                out.put("me", query.get("joueur"));
                return new Response(200, out);
            }

            if (!"POST".equals(method)) return refused();

            // Toutes les autres routes POST exigent le code de la salle en cours.
            if (body == null || !isValidCode(body.get("code")) || salle == null || !salle.code.equals(body.get("code"))) {
                return refused();
            }

            if ("/api/salle/rejoindre".equals(path)) {
                Player p = addPlayer(salle, str(body, "id"), str(body, "name"), now);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("player", playerMap(p));
                out.put("salle", snapshot(salle, now));
                return new Response(200, out);
            }

            if ("/api/salle/quitter".equals(path)) {
                removePlayer(salle, str(body, "id"), now);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                if (salle.players.isEmpty()) {
                    salle = null;
                    out.put("salle", null);
                } else {
                    out.put("salle", snapshot(salle, now));
                }
                return new Response(200, out);
            }

            boolean hostOnly = salle.hostId.equals(body.get("hostId"));
            if ("/api/salle/demarrer".equals(path)) {
                if (!hostOnly) return refused();
                startRound(salle, now);
                return ok(snapshot(salle, now));
            }
            if ("/api/salle/ronde".equals(path)) {
                if (!hostOnly) return refused();
                nextRound(salle, now);
                return ok(snapshot(salle, now));
            }
            if ("/api/salle/resultat".equals(path)) {
                reportScore(salle, body.get("match"), str(body, "score"), str(body, "by"), now);
                return ok(snapshot(salle, now));
            }
            if ("/api/salle/confirmer".equals(path)) {
                confirmScore(salle, body.get("match"), str(body, "by"), !Boolean.FALSE.equals(body.get("ok")), now);
                return ok(snapshot(salle, now));
            }
            if ("/api/salle/appel".equals(path)) {
                callJudge(salle, str(body, "by"), now);
                return ok(snapshot(salle, now));
            }
            if ("/api/salle/appel-fin".equals(path)) {
                endCall(salle, body.get("match"), str(body, "by"), now);
                return ok(snapshot(salle, now));
            }
            if ("/api/salle/terminer".equals(path)) {
                if (!hostOnly) return refused();
                closeSalle(salle, now);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("salle", snapshot(salle, now));
                out.put("results", resultMaps(resultsOf(salle)));
                return new Response(200, out);
            }
            if ("/api/salle/supprimer".equals(path)) {
                if (!hostOnly) return refused();
                salle = null;
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                return new Response(200, out);
            }
            return refused();
        } catch (HostError e) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("error", e.code);
            out.put("message", e.getMessage());
            return new Response(409, out);
        }
    }

    // ── sauvegarde (la salle survit à un arrêt du processus, comme sur PC) ─────

    /** La salle en JSON, ou null s'il n'y en a pas. */
    public synchronized String serialize() {
        if (salle == null) return null;
        Salle s = salle;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", s.code);
        m.put("name", s.name);
        m.put("hostId", s.hostId);
        m.put("seed", s.seed);
        m.put("status", s.status);
        List<Object> players = new ArrayList<>();
        for (Player p : s.players) players.add(playerMap(p));
        m.put("players", players);
        m.put("rounds", s.rounds);
        m.put("round", s.round);
        List<Object> pairs = new ArrayList<>();
        for (Pair p : s.pairs) {
            Map<String, Object> pm = new LinkedHashMap<>();
            pm.put("a", p.a);
            pm.put("b", p.b);
            pm.put("score", p.score);
            pm.put("pending", p.pending);
            pm.put("by", p.by);
            pairs.add(pm);
        }
        m.put("pairs", pairs);
        m.put("calls", callMaps(s.calls));
        m.put("history", resultMaps(s.history));
        m.put("timerEndsAt", s.timerEndsAt);
        m.put("createdAt", s.createdAt);
        m.put("updatedAt", s.updatedAt);
        m.put("closedAt", s.closedAt);
        return Json.write(m);
    }

    /**
     * Reprend une salle sauvegardée. Texte illisible ou salle terminée : pas de salle
     * (comme electron/server.cjs). Retourne true si une salle est reprise.
     */
    public synchronized boolean restore(String text) {
        salle = null;
        try {
            Map<String, Object> m = Json.parseObject(text);
            if (m == null || !isValidCode(m.get("code")) || !isValidId(m.get("hostId"))) return false;
            String status = str(m, "status");
            if (!"lobby".equals(status) && !"running".equals(status)) return false;
            Salle s = new Salle();
            s.code = (String) m.get("code");
            s.name = str(m, "name");
            s.hostId = (String) m.get("hostId");
            s.seed = str(m, "seed");
            s.status = status;
            for (Map<?, ?> p : maps(m.get("players"), MAX_PLAYERS)) {
                s.players.add(new Player((String) p.get("id"), (String) p.get("name"),
                        Boolean.TRUE.equals(p.get("host")), num(p.get("joinedAt"))));
            }
            if (s.players.isEmpty()) return false;
            s.rounds = (int) num(m.get("rounds"));
            s.round = (int) num(m.get("round"));
            for (Map<?, ?> p : maps(m.get("pairs"), MAX_PLAYERS)) {
                Pair pair = new Pair((String) p.get("a"), (String) p.get("b"));
                pair.score = (String) p.get("score");
                pair.pending = (String) p.get("pending");
                pair.by = (String) p.get("by");
                s.pairs.add(pair);
            }
            if (m.get("calls") != null) { // absent des sauvegardes d'avant les appels arbitre
                for (Map<?, ?> c : maps(m.get("calls"), MAX_PLAYERS)) {
                    s.calls.add(new Call((int) num(c.get("match")), (String) c.get("by"), num(c.get("at")), (String) c.get("reason")));
                }
            }
            for (Map<?, ?> r : maps(m.get("history"), 500)) {
                s.history.add(new Result((int) num(r.get("i")), (int) num(r.get("round")),
                        (String) r.get("a"), (String) r.get("b"), (String) r.get("score")));
            }
            s.timerEndsAt = m.get("timerEndsAt") == null ? null : num(m.get("timerEndsAt"));
            s.createdAt = num(m.get("createdAt"));
            s.updatedAt = num(m.get("updatedAt"));
            salle = s;
            return true;
        } catch (RuntimeException e) {
            return false; // sauvegarde abîmée : on repart sans salle
        }
    }

    private static long num(Object o) {
        return ((Number) o).longValue();
    }

    private static List<Map<?, ?>> maps(Object o, int max) {
        List<?> list = (List<?>) o;
        if (list.size() > max) throw new IllegalArgumentException("trop long");
        List<Map<?, ?>> out = new ArrayList<>();
        for (Object e : list) out.add((Map<?, ?>) e);
        return out;
    }

    /** Efface la salle (arrêt du serveur). */
    public synchronized void clear() {
        salle = null;
    }

    private static Response ok(Map<String, Object> salleSnapshot) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("salle", salleSnapshot);
        return new Response(200, out);
    }

    private static Response refused() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("error", "not found");
        return new Response(404, out);
    }

    private static String str(Map<String, Object> body, String key) {
        Object v = body.get(key);
        return v instanceof String ? (String) v : null;
    }

    // ── règles de salle (salleHost.js) ────────────────────────────────────────

    Salle createSalle(String name, String hostId, String hostName, long now) {
        if (!isValidId(hostId)) throw new HostError("bad-host", "host id invalide");
        byte[] b = new byte[CODE_LEN];
        rnd.nextBytes(b);
        Salle s = new Salle();
        s.code = genCode(b);
        s.name = cleanName(name, "Soirée");
        s.hostId = hostId;
        s.seed = "salle|" + now;
        s.players.add(new Player(hostId, cleanName(hostName, "Hôte"), true, now));
        s.rounds = 0;
        s.createdAt = now;
        s.updatedAt = now;
        return s;
    }

    Player addPlayer(Salle s, String id, String name, long now) {
        if (s.status.equals("lobby") == false) throw new HostError("locked", "salle verrouillée");
        if (!isValidId(id)) throw new HostError("bad-id", "id invalide");
        for (Player p : s.players) if (p.id.equals(id)) return p; // idempotent
        if (s.players.size() >= MAX_PLAYERS) throw new HostError("full", "salle pleine");
        Player p = new Player(id, cleanName(name, "J" + (s.players.size() + 1)), false, now);
        s.players.add(p);
        s.updatedAt = now;
        return p;
    }

    void removePlayer(Salle s, String id, long now) {
        if (!"lobby".equals(s.status)) throw new HostError("locked", "salle verrouillée");
        if (id != null && id.equals(s.hostId)) throw new HostError("host", "l’hôte ne quitte pas");
        Player found = null;
        for (Player p : s.players) if (p.id.equals(id)) found = p;
        if (found == null) throw new HostError("no-player", "joueur inconnu");
        s.players.remove(found);
        s.updatedAt = now;
    }

    void startRound(Salle s, long now) {
        if (!"lobby".equals(s.status)) throw new HostError("locked", "salle verrouillée");
        if (s.players.size() < 2) throw new HostError("too-few", "2 joueurs minimum");
        List<String> ids = new ArrayList<>();
        for (Player p : s.players) ids.add(p.id);
        List<Pair> pairs = pairRound(ids, new ArrayList<String[]>(), new HashMap<String, Integer>(), 0, s.seed);
        s.rounds = proposeRounds(s.players.size());
        s.status = "running";
        s.round = 0;
        s.pairs.clear();
        s.pairs.addAll(pairs);
        s.calls.clear();
        s.timerEndsAt = now + ROUND_MS;
        s.updatedAt = now;
    }

    void reportScore(Salle s, Object match, String score, String by, long now) {
        int i = matchOf(s, match);
        Pair p = s.pairs.get(i);
        if (score == null || !BO3.contains(score)) throw new HostError("bad-score", "score Bo3 attendu");
        boolean host = s.hostId.equals(by);
        if (!inMatch(p, by) && !host) throw new HostError("not-in-match", "pas un joueur de ce match");
        if (p.score != null && !host) throw new HostError("done", "résultat déjà confirmé");
        if (inMatch(p, by) && !(host && p.score != null)) { // à confirmer par l'adversaire
            p.score = null;
            p.pending = score;
        } else {
            p.score = score;
            p.pending = null;
            dropCalls(s, i, true);
        }
        p.by = by;
        s.updatedAt = now;
    }

    void confirmScore(Salle s, Object match, String by, boolean accept, long now) {
        int i = matchOf(s, match);
        Pair p = s.pairs.get(i);
        if (p.pending == null) throw new HostError("nothing", "aucun résultat à confirmer");
        boolean host = s.hostId.equals(by);
        if (!host && !(inMatch(p, by) && !by.equals(p.by))) throw new HostError("not-in-match", "à l’adversaire de confirmer");
        if (accept) {
            p.score = p.pending;
            p.pending = null;
            dropCalls(s, i, true);
        } else {
            p.pending = null;
            p.by = null;
            if (host) dropCalls(s, i, true);
            else {
                dropCalls(s, i, false);
                s.calls.add(new Call(i, by, now, "dispute"));
            }
        }
        s.updatedAt = now;
    }

    void callJudge(Salle s, String by, long now) {
        if (!"running".equals(s.status)) throw new HostError("locked", "pas de ronde en cours");
        int i = -1;
        for (int k = 0; k < s.pairs.size(); k++) {
            if (s.pairs.get(k).b != null && inMatch(s.pairs.get(k), by)) { i = k; break; }
        }
        if (i < 0) throw new HostError("no-match", "match inconnu");
        for (Call c : s.calls) if (c.match == i) return;
        s.calls.add(new Call(i, by, now, "call"));
        s.updatedAt = now;
    }

    void endCall(Salle s, Object match, String by, long now) {
        int i = matchOf(s, match);
        if (!inMatch(s.pairs.get(i), by) && !s.hostId.equals(by)) throw new HostError("not-in-match", "pas un joueur de ce match");
        dropCalls(s, i, false);
        s.updatedAt = now;
    }

    /** Index de la paire n° `match` de la ronde en cours (hors bye). */
    private static int matchOf(Salle s, Object match) {
        if (!"running".equals(s.status)) throw new HostError("locked", "pas de ronde en cours");
        int i = indexOf(match, s.pairs.size());
        if (i < 0 || s.pairs.get(i).b == null) throw new HostError("no-match", "match inconnu");
        return i;
    }

    private static boolean inMatch(Pair p, String id) {
        return id != null && (id.equals(p.a) || id.equals(p.b));
    }

    /** Retire les appels de la table (`disputesOnly` : seulement la contestation). */
    private static void dropCalls(Salle s, int match, boolean disputesOnly) {
        for (int k = s.calls.size() - 1; k >= 0; k--) {
            Call c = s.calls.get(k);
            if (c.match == match && (!disputesOnly || "dispute".equals(c.reason))) s.calls.remove(k);
        }
    }

    static List<Object> callMaps(List<Call> calls) {
        List<Object> out = new ArrayList<>();
        for (Call c : calls) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("match", c.match);
            m.put("by", c.by);
            m.put("at", c.at);
            m.put("reason", c.reason);
            out.add(m);
        }
        return out;
    }

    /** Index entier valide (nombre ou chaîne numérique), sinon -1. */
    static int indexOf(Object match, int size) {
        double d;
        if (match instanceof Number) d = ((Number) match).doubleValue();
        else if (match instanceof String) {
            try { d = Double.parseDouble((String) match); } catch (NumberFormatException e) { return -1; }
        } else return -1;
        if (d != Math.floor(d) || d < 0 || d >= size) return -1;
        return (int) d;
    }

    void nextRound(Salle s, long now) {
        if (!"running".equals(s.status)) throw new HostError("locked", "pas de ronde en cours");
        if (!allScored(s)) throw new HostError("pending", "résultats manquants");
        if (s.round + 1 >= s.rounds) throw new HostError("last", "dernière ronde");
        // Classement et matchs joués calculés AVANT la mise à jour de l'historique (comme salleHost.js).
        Map<String, Integer> pts = new HashMap<>();
        for (Row r : standings(s.players, resultsOf(s))) pts.put(r.id, r.pts);
        List<String> ids = new ArrayList<>();
        for (Player p : s.players) ids.add(p.id);
        List<Pair> pairs = pairRound(ids, playedOf(s), pts, s.round + 1, s.seed);
        List<Result> add = resultsOf(s);
        // Les matchs notés de la ronde courante deviennent l'historique.
        s.history.clear();
        s.history.addAll(add);
        s.round = s.round + 1;
        s.pairs.clear();
        s.pairs.addAll(pairs);
        s.calls.clear();
        s.timerEndsAt = now + ROUND_MS;
        s.updatedAt = now;
    }

    void closeSalle(Salle s, long now) {
        // Les résultats saisis et jamais contestés sont comptés.
        for (Pair p : s.pairs) {
            if (p.pending != null) {
                p.score = p.pending;
                p.pending = null;
            }
        }
        s.calls.clear();
        s.status = "done";
        s.closedAt = now;
        s.updatedAt = now;
    }

    // ── requête HTTP → paramètres ─────────────────────────────────────────────

    /** « a=1&b=x%20y » → Map (décodage URL). */
    public static Map<String, String> parseQuery(String q) {
        Map<String, String> out = new HashMap<>();
        if (q == null || q.isEmpty()) return out;
        for (String part : q.split("&")) {
            int eq = part.indexOf('=');
            try {
                String k = URLDecoder.decode(eq < 0 ? part : part.substring(0, eq), StandardCharsets.UTF_8.name());
                String v = eq < 0 ? "" : URLDecoder.decode(part.substring(eq + 1), StandardCharsets.UTF_8.name());
                out.put(k, v);
            } catch (Exception ignored) {
                // paramètre mal formé : ignoré
            }
        }
        return out;
    }
}
