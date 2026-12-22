package com.medrae.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class TriviaWidget extends AppWidgetProvider {

    public static void refreshAll(Context ctx) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            ComponentName cn = new ComponentName(ctx, TriviaWidget.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids != null && ids.length > 0) {
                Intent intent = new Intent(ctx, TriviaWidget.class);
                intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
                ctx.sendBroadcast(intent);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        SharedPreferences prefs = ctx.getSharedPreferences("widget_prefs", Context.MODE_PRIVATE);

        String title = prefs.getString("trivia_title", "Daily MindRush");
        String body  = prefs.getString("trivia_body",  "Tap to play");
        String sub   = prefs.getString("trivia_sub",   "");

        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_trivia);
            v.setTextViewText(R.id.wt_title, title);
            v.setTextViewText(R.id.wt_body,  body);
            v.setTextViewText(R.id.wt_sub,   sub);

            // Tap widget → open the app
            Intent launch = ctx.getPackageManager()
                .getLaunchIntentForPackage(ctx.getPackageName());
            if (launch != null) {
                launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent pi = PendingIntent.getActivity(
                    ctx,
                    1,
                    launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                v.setOnClickPendingIntent(R.id.wt_body, pi);
                v.setOnClickPendingIntent(R.id.wt_title, pi);
            }

            mgr.updateAppWidget(id, v);
        }
    }
}