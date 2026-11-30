package com.riftmancer.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Prototype « hébergement téléphone » (archive/maquettes/ETUDE-hebergement-telephone.md § 6).
 *
 * Serveur HTTP minimal sur le Wi-Fi local, sans dépendance externe. Chaque requête
 * est transmise à JavaScript (événement « request » : { id, method, path, query, body }),
 * et JavaScript répond par respond({ id, status, body }). Pas de logique métier ici.
 *
 * Limites du prototype : pas de service de premier plan (le serveur s'arrête si
 * l'appli est tuée), pas de limitation de débit, délai de réponse 5 s (504 au-delà).
 */
@CapacitorPlugin(name = "RiftboundHost")
public class HostPlugin extends Plugin {
    private static final int MAX_HEADER = 16 * 1024;
    private static final int MAX_BODY = 64 * 1024;
    private static final long TIMEOUT_MS = 5000;

    private final Map<String, CompletableFuture<JSObject>> pending = new ConcurrentHashMap<>();
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    private volatile ServerSocket server;
    private volatile boolean running;

    @PluginMethod
    public void start(PluginCall call) {
        if (running) {
            call.resolve(info());
            return;
        }
        int port = call.getInt("port", 0);
        try {
            ServerSocket ss = new ServerSocket();
            ss.setReuseAddress(true);
            ss.bind(new java.net.InetSocketAddress(port));
            server = ss;
            running = true;
            Thread acceptor = new Thread(this::acceptLoop, "riftmancer-host");
            acceptor.setDaemon(true);
            acceptor.start();
            call.resolve(info());
        } catch (IOException e) {
            call.reject("start-failed", "start-failed", e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        running = false;
        ServerSocket ss = server;
        server = null;
        if (ss != null) {
            try { ss.close(); } catch (IOException ignored) { }
        }
        call.resolve();
    }

    /** JavaScript répond à une requête reçue (id fourni dans l'événement « request »). */
    @PluginMethod
    public void respond(PluginCall call) {
        CompletableFuture<JSObject> waiting = pending.remove(call.getString("id", ""));
        if (waiting == null) {
            call.reject("unknown-request");
            return;
        }
        JSObject out = new JSObject();
        out.put("status", call.getInt("status", 500));
        out.put("body", call.getString("body", ""));
        waiting.complete(out);
        call.resolve();
    }

    private JSObject info() {
        JSObject o = new JSObject();
        o.put("port", server != null ? server.getLocalPort() : 0);
        o.put("host", lanAddress());
        return o;
    }

    /** Première adresse IPv4 non locale (même logique que server.cjs lanAddress). */
    static String lanAddress() {
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            if (nis == null) return null;
            for (NetworkInterface ni : Collections.list(nis)) {
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!a.isLoopbackAddress() && a.getAddress().length == 4) return a.getHostAddress();
                }
            }
        } catch (IOException ignored) { }
        return null;
    }

    private void acceptLoop() {
        while (running) {
            ServerSocket ss = server;
            if (ss == null) return;
            try {
                Socket s = ss.accept();
                pool.execute(() -> handle(s));
            } catch (IOException e) {
                if (!running) return;
            }
        }
    }

    private void handle(Socket s) {
        try (Socket sock = s) {
            sock.setSoTimeout((int) TIMEOUT_MS);
            InputStream in = sock.getInputStream();
            OutputStream out = sock.getOutputStream();

            String head = readHead(in);
            if (head == null) { write(out, 400, "{\"error\":\"bad request\"}"); return; }
            String[] lines = head.split("\r\n");
            String[] start = lines[0].split(" ");
            if (start.length < 2) { write(out, 400, "{\"error\":\"bad request\"}"); return; }
            String method = start[0];
            String target = start[1];
            int q = target.indexOf('?');
            String path = q < 0 ? target : target.substring(0, q);
            String query = q < 0 ? "" : target.substring(q + 1);

            int len = 0;
            for (int i = 1; i < lines.length; i++) {
                int c = lines[i].indexOf(':');
                if (c > 0 && lines[i].substring(0, c).trim().equalsIgnoreCase("Content-Length")) {
                    try { len = Integer.parseInt(lines[i].substring(c + 1).trim()); } catch (NumberFormatException ignored) { }
                }
            }
            if (len < 0 || len > MAX_BODY) { write(out, 413, "{\"error\":\"too large\"}"); return; }
            String body = readBody(in, len);

            if (method.equals("OPTIONS")) { write(out, 204, ""); return; }

            String id = UUID.randomUUID().toString();
            CompletableFuture<JSObject> waiting = new CompletableFuture<>();
            pending.put(id, waiting);
            JSObject ev = new JSObject();
            ev.put("id", id);
            ev.put("method", method);
            ev.put("path", path);
            ev.put("query", query);
            ev.put("body", body);
            getActivity().runOnUiThread(() -> notifyListeners("request", ev));

            try {
                JSObject r = waiting.get(TIMEOUT_MS, TimeUnit.MILLISECONDS);
                write(out, r.getInteger("status", 500), r.getString("body", ""));
            } catch (java.util.concurrent.TimeoutException e) {
                pending.remove(id);
                write(out, 504, "{\"error\":\"timeout\"}");
            }
        } catch (SocketTimeoutException e) {
            // client lent : on ferme sans répondre
        } catch (Exception e) {
            // requête illisible ou interrompue : rien à ajouter, la connexion se ferme
        }
    }

    private static String readHead(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int prev3 = 0, b;
        while ((b = in.read()) != -1) {
            buf.write(b);
            if (buf.size() > MAX_HEADER) return null;
            // fin des en-têtes : \r\n\r\n
            if ((prev3 << 8 | b) == 0x0D0A0D0A) break;
            prev3 = ((prev3 << 8) | b) & 0xFFFFFF;
        }
        String s = buf.toString(StandardCharsets.ISO_8859_1.name());
        int end = s.indexOf("\r\n\r\n");
        return end < 0 ? null : s.substring(0, end);
    }

    private static String readBody(InputStream in, int len) throws IOException {
        if (len <= 0) return "";
        byte[] data = new byte[len];
        int off = 0;
        while (off < len) {
            int n = in.read(data, off, len - off);
            if (n < 0) break;
            off += n;
        }
        return new String(data, 0, off, StandardCharsets.UTF_8);
    }

    private static void write(OutputStream out, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        String reason = status == 200 ? "OK" : status == 204 ? "No Content" : status == 404 ? "Not Found"
            : status == 409 ? "Conflict" : status == 413 ? "Payload Too Large" : status == 504 ? "Gateway Timeout"
            : status == 400 ? "Bad Request" : "Error";
        // CORS : l'app (origine http://localhost de la WebView) lit les réponses des autres téléphones.
        String head = "HTTP/1.1 " + status + " " + reason + "\r\n"
            + "Access-Control-Allow-Origin: *\r\n"
            + "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
            + "Access-Control-Allow-Headers: Content-Type\r\n"
            + "Content-Type: application/json; charset=utf-8\r\n"
            + "Cache-Control: no-store\r\n"
            + "Content-Length: " + bytes.length + "\r\n"
            + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.ISO_8859_1));
        out.write(bytes);
        out.flush();
    }
}
