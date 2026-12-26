package com.riftmancer.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

/**
 * Service de premier plan (dataSync) : garde le serveur de salle (HostPlugin) vivant
 * quand l'écran est éteint ou l'appli en arrière-plan. Il ne fait aucun travail lui-même ;
 * il sert à empêcher Android de tuer le processus pendant une soirée.
 * Notification visible obligatoire (exigence Android) : « Salle de tournoi en cours ».
 */
public class HostService extends Service {
    static final String CHANNEL_ID = "riftmancer-host";
    static final int NOTIFICATION_ID = 4732;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannel();
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = open == null ? null : PendingIntent.getActivity(
            this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("RiftMancer")
            .setContentText("Salle de tournoi en cours sur ce téléphone")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setOngoing(true)
            .setContentIntent(pi)
            .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, n);
        }
        // Pas de relance seule : sans le plugin, il n'y aurait qu'une notification sans serveur.
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Salle de tournoi", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Le téléphone héberge une salle de tournoi sur le Wi-Fi");
        nm.createNotificationChannel(ch);
    }
}
