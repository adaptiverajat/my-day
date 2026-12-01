package com.rajat.myday.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import com.rajat.myday.MainActivity;
import com.rajat.myday.R;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Shared helpers for rendering, refreshing, day-navigation, and styling all My Day widget sizes.
 */
public final class WidgetHelper {

    public static final String ACTION_REFRESH = "com.rajat.myday.widget.ACTION_REFRESH";
    public static final String ACTION_PREV_DAY = "com.rajat.myday.widget.ACTION_PREV_DAY";
    public static final String ACTION_NEXT_DAY = "com.rajat.myday.widget.ACTION_NEXT_DAY";
    public static final String ACTION_TODAY = "com.rajat.myday.widget.ACTION_TODAY";

    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    private static final Map<String, Integer> ACCENT_MAP = new HashMap<>();
    static {
        ACCENT_MAP.put("#e3f2fd", Color.parseColor("#3B82F6"));
        ACCENT_MAP.put("#dcfce7", Color.parseColor("#16A34A"));
        ACCENT_MAP.put("#fef3c7", Color.parseColor("#D97706"));
        ACCENT_MAP.put("#fce7f3", Color.parseColor("#DB2777"));
        ACCENT_MAP.put("#ede9fe", Color.parseColor("#7C3AED"));
        ACCENT_MAP.put("#fee2e2", Color.parseColor("#DC2626"));
        ACCENT_MAP.put("#f1f5f9", Color.parseColor("#64748B"));
    }

    private WidgetHelper() {}

    public static void refreshAllWidgetsAsync(Context context) {
        refreshAllWidgetsAsync(context, null);
    }

    public static void refreshAllWidgetsAsync(Context context, Runnable onComplete) {
        if (context == null) {
            if (onComplete != null) onComplete.run();
            return;
        }
        final Context appCtx = context.getApplicationContext();
        if (appCtx == null) {
            if (onComplete != null) onComplete.run();
            return;
        }
        try {
            EXECUTOR.execute(() -> {
                try {
                    renderAllWidgetsFromCache(appCtx);
                    fetchAndRenderActiveDates(appCtx);
                } catch (Throwable ignored) {
                    // Never allow widget sync to crash the host app
                } finally {
                    if (onComplete != null) {
                        onComplete.run();
                    }
                }
            });
        } catch (Throwable ignored) {
            if (onComplete != null) onComplete.run();
        }
    }

