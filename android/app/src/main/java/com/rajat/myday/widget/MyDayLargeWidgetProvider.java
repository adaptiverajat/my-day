package com.rajat.myday.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;
import com.rajat.myday.R;

/**
 * Large (4x4) My Day widget with a scrollable agenda of the selected day's tasks and pending to-dos.
 */
public class MyDayLargeWidgetProvider extends BaseMyDayWidgetProvider {

    public static void render(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            int dayOffset = WidgetDataStore.getDayOffset(context, appWidgetId);
            String dateStr = WidgetDataStore.dateStrForOffset(dayOffset);
            WidgetDataStore.WidgetSnapshot snapshot = WidgetDataStore.loadCached(context, dateStr);

            String dateLabel = WidgetHelper.formatFullDateForOffset(dayOffset);
            int taskCount = snapshot.tasks.size();
            int todoCount = snapshot.todos.size();
            String summaryPill = taskCount + (taskCount == 1 ? " task · " : " tasks · ")
                    + todoCount + (todoCount == 1 ? " to-do" : " to-dos");
            String updatedLabel = WidgetHelper.formatUpdatedTime(snapshot.updatedAtMillis);

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_my_day_large);
            views.setTextViewText(R.id.widget_date, dateLabel);
            views.setTextViewText(R.id.widget_summary_pill, summaryPill);
            views.setTextViewText(R.id.widget_updated, updatedLabel);

            String emptyLabel = dayOffset == 0
                    ? "No tasks or pending to-dos for today"
                    : "No tasks or pending to-dos";
            views.setTextViewText(R.id.widget_empty, emptyLabel);

            Intent serviceIntent = new Intent(context, MyDayWidgetService.class);
            serviceIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            serviceIntent.setData(Uri.parse(serviceIntent.toUri(Intent.URI_INTENT_SCHEME)));
            views.setRemoteAdapter(R.id.widget_list, serviceIntent);
            views.setEmptyView(R.id.widget_list, R.id.widget_empty);

            views.setOnClickPendingIntent(
                    R.id.widget_root, WidgetHelper.createOpenAppPendingIntent(context, 103));
            views.setPendingIntentTemplate(
                    R.id.widget_list, WidgetHelper.createOpenAppPendingIntent(context, 104));
            views.setOnClickPendingIntent(
                    R.id.widget_prev_day_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDayLargeWidgetProvider.class, WidgetHelper.ACTION_PREV_DAY, appWidgetId, 1));
            views.setOnClickPendingIntent(
                    R.id.widget_next_day_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDayLargeWidgetProvider.class, WidgetHelper.ACTION_NEXT_DAY, appWidgetId, 2));
            views.setOnClickPendingIntent(
                    R.id.widget_refresh_btn,
                    WidgetHelper.createActionPendingIntent(
                            context, MyDayLargeWidgetProvider.class, WidgetHelper.ACTION_REFRESH, appWidgetId, 4));

            manager.updateAppWidget(appWidgetId, views);

            RemoteViews partial = new RemoteViews(context.getPackageName(), R.layout.widget_my_day_large);
            partial.setTextViewText(R.id.widget_date, dateLabel);
            partial.setTextViewText(R.id.widget_summary_pill, summaryPill);
            partial.setTextViewText(R.id.widget_updated, updatedLabel);
            partial.setTextViewText(R.id.widget_empty, emptyLabel);
            manager.partiallyUpdateAppWidget(appWidgetId, partial);
        }
    }
}
