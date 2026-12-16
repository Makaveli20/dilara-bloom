package com.makaveli20.bloom;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Small native bridge for the web app: feeds the home screen widgets, opens the right system settings pages,
 * hands over the taps on reminder buttons made while the app was closed (BloomActionReceiver), sets up the
 * background check for Yağız's notes (BloomNotesWorker), and tells the page when it was opened from a widget or
 * from "Share" in another app (event "action": today, school, focus, newtask, or share with its text).
 */
@CapacitorPlugin(name = "Bloom")
public class BloomPlugin extends Plugin {

    static final String EXTRA_ACTION = "bloom_action";
    /** Bloom is on screen (the notes check then leaves new notes to the app). */
    static volatile boolean inForeground = false;

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        inForeground = true;
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        inForeground = false;
    }

    /**
     * Notes from Yağız while the app is closed: { space, project, strings: { note, task, surprise, surpriseBody,
     * special, together, channel }, lastAt?: the newest item the app has shown, kick?: check right away }.
     */
    @PluginMethod
    public void watchNotes(PluginCall call) {
        String space = call.getString("space");
        String project = call.getString("project");
        if (space == null || space.isEmpty() || project == null || project.isEmpty()) {
            call.reject("space and project are required");
            return;
        }
        JSObject strings = call.getObject("strings");
        Double lastAt = call.getDouble("lastAt");
        Context ctx = getContext();
        BloomNotesWorker.configure(ctx, space, project, strings == null ? null : strings.toString(), lastAt == null ? 0 : lastAt.longValue());
        BloomNotesWorker.schedule(ctx, Boolean.TRUE.equals(call.getBoolean("kick", false)));
        call.resolve();
    }

    /** Unpaired: no more checks. */
    @PluginMethod
    public void unwatchNotes(PluginCall call) {
        BloomNotesWorker.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void updateWidget(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("data is required");
            return;
        }
        BloomWidget.save(getContext(), data);
        BloomWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void widgetInfo(PluginCall call) {
        Context ctx = getContext();
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        JSObject ret = new JSObject();
        ret.put("count", mgr.getAppWidgetIds(new ComponentName(ctx, BloomWidget.class)).length);
        ret.put("canPin", Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr.isRequestPinAppWidgetSupported());
        call.resolve(ret);
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        Context ctx = getContext();
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        boolean asked = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr.isRequestPinAppWidgetSupported()) {
            asked = mgr.requestPinAppWidget(new ComponentName(ctx, BloomWidget.class), null, null);
        }
        JSObject ret = new JSObject();
        ret.put("value", asked);
        call.resolve(ret);
    }

    /** Reminder buttons pressed while the app was closed: [{a: "done", key, at}], oldest first. Emptied by the call. */
    @PluginMethod
    public void takeActions(PluginCall call) {
        JSONArray list = BloomActionReceiver.takeInbox(getContext());
        JSObject ret = new JSObject();
        try {
            ret.put("actions", new JSArray(list.toString()));
        } catch (Exception e) {
            ret.put("actions", new JSArray());
        }
        call.resolve(ret);
    }

    /** Reminders waiting to come back after "In 10 min": [{id, key, at}]. */
    @PluginMethod
    public void snoozes(PluginCall call) {
        JSONObject all = BloomActionReceiver.snoozes(getContext());
        JSArray out = new JSArray();
        Iterator<String> it = all.keys();
        while (it.hasNext()) {
            String id = it.next();
            JSONObject s = all.optJSONObject(id);
            if (s == null) continue;
            JSObject o = new JSObject();
            o.put("id", Integer.parseInt(id));
            o.put("key", s.optString("key", ""));
            o.put("at", s.optLong("at", 0));
            out.put(o);
        }
        JSObject ret = new JSObject();
        ret.put("snoozes", out);
        call.resolve(ret);
    }

    /** Drops snoozed reminders whose task was done or deleted in the app meanwhile. */
    @PluginMethod
    public void dropSnoozes(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                int id = ids.optInt(i, Integer.MIN_VALUE);
                if (id != Integer.MIN_VALUE) BloomActionReceiver.removeSnooze(getContext(), id);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Context ctx = getContext();
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
        if (!start(i)) {
            start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName())));
        }
        call.resolve();
    }

    @PluginMethod
    public void batteryStatus(PluginCall call) {
        Context ctx = getContext();
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        JSObject ret = new JSObject();
        ret.put("unrestricted", pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName()));
        call.resolve(ret);
    }

    /** Asks Android to stop putting Bloom to sleep, so reminders are never held back by battery saving. */
    @PluginMethod
    public void requestUnrestrictedBattery(PluginCall call) {
        Context ctx = getContext();
        Intent ask = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.getPackageName()));
        if (!start(ask)) {
            start(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        }
        call.resolve();
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            call.reject("only web links");
            return;
        }
        if (start(new Intent(Intent.ACTION_VIEW, Uri.parse(url)))) call.resolve();
        else call.reject("no app can open this link");
    }

    private boolean start(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null) return;
        if (Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            if (text == null) text = "";
            if (subject != null && !subject.isEmpty() && !text.contains(subject)) text = text.isEmpty() ? subject : subject + "\n" + text;
            // only once: the same intent can be handed over again when the activity is recreated
            intent.setAction(Intent.ACTION_MAIN);
            intent.removeExtra(Intent.EXTRA_TEXT);
            intent.removeExtra(Intent.EXTRA_SUBJECT);
            text = text.trim();
            if (text.isEmpty()) return;
            JSObject data = new JSObject();
            data.put("action", "share");
            data.put("text", text.length() > 2000 ? text.substring(0, 2000) : text);
            notifyListeners("action", data, true);
            return;
        }
        String action = intent.getStringExtra(EXTRA_ACTION);
        if (action == null) return;
        // only once: the same intent can be handed over again when the activity is recreated
        intent.removeExtra(EXTRA_ACTION);
        JSObject data = new JSObject();
        data.put("action", action);
        notifyListeners("action", data, true);
    }
}
