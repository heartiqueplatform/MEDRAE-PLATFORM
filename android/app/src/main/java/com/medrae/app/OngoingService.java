package com.medrae.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public class OngoingService extends Service {

    private static final String CHANNEL_ID = "ongoing_channel";
    private static final int NOTIF_ID = 9001;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = intent != null ? intent.getStringExtra("title") : "Medrae";
        String body  = intent != null ? intent.getStringExtra("body")  : "Running";

        createChannel();

        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = null;
        if (launch != null) {
            launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            pi = PendingIntent.getActivity(
                this,
                2,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
        }

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(body)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setOngoing(true)              // ← can't be swiped away
            .setOnlyAlertOnce(true)        // ← don't vibrate/sound on every update
            .setPriority(NotificationCompat.PRIORITY_LOW) // top of shade, quiet
            .setContentIntent(pi)
            .build();

        // ★ startForeground makes it stick and gives it the "pinned" position
        startForeground(NOTIF_ID, notif);
        return START_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Ongoing status",
                NotificationManager.IMPORTANCE_LOW   // LOW = silent, but still at top
            );
            ch.setDescription("Always-visible status (countdown, etc.)");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}