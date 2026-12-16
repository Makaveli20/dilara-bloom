package com.makaveli20.bloom;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The small one-line widget: today's tasks done, and the one thing that matters next — the class going on now or
 * coming up today, else an exam or hand-in within two days, else the first open task. Same data as BloomWidget.
 */
public class BloomMiniWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        JSONObject d = BloomWidget.load(ctx);
        for (int id : ids) render(ctx, mgr, id, d);
        BloomWidget.scheduleNext(ctx, d);
    }

    static void render(Context ctx, AppWidgetManager mgr, int id, JSONObject d) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_mini);
        v.setOnClickPendingIntent(android.R.id.background, BloomWidget.open(ctx, "today"));
        v.setOnClickPendingIntent(R.id.m_add, BloomWidget.open(ctx, "newtask"));

        Calendar now = Calendar.getInstance();
        String today = BloomWidget.ymd(now);
        int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        JSONObject days = d == null ? null : d.optJSONObject("days");
        JSONObject day = days == null ? null : days.optJSONObject(today);
        JSONObject s = d == null ? null : d.optJSONObject("s");
        if (s == null) s = new JSONObject();

        if (day == null) {
            v.setTextViewText(R.id.m_count, "🐰");
            v.setTextViewText(R.id.m_tag, "Bloom");
            v.setTextViewText(R.id.m_text, ctx.getString(R.string.widget_empty));
            mgr.updateAppWidget(id, v);
            return;
        }

        JSONArray t = day.optJSONArray("t");
        int done = t == null ? 0 : t.optInt(0, 0);
        int total = t == null ? 0 : t.optInt(1, 0);
        String pet = d.optString("pet", "🐰");
        v.setTextViewText(R.id.m_count, total > 0 ? pet + " " + done + "/" + total : pet);

        String[] line = null;
        String[] cls = BloomWidget.classLine(days, now, nowMin, s);
        // only a class now or later today comes first; a later day's first class waits until there is nothing else
        String nowTag = "📚 " + BloomWidget.str(s, "now", "Şimdi"), nextTag = "📚 " + BloomWidget.str(s, "next", "Sıradaki");
        boolean clsToday = cls != null && (cls[0].equals(nowTag) || cls[0].equals(nextTag));
        String[] exam = BloomWidget.examLine(d.optJSONArray("exams"), today, s);
        if (clsToday) line = cls;
        else if (exam != null && Integer.parseInt(exam[2]) <= 2) line = new String[] { exam[0], exam[1] };
        else if (total > 0 && done < total) {
            JSONArray titles = t.optJSONArray(2);
            String first = titles == null ? "" : titles.optString(0, "");
            if (!first.isEmpty()) line = new String[] { "✏️ " + BloomWidget.str(s, "nextTask", "Sıradaki görev"), first };
        }
        if (line == null && total > 0 && done >= total) line = new String[] { "", BloomWidget.str(s, "allDone", "Hepsi bitti! 🎉") };
        if (line == null && cls != null) line = cls;
        if (line == null && exam != null) line = new String[] { exam[0], exam[1] };
        if (line == null) line = new String[] { BloomWidget.str(s, "today", "Bugün"), BloomWidget.str(s, "noTasks", "Bugün görev yok ✨") };

        v.setTextViewText(R.id.m_tag, line[0]);
        v.setTextViewText(R.id.m_text, line[1]);
        v.setViewVisibility(R.id.m_tag, line[0].isEmpty() ? View.GONE : View.VISIBLE);
        mgr.updateAppWidget(id, v);
    }
}
