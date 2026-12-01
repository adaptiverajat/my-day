package com.rajat.myday.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import com.rajat.myday.R;
import java.util.ArrayList;
import java.util.List;

/**
 * RemoteViewsService backing the scrollable list in the Large (4x4) My Day widget.
 */
public class MyDayWidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        int appWidgetId = intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        return new MyDayRemoteViewsFactory(getApplicationContext(), appWidgetId);
    }

    private static final class RowEntry {
        static final int TYPE_HEADER = 0;
        static final int TYPE_TASK = 1;
        static final int TYPE_TODO = 2;

        final int type;
        final String headerTitle;
        final WidgetDataStore.TaskItem task;
        final WidgetDataStore.TodoItem todo;

        private RowEntry(
                int type,
                String headerTitle,
                WidgetDataStore.TaskItem task,
                WidgetDataStore.TodoItem todo) {
            this.type = type;
            this.headerTitle = headerTitle;
            this.task = task;
            this.todo = todo;
        }

        static RowEntry header(String title) {
            return new RowEntry(TYPE_HEADER, title, null, null);
        }

        static RowEntry task(WidgetDataStore.TaskItem task) {
            return new RowEntry(TYPE_TASK, null, task, null);
        }

        static RowEntry todo(WidgetDataStore.TodoItem todo) {
            return new RowEntry(TYPE_TODO, null, null, todo);
        }
    }

    private static final class MyDayRemoteViewsFactory implements RemoteViewsFactory {
        private final Context context;
        private final int appWidgetId;
        private final List<RowEntry> rows = new ArrayList<>();

        MyDayRemoteViewsFactory(Context context, int appWidgetId) {
            this.context = context;
            this.appWidgetId = appWidgetId;
        }

        @Override
        public void onCreate() {
            loadRows();
        }

        @Override
        public void onDataSetChanged() {
            loadRows();
        }

        private void loadRows() {
            rows.clear();
            int dayOffset = WidgetDataStore.getDayOffset(context, appWidgetId);
            String dateStr = WidgetDataStore.dateStrForOffset(dayOffset);
            WidgetDataStore.WidgetSnapshot snapshot = WidgetDataStore.loadCached(context, dateStr);
            if (!snapshot.tasks.isEmpty()) {
                String prefix = dayOffset == 0 ? "TODAY'S SCHEDULE" : "SCHEDULE";
                rows.add(RowEntry.header(prefix + " (" + snapshot.tasks.size() + ")"));
                for (WidgetDataStore.TaskItem t : snapshot.tasks) {
                    rows.add(RowEntry.task(t));
                }
            }
            if (!snapshot.todos.isEmpty()) {
                rows.add(RowEntry.header("PENDING TO-DOS (" + snapshot.todos.size() + ")"));
                for (WidgetDataStore.TodoItem td : snapshot.todos) {
                    rows.add(RowEntry.todo(td));
                }
            }
        }

        @Override
        public void onDestroy() {
            rows.clear();
        }

        @Override
        public int getCount() {
            return rows.size();
        }

        @Override
        public RemoteViews getViewAt(int position) {
            if (position < 0 || position >= rows.size()) {
                return null;
            }
            RowEntry entry = rows.get(position);
            if (entry.type == RowEntry.TYPE_HEADER) {
                RemoteViews header = new RemoteViews(
                        context.getPackageName(), R.layout.widget_my_day_list_header);
                header.setTextViewText(R.id.list_header_text, entry.headerTitle);
                return header;
            }

            RemoteViews item = new RemoteViews(
                    context.getPackageName(), R.layout.widget_my_day_list_item);
            if (entry.type == RowEntry.TYPE_TASK && entry.task != null) {
                item.setViewVisibility(R.id.item_bar, View.VISIBLE);
                item.setViewVisibility(R.id.item_check_icon, View.GONE);
                item.setInt(R.id.item_bar, "setBackgroundColor",
                        WidgetHelper.accentColorFor(entry.task.color));
                item.setViewVisibility(R.id.item_time, View.VISIBLE);
                item.setTextViewText(
                        R.id.item_time,
                        WidgetHelper.formatTimeRange(entry.task.fromTime, entry.task.toTime));
                item.setTextViewText(R.id.item_title, entry.task.title);
            } else if (entry.todo != null) {
                item.setViewVisibility(R.id.item_bar, View.GONE);
                item.setViewVisibility(R.id.item_check_icon, View.VISIBLE);
                if (entry.todo.todoDate != null && !entry.todo.todoDate.isEmpty()) {
                    item.setViewVisibility(R.id.item_time, View.VISIBLE);
                    item.setTextViewText(R.id.item_time, entry.todo.todoDate);
                } else {
                    item.setViewVisibility(R.id.item_time, View.GONE);
                }
                item.setTextViewText(R.id.item_title, entry.todo.title);
            }

            item.setOnClickFillInIntent(R.id.list_item_root, new Intent());
            return item;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 2;
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public boolean hasStableIds() {
            return false;
        }
    }
}
