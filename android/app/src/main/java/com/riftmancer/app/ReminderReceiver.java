package com.riftmancer.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Rappels « à rendre » des emprunts (Bourse du Cercle). La liste voulue est gardée
 * dans les préférences ; une alarme (non exacte) par rappel, reprogrammée au
 * redémarrage du téléphone.
 */
public class ReminderReceiver extends BroadcastReceiver {
    static final String EXTRA_LOANS = "riftmancer.loans";
    private static final String ACTION = "com.riftmancer.app.LOAN_REMINDER";
    private static final String PREFS = "riftmancer-reminders";
    private static final String KEY = "list";
    private static final String CHANNEL_ID = "riftmancer-prets";

    /** Annule les anciennes alarmes, garde et programme la nouvelle liste. */
    static void replace(Context ctx, String json) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONArray old = parse(prefs.getString(KEY, "[]"));
        for (int i = 0; i < old.length(); i++) {
            JSONObject r = old.optJSONObject(i);
            if (r != null) am.cancel(alarm(ctx, r));
        }
        prefs.edit().putString(KEY, json).apply();
        schedule(ctx, parse(json));
    }

    private static void schedule(Context ctx, JSONArray list) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length(); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r != null && r.optLong("at") > now) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.optLong("at"), alarm(ctx, r));
        }
    }

    private static JSONArray parse(String json) {
        try {
            return new JSONArray(json);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static PendingIntent alarm(Context ctx, JSONObject r) {
        Intent i = new Intent(ctx, ReminderReceiver.class).setAction(ACTION)
            .putExtra("id", r.optInt("id"))
            .putExtra("title", r.optString("title"))
            .putExtra("body", r.optString("body"));
        return PendingIntent.getBroadcast(ctx, r.optInt("id"), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            schedule(ctx, parse(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]")));
            return;
        }
        if (!ACTION.equals(intent.getAction())) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (nm == null || open == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL_ID, "Prêts à rendre", NotificationManager.IMPORTANCE_DEFAULT));
        }
        int id = intent.getIntExtra("id", 0);
        String body = intent.getStringExtra("body");
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra(EXTRA_LOANS, true);
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            nm.notify(id, new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setContentTitle(intent.getStringExtra("title"))
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build());
        } catch (SecurityException e) {
            // notifications refusées
        }
    }
}
