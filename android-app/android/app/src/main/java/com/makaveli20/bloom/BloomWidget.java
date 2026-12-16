package com.makaveli20.bloom;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Home screen widget: today's date and streak, the current or next class, the nearest exam and today's tasks.
 *
 * The app sends a small JSON snapshot (see widgetPayload() in the web app) with a week of days, so the widget
 * stays right after midnight and between classes even when the app isn't opened. Shape:
 * {pet, streak, s: {strings}, days: {"YYYY-MM-DD": {l: "Wed 16 Dec", w: "Wed", c: [[start, end, name, room]],
 *  t: [done, total, [open task titles], [their ids]]}}, exams: [[name, "YYYY-MM-DD", time, 1 if it is something to hand in]]}
 * The small one-line widget (BloomMiniWidget) reads the same snapshot.
 */
public class BloomWidget extends AppWidgetProvider {

    static final String PREFS = "bloom_widget";
    static final String KEY_DATA = "data";
    static final String ACTION_REFRESH = "com.makaveli20.bloom.WIDGET_REFRESH";

    static void save(Context ctx, String data) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_DATA, data).apply();
    }

    static JSONObject load(Context ctx) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String s = p.getString(KEY_DATA, null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        JSONObject d = load(ctx);
        for (int id : ids) render(ctx, mgr, id, d);
        scheduleNext(ctx, d);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle newOptions) {
        render(ctx, mgr, id, load(ctx));
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (ACTION_REFRESH.equals(intent.getAction())) refreshAll(ctx);
    }

    @Override
    public void onDisabled(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        if (mgr.getAppWidgetIds(new ComponentName(ctx, BloomMiniWidget.class)).length > 0) return; // the small one still needs the redraws
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(refreshIntent(ctx));
    }

    /** Redraws every Bloom widget on the home screen, big and small. */
    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, BloomWidget.class));
        int[] mini = mgr.getAppWidgetIds(new ComponentName(ctx, BloomMiniWidget.class));
        if (ids.length == 0 && mini.length == 0) return;
        JSONObject d = load(ctx);
        for (int id : ids) render(ctx, mgr, id, d);
        for (int id : mini) BloomMiniWidget.render(ctx, mgr, id, d);
        scheduleNext(ctx, d);
    }

    /**
     * A task finished from its reminder's "Done" button while the app is closed: count it and take it off the
     * list now; the app sends a fresh snapshot the next time it is opened.
     * Keys look like "t-<task id>-YYYY-MM-DD" (a repeating task's id is "<id>@YYYY-MM-DD").
     */
    static void markDone(Context ctx, String key) {
        if (key == null || !key.startsWith("t-") || key.length() < 14) return;
        String day = key.substring(key.length() - 10);
        String id = key.substring(2, key.length() - 11);
        JSONObject d = load(ctx);
        JSONObject days = d == null ? null : d.optJSONObject("days");
        JSONObject dd = days == null ? null : days.optJSONObject(day);
        JSONArray t = dd == null ? null : dd.optJSONArray("t");
        JSONArray ids = t == null ? null : t.optJSONArray(3);
        if (ids == null) return;
        int at = -1;
        for (int i = 0; i < ids.length(); i++) {
            if (id.equals(ids.optString(i))) {
                at = i;
                break;
            }
        }
        if (at < 0) return; // already done, or not on this day's list
        try {
            ids.remove(at);
            JSONArray titles = t.optJSONArray(2);
            if (titles != null && at < titles.length()) titles.remove(at);
            t.put(0, Math.min(t.optInt(1, 0), t.optInt(0, 0) + 1));
            save(ctx, d.toString());
        } catch (Exception e) {
            return;
        }
        refreshAll(ctx);
    }

    /* ---------- drawing ---------- */

    static void render(Context ctx, AppWidgetManager mgr, int id, JSONObject d) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_bloom);
        v.setOnClickPendingIntent(android.R.id.background, open(ctx, "today"));
        v.setOnClickPendingIntent(R.id.w_class_row, open(ctx, "school"));
        v.setOnClickPendingIntent(R.id.w_exam_row, open(ctx, "school"));
        v.setOnClickPendingIntent(R.id.w_task_row, open(ctx, "today"));
        v.setOnClickPendingIntent(R.id.w_add, open(ctx, "newtask"));

        Calendar now = Calendar.getInstance();
        String today = ymd(now);
        int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        JSONObject days = d == null ? null : d.optJSONObject("days");
        JSONObject day = days == null ? null : days.optJSONObject(today);
        JSONObject s = d == null ? null : d.optJSONObject("s");
        if (s == null) s = new JSONObject();

        if (day == null) {
            // never opened yet, or not opened for over a week: ask for one visit instead of showing stale data
            v.setTextViewText(R.id.w_title, "🐰 Bloom");
            v.setTextViewText(R.id.w_date, "");
            v.setTextViewText(R.id.w_streak, "");
            v.setViewVisibility(R.id.w_class_row, View.GONE);
            v.setViewVisibility(R.id.w_exam_row, View.GONE);
            v.setViewVisibility(R.id.w_task_row, View.GONE);
            v.setViewVisibility(R.id.w_empty, View.VISIBLE);
            mgr.updateAppWidget(id, v);
            return;
        }
        v.setViewVisibility(R.id.w_empty, View.GONE);

        v.setTextViewText(R.id.w_title, (d.optString("pet", "🐰") + " " + str(s, "today", "Bugün")).trim());
        v.setTextViewText(R.id.w_date, day.optString("l", ""));
        int streak = d.optInt("streak", 0);
        v.setTextViewText(R.id.w_streak, streak > 0 ? "🔥 " + streak : "");

        String[] cls = classLine(days, now, nowMin, s);
        String[] exam = examLine(d.optJSONArray("exams"), today, s);
        if (cls != null) {
            v.setTextViewText(R.id.w_class_tag, cls[0]);
            v.setTextViewText(R.id.w_class, cls[1]);
        }
        if (exam != null) {
            v.setTextViewText(R.id.w_exam_tag, exam[0]);
            v.setTextViewText(R.id.w_exam, exam[1]);
        }

        JSONArray t = day.optJSONArray("t");
        int done = t == null ? 0 : t.optInt(0, 0);
        int total = t == null ? 0 : t.optInt(1, 0);
        String list = "";
        if (total <= 0) {
            v.setTextViewText(R.id.w_tasks, str(s, "noTasks", "Bugün görev yok ✨"));
            v.setViewVisibility(R.id.w_prog, View.GONE);
        } else {
            v.setTextViewText(R.id.w_tasks, "✅ " + done + "/" + total + " " + str(s, "tasks", "görev"));
            v.setViewVisibility(R.id.w_prog, View.VISIBLE);
            v.setProgressBar(R.id.w_prog, 100, Math.round(done * 100f / total), false);
            if (done >= total) list = str(s, "allDone", "Hepsi bitti! 🎉");
            else list = join(t.optJSONArray(2));
        }
        v.setTextViewText(R.id.w_task_list, list);

        // Fit the widget's size: keep the most urgent line when there is room for only one.
        boolean showClass = cls != null, showExam = exam != null, showList = list.length() > 0;
        int h = heightDp(mgr, id);
        if (h > 0) {
            int rows = (showClass ? 1 : 0) + (showExam ? 1 : 0);
            int need = 24 + 22 + rows * 36 + 28; // padding, header, rows, task line
            if (h < need && showClass && showExam) {
                boolean examSoon = exam[2] != null && Integer.parseInt(exam[2]) <= 2;
                if (examSoon) showClass = false;
                else showExam = false;
                need -= 36;
            }
            if (h < need + 34) showList = false;
        }
        v.setViewVisibility(R.id.w_class_row, showClass ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_exam_row, showExam ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_task_row, View.VISIBLE);
        v.setViewVisibility(R.id.w_task_list, showList ? View.VISIBLE : View.GONE);
        mgr.updateAppWidget(id, v);
    }

    /** {tag, text} for the class going on now, the next one today, or the first one on a later day. */
    static String[] classLine(JSONObject days, Calendar now, int nowMin, JSONObject s) {
        JSONObject day = days.optJSONObject(ymd(now));
        JSONArray c = day == null ? null : day.optJSONArray("c");
        if (c != null) {
            for (int i = 0; i < c.length(); i++) {
                JSONArray k = c.optJSONArray(i);
                if (k == null) continue;
                int st = hm(k.optString(0)), en = hm(k.optString(1));
                if (st < 0) continue;
                if (en <= st) en = st + 40;
                if (nowMin < en) {
                    boolean current = nowMin >= st;
                    String when = current ? k.optString(0) + "–" + k.optString(1) : k.optString(0);
                    return new String[] {
                        "📚 " + (current ? str(s, "now", "Şimdi") : str(s, "next", "Sıradaki")),
                        k.optString(2) + " · " + when + room(k)
                    };
                }
            }
        }
        Calendar cal = (Calendar) now.clone();
        for (int dd = 1; dd <= 7; dd++) {
            cal.add(Calendar.DAY_OF_MONTH, 1);
            JSONObject next = days.optJSONObject(ymd(cal));
            JSONArray nc = next == null ? null : next.optJSONArray("c");
            JSONArray k = nc == null ? null : nc.optJSONArray(0);
            if (k != null) {
                String tag = dd == 1 ? str(s, "tomorrow", "Yarın") : next.optString("w", "");
                return new String[] { "📚 " + tag, k.optString(2) + " · " + k.optString(0) + room(k) };
            }
        }
        return null;
    }

    /** {tag, text, days left} for the nearest exam from today on. */
    static String[] examLine(JSONArray exams, String today, JSONObject s) {
        if (exams == null) return null;
        for (int i = 0; i < exams.length(); i++) {
            JSONArray e = exams.optJSONArray(i);
            if (e == null) continue;
            int dd = daysBetween(today, e.optString(1));
            if (dd < 0 || dd == Integer.MAX_VALUE) continue;
            String time = e.optString(2, "");
            String when;
            if (dd == 0) when = str(s, "examToday", "bugün") + (time.isEmpty() ? "" : " " + time);
            else if (dd == 1) when = str(s, "examTomorrow", "yarın") + (time.isEmpty() ? "" : " " + time);
            else when = str(s, "inDays", "{n} gün").replace("{n}", String.valueOf(dd));
            // a 4th value of 1 marks something to hand in (homework, a presentation) rather than an exam
            String tag = e.optInt(3, 0) == 1 ? "📌 " + str(s, "due", "Teslim") : "📝 " + str(s, "exam", "Sınav");
            return new String[] { tag, e.optString(0) + " · " + when, String.valueOf(dd) };
        }
        return null;
    }

    /* ---------- helpers ---------- */

    static PendingIntent open(Context ctx, String action) {
        Intent i = new Intent(ctx, MainActivity.class)
            .setAction("com.makaveli20.bloom.OPEN_" + action)
            .putExtra(BloomPlugin.EXTRA_ACTION, action)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, action.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent refreshIntent(Context ctx) {
        Intent i = new Intent(ctx, BloomWidget.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(ctx, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Redraw at the next class start or end today, else just after midnight. Doesn't wake the phone. */
    static void scheduleNext(Context ctx, JSONObject d) {
        Calendar now = Calendar.getInstance();
        int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        Calendar midnight = (Calendar) now.clone();
        midnight.add(Calendar.DAY_OF_MONTH, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 5);
        midnight.set(Calendar.MILLISECOND, 0);
        long at = midnight.getTimeInMillis();
        JSONObject days = d == null ? null : d.optJSONObject("days");
        JSONObject day = days == null ? null : days.optJSONObject(ymd(now));
        JSONArray c = day == null ? null : day.optJSONArray("c");
        if (c != null) {
            for (int i = 0; i < c.length(); i++) {
                JSONArray k = c.optJSONArray(i);
                if (k == null) continue;
                for (int j = 0; j < 2; j++) {
                    int m = hm(k.optString(j));
                    if (m > nowMin) {
                        Calendar t = (Calendar) now.clone();
                        t.set(Calendar.HOUR_OF_DAY, m / 60);
                        t.set(Calendar.MINUTE, m % 60);
                        t.set(Calendar.SECOND, 0);
                        t.set(Calendar.MILLISECOND, 0);
                        at = Math.min(at, t.getTimeInMillis());
                    }
                }
            }
        }
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.set(AlarmManager.RTC, at, refreshIntent(ctx));
    }

    static int heightDp(AppWidgetManager mgr, int id) {
        try {
            Bundle o = mgr.getAppWidgetOptions(id);
            return o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        } catch (Exception e) {
            return 0;
        }
    }

    static String str(JSONObject s, String key, String fallback) {
        String v = s.optString(key, "");
        return v.isEmpty() ? fallback : v;
    }

    static String room(JSONArray k) {
        String r = k.optString(3, "");
        return r.isEmpty() ? "" : " · " + r;
    }

    static String join(JSONArray a) {
        if (a == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < a.length(); i++) {
            String x = a.optString(i, "");
            if (x.isEmpty()) continue;
            if (b.length() > 0) b.append(" · ");
            b.append(x);
        }
        return b.toString();
    }

    static String ymd(Calendar c) {
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** "HH:mm" to minutes after midnight, or -1. */
    static int hm(String s) {
        if (s == null || s.length() < 4) return -1;
        int colon = s.indexOf(':');
        if (colon < 1) return -1;
        try {
            return Integer.parseInt(s.substring(0, colon)) * 60 + Integer.parseInt(s.substring(colon + 1, Math.min(s.length(), colon + 3)));
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    /** Whole days from a to b ("YYYY-MM-DD"), or Integer.MAX_VALUE when b can't be read. */
    static int daysBetween(String a, String b) {
        Calendar ca = parse(a), cb = parse(b);
        if (ca == null || cb == null) return Integer.MAX_VALUE;
        return (int) Math.round((cb.getTimeInMillis() - ca.getTimeInMillis()) / 86400000.0);
    }

    static Calendar parse(String s) {
        if (s == null || s.length() != 10) return null;
        try {
            Calendar c = Calendar.getInstance();
            c.clear();
            c.set(Integer.parseInt(s.substring(0, 4)), Integer.parseInt(s.substring(5, 7)) - 1, Integer.parseInt(s.substring(8, 10)), 12, 0, 0);
            return c;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
