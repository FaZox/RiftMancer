package com.riftmancer.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Notifications locales « nouvelle banlist / règles » (src/lib/actusNotify.js) :
 * la toucher ouvre l'appli et émet l'événement « open ». Rappels programmés « à
 * rendre » des emprunts (src/lib/loanReminders.js, voir ReminderReceiver) :
 * la toucher émet « openLoans ».
 */
@CapacitorPlugin(name = "RiftboundNotify",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class NotifyPlugin extends Plugin {
    private static final String CHANNEL_ID = "riftmancer-actus";
    private static final String EXTRA = "riftmancer.actus";

    @Override
    public void load() {
        opened(getActivity().getIntent()); // appli lancée par la notification
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        opened(intent);
    }

    private void opened(Intent intent) {
        if (intent == null) return;
        if (intent.getBooleanExtra(EXTRA, false)) {
            intent.removeExtra(EXTRA);
            notifyListeners("open", new JSObject(), true); // gardé jusqu'à ce que la page écoute
        }
        if (intent.getBooleanExtra(ReminderReceiver.EXTRA_LOANS, false)) {
            intent.removeExtra(ReminderReceiver.EXTRA_LOANS);
            notifyListeners("openLoans", new JSObject(), true);
        }
    }

    /** Remplace tous les rappels programmés : [{ id, at, title, body }]. */
    @PluginMethod
    public void sync(PluginCall call) {
        JSArray list = call.getArray("reminders", new JSArray());
        ReminderReceiver.replace(getContext(), list.toString());
        // La permission n'est demandée que lorsqu'il y a un rappel à montrer
        if (list.length() > 0 && Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterSyncPermission");
            return;
        }
        call.resolve();
    }

    @PermissionCallback
    private void afterSyncPermission(PluginCall call) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) call.resolve();
        else call.reject("denied");
    }

    @PluginMethod
    public void show(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        }
        post(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) post(call);
        else call.reject("denied");
    }

    private void post(PluginCall call) {
        String title = call.getString("title", "RiftMancer");
        String body = call.getString("body", "");
        Context ctx = getContext();
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (nm == null || open == null) {
            call.reject("unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL_ID, "Banlist et règles", NotificationManager.IMPORTANCE_DEFAULT));
        }
        int id = (title + body).hashCode();
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra(EXTRA, true);
        PendingIntent pi = PendingIntent.getActivity(ctx, id, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        nm.notify(id, new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build());
        call.resolve();
    }
}
