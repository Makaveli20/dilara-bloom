package com.makaveli20.bloom;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The buttons on Bloom's reminders, handled in the background so the app doesn't open:
 * - "bg-done": the task is done. Noted for the app (it applies it the next time it is opened), and the widget
 *   counts it right away.
 * - "bg-snooze": the reminder comes back in 10 minutes, with the same buttons. The app drops a waiting one when
 *   the task gets done in the meantime (BloomPlugin.dropSnoozes).
 *
 * The buttons come from @capacitor/local-notifications, changed at build time by scripts/patch-plugins.mjs so
 * that ids starting with "bg-" are sent here. The reminder's JSON (title, body, channelId, extra.key = the
 * app's reminder key, extra.acts = [[id, title], …]) arrives with the plugin's own extras.
 */
public class BloomActionReceiver extends BroadcastReceiver {

    static final String ACTION_BUTTON = "com.makaveli20.bloom.NOTIFICATION_ACTION";
    static final String ACTION_REPOST = "com.makaveli20.bloom.SNOOZE_REPOST";
    static final String PREFS = "bloom_actions";
    static final String KEY_INBOX = "inbox";
    static final String KEY_SNOOZES = "snoozes";
    // the plugin's own extra names (its object key really is spelled "Notfication")
    static final String K_ID = "LocalNotificationId";
    static final String K_ACTION = "LocalNotificationUserAction";
    static final String K_OBJ = "LocalNotficationObject";
    static final long SNOOZE_MS = 10 * 60 * 1000L;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent == null) return;
        int nid = intent.getIntExtra(K_ID, Integer.MIN_VALUE);
        if (nid == Integer.MIN_VALUE) return;
        if (ACTION_REPOST.equals(intent.getAction())) {
            repost(ctx, nid);
            return;
        }
        String act = intent.getStringExtra(K_ACTION);
        JSONObject n = parse(intent.getStringExtra(K_OBJ));
        NotificationManagerCompat.from(ctx).cancel(nid);
        String key = n.optJSONObject("extra") == null ? "" : n.optJSONObject("extra").optString("key", "");
        if ("bg-done".equals(act)) {
            removeSnooze(ctx, nid);
            if (!key.isEmpty()) {
                addToInbox(ctx, "done", key);
                BloomWidget.markDone(ctx, key);
            }
        } else if ("bg-snooze".equals(act)) {
            snooze(ctx, nid, key, n);
        }
    }

    /* ---------- what the app picks up ---------- */

    static synchronized void addToInbox(Context ctx, String a, String key) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray list = new JSONArray(p.getString(KEY_INBOX, "[]"));
            JSONObject o = new JSONObject();
            o.put("a", a);
            o.put("key", key);
            o.put("at", System.currentTimeMillis());
            list.put(o);
            // keep it small if the app isn't opened for a long time
            JSONArray keep = new JSONArray();
            for (int i = Math.max(0, list.length() - 100); i < list.length(); i++) keep.put(list.get(i));
            p.edit().putString(KEY_INBOX, keep.toString()).apply();
        } catch (Exception ignored) {
            // nothing sensible to do: the app will simply not see this tap
        }
    }

    /** Everything noted since the last call, oldest first; the list is emptied. */
    static synchronized JSONArray takeInbox(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray list;
        try {
            list = new JSONArray(p.getString(KEY_INBOX, "[]"));
        } catch (Exception e) {
            list = new JSONArray();
        }
        p.edit().remove(KEY_INBOX).apply();
        return list;
    }

    /* ---------- snooze ---------- */

    static synchronized JSONObject snoozes(Context ctx) {
        try {
            return new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_SNOOZES, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static synchronized void saveSnoozes(Context ctx, JSONObject all) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_SNOOZES, all.toString()).apply();
    }

    static void snooze(Context ctx, int nid, String key, JSONObject n) {
        long at = System.currentTimeMillis() + SNOOZE_MS;
        try {
            JSONObject all = snoozes(ctx);
            JSONObject s = new JSONObject();
            s.put("key", key);
            s.put("at", at);
            s.put("n", n);
            all.put(String.valueOf(nid), s);
            saveSnoozes(ctx, all);
        } catch (Exception e) {
            return;
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = repostIntent(ctx, nid);
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    /** Called by the app when a snoozed task was done or deleted meanwhile. */
    static void removeSnooze(Context ctx, int nid) {
        JSONObject all = snoozes(ctx);
        if (!all.has(String.valueOf(nid))) return;
        all.remove(String.valueOf(nid));
        saveSnoozes(ctx, all);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(repostIntent(ctx, nid));
    }

    static PendingIntent repostIntent(Context ctx, int nid) {
        Intent i = new Intent(ctx, BloomActionReceiver.class).setAction(ACTION_REPOST).putExtra(K_ID, nid);
        return PendingIntent.getBroadcast(ctx, nid, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @SuppressLint("MissingPermission") // checked with areNotificationsEnabled()
    static void repost(Context ctx, int nid) {
        JSONObject all = snoozes(ctx);
        JSONObject s = all.optJSONObject(String.valueOf(nid));
        if (s == null) return; // done or dropped in the meantime
        all.remove(String.valueOf(nid));
        saveSnoozes(ctx, all);
        JSONObject n = s.optJSONObject("n");
        if (n == null) return;
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        if (!nm.areNotificationsEnabled()) return;

        JSONObject extra = n.optJSONObject("extra");
        String body = n.optString("body", "");
        int icon = ctx.getResources().getIdentifier("ic_stat_bloom", "drawable", ctx.getPackageName());
        if (icon == 0) icon = ctx.getApplicationInfo().icon;
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, n.optString("channelId", "bloom-reminders-1"))
            .setSmallIcon(icon)
            .setColor(0xFFD9568E)
            .setContentTitle(n.optString("title", "Bloom"))
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(BloomWidget.open(ctx, extra == null ? "today" : extra.optString("tab", "today")));
        JSONArray acts = extra == null ? null : extra.optJSONArray("acts");
        if (acts != null) {
            for (int i = 0; i < acts.length(); i++) {
                JSONArray a = acts.optJSONArray(i);
                if (a == null) continue;
                String id = a.optString(0, "");
                if (!id.startsWith("bg-")) continue;
                Intent bi = new Intent(ctx, BloomActionReceiver.class)
                    .setAction(ACTION_BUTTON)
                    .putExtra(K_ID, nid)
                    .putExtra(K_ACTION, id)
                    .putExtra(K_OBJ, n.toString());
                PendingIntent pi = PendingIntent.getBroadcast(ctx, nid + id.hashCode(), bi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                b.addAction(0, a.optString(1, id), pi);
            }
        }
        try {
            nm.notify(nid, b.build());
        } catch (SecurityException ignored) {
            // notifications were turned off in between
        }
    }

    static JSONObject parse(String s) {
        try {
            return s == null ? new JSONObject() : new JSONObject(s);
        } catch (Exception e) {
            return new JSONObject();
        }
    }
}
