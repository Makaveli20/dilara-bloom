package com.makaveli20.bloom;

import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Notes from Yağız while Bloom is closed. About every 15 minutes (when there is internet; Android may wait longer
 * while the phone sleeps) this reads the newest items of the paired space from Firestore's REST API, the same public
 * read the app does, and shows a notification for each one newer than what the app last showed (lastAt, in the
 * panel's clock). Nothing is sent anywhere. The app keeps the settings fresh through BloomPlugin.watchNotes:
 * the space, the Firebase project and the notification texts in its language.
 */
public class BloomNotesWorker extends Worker {

    static final String PREFS = "bloom_notes";
    static final String CHANNEL = "bloom-notes-1";
    static final String WORK = "bloom-notes";
    static final String WORK_NOW = "bloom-notes-now";
    static final int MAX_SHOWN = 5;

    public BloomNotesWorker(@NonNull Context ctx, @NonNull WorkerParameters params) {
        super(ctx, params);
    }

    /* ---------- settings from the app ---------- */

    static synchronized void configure(Context ctx, String space, String project, String strings, long lastAt) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor e = p.edit();
        if (space != null && !space.equals(p.getString("space", ""))) {
            // another space: start counting from what the app shows next
            e.putString("space", space).remove("lastAt");
        }
        if (project != null) e.putString("project", project);
        if (strings != null) e.putString("strings", strings);
        e.apply();
        if (lastAt > 0) seen(ctx, lastAt);
    }

    /** The newest item already shown; only ever moves forward. */
    static synchronized void seen(Context ctx, long at) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (at > p.getLong("lastAt", -1)) p.edit().putLong("lastAt", at).apply();
    }

    static synchronized long lastAt(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("lastAt", -1);
    }

    static void schedule(Context ctx, boolean now) {
        Constraints net = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager wm = WorkManager.getInstance(ctx);
        PeriodicWorkRequest every = new PeriodicWorkRequest.Builder(BloomNotesWorker.class, 15, TimeUnit.MINUTES).setConstraints(net).build();
        wm.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, every);
        if (now) {
            OneTimeWorkRequest once = new OneTimeWorkRequest.Builder(BloomNotesWorker.class).setConstraints(net).build();
            wm.enqueueUniqueWork(WORK_NOW, ExistingWorkPolicy.REPLACE, once);
        }
    }

    static void stop(Context ctx) {
        WorkManager wm = WorkManager.getInstance(ctx);
        wm.cancelUniqueWork(WORK);
        wm.cancelUniqueWork(WORK_NOW);
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
    }

    /* ---------- the check ---------- */

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String space = p.getString("space", "");
        String project = p.getString("project", "");
        if (space.isEmpty() || project.isEmpty()) return Result.success();
        // Bloom is on screen: it shows new notes itself
        if (BloomPlugin.inForeground) return Result.success();
        JSONArray docs;
        try {
            docs = fetch(project, space);
        } catch (Exception e) {
            return Result.success(); // no connection or a hiccup: the next run tries again
        }
        long last = lastAt(ctx), newest = last;
        List<JSONObject> fresh = new ArrayList<>();
        for (int i = 0; i < docs.length(); i++) {
            JSONObject f = docs.optJSONObject(i) == null ? null : docs.optJSONObject(i).optJSONObject("fields");
            if (f == null) continue;
            long at = num(f.optJSONObject("at"));
            if (at <= 0) continue;
            newest = Math.max(newest, at);
            if (last >= 0 && at > last) {
                JSONObject it = new JSONObject();
                try {
                    String name = docs.optJSONObject(i).optString("name", "");
                    it.put("id", name.substring(name.lastIndexOf('/') + 1));
                    it.put("at", at);
                    it.put("type", str(f.optJSONObject("type")));
                    it.put("text", str(f.optJSONObject("text")));
                } catch (Exception ignored) {
                    continue;
                }
                fresh.add(it);
            }
        }
        // the first run only learns where things stand, so old notes don't all arrive at once
        if (last >= 0 && !fresh.isEmpty()) {
            Collections.sort(fresh, (a, b) -> Long.compare(a.optLong("at"), b.optLong("at")));
            JSONObject strings = parse(p.getString("strings", "{}"));
            for (int i = Math.max(0, fresh.size() - MAX_SHOWN); i < fresh.size(); i++) show(ctx, fresh.get(i), strings);
        }
        if (newest > 0) seen(ctx, newest);
        return Result.success();
    }

    static JSONArray fetch(String project, String space) throws Exception {
        String url = "https://firestore.googleapis.com/v1/projects/" + Uri.encode(project) + "/databases/(default)/documents/spaces/"
            + Uri.encode(space) + "/items?pageSize=20&orderBy=" + Uri.encode("at desc");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setRequestProperty("Accept", "application/json");
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 2_000_000) break;
            }
            in.close();
            JSONArray docs = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8)).optJSONArray("documents");
            return docs == null ? new JSONArray() : docs;
        } finally {
            c.disconnect();
        }
    }

    @SuppressLint("MissingPermission") // checked with areNotificationsEnabled()
    static void show(Context ctx, JSONObject it, JSONObject strings) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(ctx);
        if (!nm.areNotificationsEnabled()) return;
        String type = it.optString("type", "note");
        String title = strings.optString(type, "");
        if (title.isEmpty()) return; // a kind this version doesn't know
        // a surprise box stays a surprise: its text is never shown
        String body = "surprise".equals(type) ? strings.optString("surpriseBody", "") : it.optString("text", "");
        if (body.length() > 300) body = body.substring(0, 300) + "…";
        ensureChannel(ctx, strings);
        int icon = ctx.getResources().getIdentifier("ic_stat_bloom", "drawable", ctx.getPackageName());
        if (icon == 0) icon = ctx.getApplicationInfo().icon;
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(icon)
            .setColor(0xFFD9568E)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setWhen(it.optLong("at", System.currentTimeMillis()))
            .setShowWhen(true)
            .setAutoCancel(true)
            .setContentIntent(BloomWidget.open(ctx, "today"));
        // ids 500-799: apart from the reminders (1000+), the timer (42) and snoozes (900-999)
        int id = 500 + Math.abs(it.optString("id", "").hashCode() % 300);
        try {
            nm.notify(id, b.build());
        } catch (SecurityException ignored) {
            // notifications were turned off in between
        }
    }

    /** The app creates this channel with its sound; this is only for the rare case it hasn't yet. */
    static void ensureChannel(Context ctx, JSONObject strings) {
        NotificationManager m = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m == null || m.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, strings.optString("channel", "Bloom"), NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true);
        m.createNotificationChannel(ch);
    }

    /* Firestore's JSON: {"integerValue": "123"} (as a string), {"doubleValue": 1.5} or {"stringValue": "…"} */
    static long num(JSONObject v) {
        if (v == null) return 0;
        if (v.has("integerValue")) {
            try {
                return Long.parseLong(v.optString("integerValue", "0"));
            } catch (NumberFormatException e) {
                return 0;
            }
        }
        return (long) v.optDouble("doubleValue", 0);
    }

    static String str(JSONObject v) {
        return v == null ? "" : v.optString("stringValue", "");
    }

    static JSONObject parse(String s) {
        try {
            return new JSONObject(s);
        } catch (Exception e) {
            return new JSONObject();
        }
    }
}
