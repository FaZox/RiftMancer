package com.riftmancer.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Serveur de la salle hébergée par le téléphone (ETUDE-hebergement-telephone.md).
 *
 * Serveur HTTP minimal sur le Wi-Fi (ServerSocket, sans dépendance). Les routes
 * /api/salle/* sont traitées par SalleHost, en Java : aucune WebView dans la boucle,
 * donc le serveur répond écran éteint. Limite : 120 requêtes/min par adresse (429).
 * Service de premier plan (HostService) pour garder le processus en vie.
 */
@CapacitorPlugin(name = "RiftboundHost")
public class HostPlugin extends Plugin {
    static final int DEFAULT_PORT = 47322;
    private static final int MAX_HEADER = 16 * 1024;
    private static final int MAX_BODY = 64 * 1024;
    private static final int SOCKET_TIMEOUT_MS = 5000;
    private static final int RATE_MAX = 120;
    private static final long RATE_WINDOW_MS = 60_000;

    private final SalleHost salle = new SalleHost();
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();
    private volatile ServerSocket server;
    private volatile boolean running;

    private static final String PREFS = "riftmancer-salle";
    private static final String PREF_SALLE = "salleActuelle";

    @Override
    public void load() {
        salle.restore(prefs().getString(PREF_SALLE, null));
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Écrit la salle sur le disque ; synchronisé pour garder l'ordre des écritures. */
    private synchronized void persist() {
        String text = salle.serialize();
        SharedPreferences.Editor e = prefs().edit();
        if (text == null) e.remove(PREF_SALLE);
        else e.putString(PREF_SALLE, text);
        e.commit();
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (running) {
            call.resolve(info());
            return;
        }
        int port = call.getInt("port", DEFAULT_PORT);
        try {
            ServerSocket ss = new ServerSocket();
            ss.setReuseAddress(true);
            ss.bind(new java.net.InetSocketAddress(port));
            server = ss;
            running = true;
            Thread acceptor = new Thread(this::acceptLoop, "riftmancer-host");
            acceptor.setDaemon(true);
            acceptor.start();
            // Service de premier plan : le processus survit à l'écran éteint (HostService).
            ContextCompat.startForegroundService(getContext(), new Intent(getContext(), HostService.class));
            if (Build.VERSION.SDK_INT >= 33
                    && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                       != PackageManager.PERMISSION_GRANTED) {
                // Sans permission, le service tourne mais sa notification reste masquée.
                ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4733);
            }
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
        getContext().stopService(new Intent(getContext(), HostService.class));
        hits.clear();
        salle.clear();
        persist();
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
            sock.setSoTimeout(SOCKET_TIMEOUT_MS);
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

            if (rateLimited(sock.getInetAddress().getHostAddress())) {
                write(out, 429, "{\"error\":\"too many attempts\"}");
                return;
            }

            int len = 0;
            for (int i = 1; i < lines.length; i++) {
                int c = lines[i].indexOf(':');
                if (c > 0 && lines[i].substring(0, c).trim().equalsIgnoreCase("Content-Length")) {
                    try { len = Integer.parseInt(lines[i].substring(c + 1).trim()); } catch (NumberFormatException ignored) { }
                }
            }
            if (len < 0 || len > MAX_BODY) { write(out, 413, "{\"error\":\"too large\"}"); return; }
            String bodyText = readBody(in, len);

            if (method.equals("OPTIONS")) { write(out, 204, ""); return; }

            Map<String, Object> body = bodyText.isEmpty() ? null : Json.parseObject(bodyText);
            SalleHost.Response r = salle.handle(method, path, SalleHost.parseQuery(query), body,
                    lanAddress(), server != null ? server.getLocalPort() : DEFAULT_PORT, System.currentTimeMillis());
            if (method.equals("POST") && r.status == 200) persist(); // avant de répondre
            write(out, r.status, Json.write(r.json));
        } catch (SocketTimeoutException e) {
            // client lent : on ferme sans répondre
        } catch (Exception e) {
            // requête illisible : la connexion se ferme
        }
    }

    /** Requêtes par adresse et par minute (pas de devinette de code en boucle). */
    private boolean rateLimited(String ip) {
        long now = System.currentTimeMillis();
        Deque<Long> d = hits.computeIfAbsent(ip, k -> new ArrayDeque<>());
        synchronized (d) {
            while (!d.isEmpty() && now - d.peekFirst() > RATE_WINDOW_MS) d.pollFirst();
            if (d.size() >= RATE_MAX) return true;
            d.addLast(now);
            return false;
        }
    }

    private static String readHead(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int last4 = 0;
        int b;
        while ((b = in.read()) != -1) {
            buf.write(b);
            if (buf.size() > MAX_HEADER) return null;
            last4 = (last4 << 8) | b;
            if (last4 == 0x0D0A0D0A) break; // fin des en-têtes : \r\n\r\n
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
            : status == 409 ? "Conflict" : status == 413 ? "Payload Too Large" : status == 429 ? "Too Many Requests"
            : status == 504 ? "Gateway Timeout" : status == 400 ? "Bad Request" : "Error";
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
