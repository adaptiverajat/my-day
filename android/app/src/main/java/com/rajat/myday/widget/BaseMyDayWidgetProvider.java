package com.rajat.myday.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/**
 * Base AppWidgetProvider handling periodic updates, manual refresh, and prev/next day navigation.
 */
public abstract class BaseMyDayWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        super.onUpdate(context, appWidgetManager, appWidgetIds);
        final PendingResult pendingResult = goAsync();
        WidgetHelper.refreshAllWidgetsAsync(context, pendingResult::finish);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        super.onDeleted(context, appWidgetIds);
        if (appWidgetIds != null) {
            for (int id : appWidgetIds) {
                WidgetDataStore.clearDayOffset(context, id);
            }
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null || intent.getAction() == null) {
            return;
        }
        String action = intent.getAction();
        int appWidgetId = intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);

        if (WidgetHelper.ACTION_REFRESH.equals(action)) {
            final PendingResult pendingResult = goAsync();
            WidgetHelper.refreshAllWidgetsAsync(context, pendingResult::finish);
        } else if (WidgetHelper.ACTION_PREV_DAY.equals(action)) {
            final PendingResult pendingResult = goAsync();
            WidgetHelper.shiftWidgetDay(context, appWidgetId, -1, pendingResult::finish);
        } else if (WidgetHelper.ACTION_NEXT_DAY.equals(action)) {
            final PendingResult pendingResult = goAsync();
            WidgetHelper.shiftWidgetDay(context, appWidgetId, 1, pendingResult::finish);
        } else if (WidgetHelper.ACTION_TODAY.equals(action)) {
            final PendingResult pendingResult = goAsync();
            WidgetHelper.shiftWidgetDay(context, appWidgetId, 0, pendingResult::finish);
        }
    }
}
