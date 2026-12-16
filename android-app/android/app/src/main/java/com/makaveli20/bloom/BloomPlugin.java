package com.makaveli20.bloom;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Small native bridge for the web app: feeds the home screen widget, opens the right system settings pages,
 * and tells the page when it was opened from the widget (event "action": today, school, focus or newtask).
 */
@CapacitorPlugin(name = "Bloom")
public class BloomPlugin extends Plugin {

    static final String EXTRA_ACTION = "bloom_action";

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
        String action = intent.getStringExtra(EXTRA_ACTION);
        if (action == null) return;
        // only once: the same intent can be handed over again when the activity is recreated
        intent.removeExtra(EXTRA_ACTION);
        JSObject data = new JSObject();
        data.put("action", action);
        notifyListeners("action", data, true);
    }
}