    public static void refreshAllWidgets(Context context) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext();
        if (appCtx == null) return;
        try {
            renderAllWidgetsFromCache(appCtx);
        } catch (Throwable ignored) {
            // Ignore cache render errors
        }
        try {
            EXECUTOR.execute(() -> {
                try {
                    fetchAndRenderActiveDates(appCtx);
                } catch (Throwable ignored) {
                    // Ignore background fetch errors
                }
            });
        } catch (Throwable ignored) {
            // Ignore executor rejection
        }
    }

    public static void shiftWidgetDay(
            Context context, int appWidgetId, int delta, Runnable onComplete) {
        if (context == null || appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            refreshAllWidgetsAsync(context, onComplete);
            return;
        }
        final Context appCtx = context.getApplicationContext();
        if (appCtx == null) {
            if (onComplete != null) onComplete.run();
            return;
        }

        int nextOffset = delta == 0 ? 0 : WidgetDataStore.getDayOffset(appCtx, appWidgetId) + delta;
        WidgetDataStore.setDayOffset(appCtx, appWidgetId, nextOffset);
        final String targetDate = WidgetDataStore.dateStrForOffset(nextOffset);

        try {
            renderAllWidgetsFromCache(appCtx);
        } catch (Throwable ignored) {
            // Ignore cache render errors
        }

        try {
            EXECUTOR.execute(() -> {
                try {
                    WidgetDataStore.fetchAndCacheForDate(appCtx, targetDate);
                    renderAllWidgetsFromCache(appCtx);
                } catch (Throwable ignored) {
                    // Ignore network errors
                } finally {
                    if (onComplete != null) {
                        onComplete.run();
                    }
                }
            });
        } catch (Throwable ignored) {
            if (onComplete != null) onComplete.run();
        }
    }

    private static void fetchAndRenderActiveDates(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;

        Set<String> datesToFetch = new HashSet<>();
        datesToFetch.add(WidgetDataStore.todayDateStr());

        collectDates(context, mgr, MyDaySmallWidgetProvider.class, datesToFetch);
        collectDates(context, mgr, MyDayMediumWidgetProvider.class, datesToFetch);
        collectDates(context, mgr, MyDayLargeWidgetProvider.class, datesToFetch);

        for (String dateStr : datesToFetch) {
            WidgetDataStore.fetchAndCacheForDate(context, dateStr);
        }
        renderAllWidgetsFromCache(context);
    }

    private static void collectDates(
            Context context, AppWidgetManager mgr, Class<?> cls, Set<String> out) {
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, cls));
        if (ids == null) return;
        for (int id : ids) {
            out.add(WidgetDataStore.dateStrForOffset(WidgetDataStore.getDayOffset(context, id)));
        }
    }

    public static void renderAllWidgetsFromCache(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) {
            return;
        }

        int[] smallIds = mgr.getAppWidgetIds(new ComponentName(context, MyDaySmallWidgetProvider.class));
        if (smallIds != null && smallIds.length > 0) {
            MyDaySmallWidgetProvider.render(context, mgr, smallIds);
        }

        int[] mediumIds = mgr.getAppWidgetIds(new ComponentName(context, MyDayMediumWidgetProvider.class));
        if (mediumIds != null && mediumIds.length > 0) {
            MyDayMediumWidgetProvider.render(context, mgr, mediumIds);
        }

        int[] largeIds = mgr.getAppWidgetIds(new ComponentName(context, MyDayLargeWidgetProvider.class));
        if (largeIds != null && largeIds.length > 0) {
            MyDayLargeWidgetProvider.render(context, mgr, largeIds);
            mgr.notifyAppWidgetViewDataChanged(largeIds, R.id.widget_list);
        }
    }

    public static PendingIntent createOpenAppPendingIntent(Context context, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static PendingIntent createActionPendingIntent(
            Context context, Class<?> providerClass, String action, int appWidgetId, int actionSlot) {
        Intent intent = new Intent(context, providerClass);
        intent.setAction(action);
        intent.setData(android.net.Uri.parse("myday://widget/" + appWidgetId + "/" + actionSlot));
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        int requestCode = (appWidgetId * 16) + actionSlot;
        return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static String formatShortDateForOffset(int dayOffset) {
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, dayOffset);
        String base = new SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(cal.getTime());
        if (dayOffset == 0) return base;
        if (dayOffset == -1) return "Yest · " + base;
        if (dayOffset == 1) return "Tmrw · " + base;
        return base;
    }

    public static String formatFullDateForOffset(int dayOffset) {
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, dayOffset);
        String base = new SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(cal.getTime());
        if (dayOffset == 0) return "Today · " + base;
        if (dayOffset == -1) return "Yesterday · " + base;
        if (dayOffset == 1) return "Tomorrow · " + base;
        return new SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).format(cal.getTime());
    }

    public static String formatUpdatedTime(long millis) {
        if (millis <= 0L) {
            return "Tap to open My Day";
        }
        String t = new SimpleDateFormat("h:mm a", Locale.getDefault()).format(new Date(millis));
        return "Updated " + t;
    }

    public static String formatTimeShort(String rawTime) {
        if (rawTime == null || rawTime.isEmpty()) {
            return "";
        }
        return rawTime.length() >= 5 ? rawTime.substring(0, 5) : rawTime;
    }

    public static String formatTimeRange(String fromTime, String toTime) {
        String from = formatTimeShort(fromTime);
        String to = formatTimeShort(toTime);
        if (!from.isEmpty() && !to.isEmpty()) {
            return from + " - " + to;
        }
        return !from.isEmpty() ? from : "All day";
    }

    public static int accentColorFor(String hex) {
        if (hex == null || hex.isEmpty()) {
            return Color.parseColor("#6366F1");
        }
        Integer mapped = ACCENT_MAP.get(hex.toLowerCase(Locale.US));
        if (mapped != null) {
            return mapped;
        }
        try {
            return Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            return Color.parseColor("#6366F1");
        }
    }
}
