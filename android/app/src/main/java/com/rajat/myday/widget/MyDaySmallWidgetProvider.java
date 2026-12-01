package com.rajat.myday.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.widget.RemoteViews;
import com.rajat.myday.R;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Small (2x2) My Day widget showing selected day's task/todo counts and next task.
 */
public class MyDaySmallWidgetProvider extends BaseMyDayWidgetProvider {

    public static void render(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            int dayOffset = WidgetDataStore.getDayOffset(context, appWidgetId);
            String dateStr = WidgetDataStore.dateStrForOffset(dayOffset);
            WidgetDataStore.WidgetSnapshot snapshot = WidgetDataStore.loadCached(context, dateStr);

            String shortDate = WidgetHelper.formatShortDateForOffset(dayOffset);
            int taskCount = snapshot.tasks.size();
            int todoCount = snapshot.todos.size();

            String taskLabel = taskCount == 1 ? "1 task" : taskCount + " tasks";
            String todoLabel = todoCount == 1 ? "1 pending to-do" : todoCount + " pending to-dos";
            String nextText = pickNextTaskLabel(snapshot.tasks, dayOffset);

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_my_day_small);
            views.setTextViewText(R.id.widget_date, shortDate);
            views.setTextViewText(R.id.widget_task_count, taskLabel);
            views.setTextViewText(R.id.widget_todo_count, todoLabel);
            views.setTextViewText(R.id.widget_next_task, nextText);

            views.setOnClickPendingIntent(
                    R.id.widget_root, WidgetHelper.createOpenAppPendingIntent(context, 101));
            views.setOnClickPendingIntent(
                    R.id.widget_prev_day_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDaySmallWidgetProvider.class, WidgetHelper.ACTION_PREV_DAY, appWidgetId, 1));
            views.setOnClickPendingIntent(
                    R.id.widget_next_day_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDaySmallWidgetProvider.class, WidgetHelper.ACTION_NEXT_DAY, appWidgetId, 2));
            views.setOnClickPendingIntent(
                    R.id.widget_refresh_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDaySmallWidgetProvider.class, WidgetHelper.ACTION_REFRESH, appWidgetId, 4));

            manager.updateAppWidget(appWidgetId, views);
        }
    }

    private static String pickNextTaskLabel(List<WidgetDataStore.TaskItem> tasks, int dayOffset) {
        if (tasks.isEmpty()) {
            return dayOffset == 0 ? "All clear today" : "No tasks scheduled";
        }
        WidgetDataStore.TaskItem chosen = tasks.get(0);
        if (dayOffset == 0) {
            String nowHHmm = new SimpleDateFormat("HH:mm", Locale.US).format(new Date());
            for (WidgetDataStore.TaskItem t : tasks) {
                String compareTime = WidgetHelper.formatTimeShort(
                        t.toTime != null && !t.toTime.isEmpty() ? t.toTime : t.fromTime);
                if (!compareTime.isEmpty() && compareTime.compareTo(nowHHmm) >= 0) {
                    chosen = t;
                    break;
                }
            }
        }
        String timePrefix = WidgetHelper.formatTimeShort(chosen.fromTime);
        if (timePrefix.isEmpty()) {
            return chosen.title;
        }
        return timePrefix + " · " + chosen.title;
    }
}
