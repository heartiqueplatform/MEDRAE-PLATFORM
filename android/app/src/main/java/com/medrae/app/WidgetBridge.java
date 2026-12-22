package com.medrae.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridge extends Plugin {

    @PluginMethod
    public void setData(PluginCall call) {
        String widget = call.getString("widget", "");
        String title  = call.getString("title", "");
        String body   = call.getString("body", "");
        String sub    = call.getString("sub", "");

        SharedPreferences prefs = getContext()
            .getSharedPreferences("widget_prefs", Context.MODE_PRIVATE);

        prefs.edit()
            .putString(widget + "_title", title)
            .putString(widget + "_body",  body)
            .putString(widget + "_sub",   sub)
            .putLong(widget + "_ts", System.currentTimeMillis())
            .apply();

        CountdownWidget.refreshAll(getContext());
        TriviaWidget.refreshAll(getContext());

        call.resolve();
    }

    @PluginMethod
    public void setOngoing(PluginCall call) {
        String title = call.getString("title", "Medrae");
        String body  = call.getString("body",  "Running");

        android.content.Intent intent = new android.content.Intent(
            getContext(), OngoingService.class
        );
        intent.putExtra("title", title);
        intent.putExtra("body",  body);

        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                getContext().startForegroundService(intent);
            } else {
                getContext().startService(intent);
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void stopOngoing(PluginCall call) {
        try {
            getContext().stopService(
                new android.content.Intent(getContext(), OngoingService.class)
            );
        } catch (Exception ignored) {
        }
        call.resolve();
    }
}