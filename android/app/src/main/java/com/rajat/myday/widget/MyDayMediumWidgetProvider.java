package com.rajat.myday.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import com.rajat.myday.R;
import java.util.List;

/**
 * Medium (4x2) My Day widget displaying up to 4 scheduled tasks for the selected day.
 */
public class MyDayMediumWidgetProvider extends BaseMyDayWidgetProvider {

    private static final int[] ROW_IDS = {
        R.id.row_1, R.id.row_2, R.id.row_3, R.id.row_4
    };
    private static final int[] BAR_IDS = {
        R.id.row_1_bar, R.id.row_2_bar, R.id.row_3_bar, R.id.row_4_bar
    };
    private static final int[] TIME_IDS = {
        R.id.row_1_time, R.id.row_2_time, R.id.row_3_time, R.id.row_4_time
    };
    private static final int[] TITLE_IDS = {
        R.id.row_1_title, R.id.row_2_title, R.id.row_3_title, R.id.row_4_title
    };

    public static void render(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            int dayOffset = WidgetDataStore.getDayOffset(context, appWidgetId);
            String dateStr = WidgetDataStore.dateStrForOffset(dayOffset);
            WidgetDataStore.WidgetSnapshot snapshot = WidgetDataStore.loadCached(context, dateStr);

            String dateLabel = WidgetHelper.formatFullDateForOffset(dayOffset);
            List<WidgetDataStore.TaskItem> tasks = snapshot.tasks;
            int taskCount = tasks.size();
            int todoCount = snapshot.todos.size();
            String summaryPill = taskCount + (taskCount == 1 ? " task · " : " tasks · ")
                    + todoCount + (todoCount == 1 ? " to-do" : " to-dos");

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_my_day_medium);
            views.setTextViewText(R.id.widget_date, dateLabel);
            views.setTextViewText(R.id.widget_summary_pill, summaryPill);

            if (tasks.isEmpty()) {
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
                views.setTextViewText(
                        R.id.widget_empty,
                        dayOffset == 0 ? "No tasks scheduled today" : "No tasks scheduled");
                views.setViewVisibility(R.id.widget_rows_container, View.GONE);
                views.setViewVisibility(R.id.widget_more, View.GONE);
            } else {
                views.setViewVisibility(R.id.widget_empty, View.GONE);
                views.setViewVisibility(R.id.widget_rows_container, View.VISIBLE);

                for (int i = 0; i < ROW_IDS.length; i++) {
                    if (i < tasks.size()) {
                        WidgetDataStore.TaskItem task = tasks.get(i);
                        views.setViewVisibility(ROW_IDS[i], View.VISIBLE);
                        views.setInt(BAR_IDS[i], "setBackgroundColor",
                                WidgetHelper.accentColorFor(task.color));
                        String t = WidgetHelper.formatTimeShort(task.fromTime);
                        views.setTextViewText(TIME_IDS[i], t.isEmpty() ? "All day" : t);
                        views.setTextViewText(TITLE_IDS[i], task.title);
                    } else {
                        views.setViewVisibility(ROW_IDS[i], View.GONE);
                    }
                }

                int remaining = tasks.size() - ROW_IDS.length;
                if (remaining > 0) {
                    views.setViewVisibility(R.id.widget_more, View.VISIBLE);
                    views.setTextViewText(
                            R.id.widget_more,
                            "+" + remaining + (remaining == 1 ? " more task" : " more tasks"));
                } else {
                    views.setViewVisibility(R.id.widget_more, View.GONE);
                }
            }

            views.setOnClickPendingIntent(
                    R.id.widget_root, WidgetHelper.createOpenAppPendingIntent(context, 102));
            views.setOnClickPendingIntent(
                    R.id.widget_prev_day_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDayMediumWidgetProvider.class, WidgetHelper.ACTION_PREV_DAY, appWidgetId, 1));
            views.setOnClickPendingIntent(
                    R.id.widget_next_day_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDayMediumWidgetProvider.class, WidgetHelper.ACTION_NEXT_DAY, appWidgetId, 2));
            views.setOnClickPendingIntent(
                    R.id.widget_refresh_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDayMediumWidgetProvider.class, WidgetHelper.ACTION_REFRESH, appWidgetId, 4));

            manager.updateAppWidget(appWidgetId, views);
        }
    }
}
