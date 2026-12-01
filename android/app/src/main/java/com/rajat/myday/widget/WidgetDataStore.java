package com.rajat.myday.widget;

import android.content.Context;
import android.content.SharedPreferences;
import com.rajat.myday.BuildConfig;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Fetches tasks for a given date and pending to-dos from Turso HTTP pipeline API
 * and caches snapshots per date in SharedPreferences for instant widget rendering.
 */
public final class WidgetDataStore {

    private static final String PREFS_NAME = "my_day_widget_prefs";
    private static final String KEY_SNAPSHOT_PREFIX = "snapshot_json_";
    private static final String KEY_OFFSET_PREFIX = "day_offset_";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 10000;

    private WidgetDataStore() {}

    public static final class TaskItem {
        public final long id;
        public final String title;
        public final String fromTime;
        public final String toTime;
        public final String color;

        public TaskItem(long id, String title, String fromTime, String toTime, String color) {
            this.id = id;
            this.title = title;
            this.fromTime = fromTime;
            this.toTime = toTime;
            this.color = color;
        }
    }

    public static final class TodoItem {
        public final long id;
        public final String title;
        public final String todoDate;

        public TodoItem(long id, String title, String todoDate) {
            this.id = id;
            this.title = title;
            this.todoDate = todoDate;
        }
    }

    public static final class WidgetSnapshot {
        public final String dateStr;
        public final List<TaskItem> tasks;
        public final List<TodoItem> todos;
        public final long updatedAtMillis;
        public final String error;

        public WidgetSnapshot(
                String dateStr,
                List<TaskItem> tasks,
                List<TodoItem> todos,
                long updatedAtMillis,
                String error) {
            this.dateStr = dateStr;
            this.tasks = tasks;
            this.todos = todos;
            this.updatedAtMillis = updatedAtMillis;
            this.error = error;
        }
    }

    public static String dateStrForOffset(int dayOffset) {
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, dayOffset);
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.getTime());
    }

    public static String todayDateStr() {
        return dateStrForOffset(0);
    }

    public static int getDayOffset(Context context, int appWidgetId) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getInt(KEY_OFFSET_PREFIX + appWidgetId, 0);
    }

    public static void setDayOffset(Context context, int appWidgetId, int offset) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putInt(KEY_OFFSET_PREFIX + appWidgetId, offset)
                .apply();
    }

    public static void clearDayOffset(Context context, int appWidgetId) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .remove(KEY_OFFSET_PREFIX + appWidgetId)
                .apply();
    }

    public static WidgetSnapshot loadCached(Context context) {
        return loadCached(context, todayDateStr());
    }

    public static WidgetSnapshot loadCached(Context context, String dateStr) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SNAPSHOT_PREFIX + dateStr, null);
        if (raw == null || raw.isEmpty()) {
            return new WidgetSnapshot(dateStr, new ArrayList<>(), new ArrayList<>(), 0L, null);
        }
        try {
            JSONObject obj = new JSONObject(raw);
            List<TaskItem> tasks = new ArrayList<>();
            JSONArray taskArr = obj.optJSONArray("tasks");
            if (taskArr != null) {
                for (int i = 0; i < taskArr.length(); i++) {
                    JSONObject t = taskArr.getJSONObject(i);
                    tasks.add(new TaskItem(
                            t.optLong("id", 0),
                            t.optString("title", ""),
                            t.optString("fromTime", ""),
                            t.optString("toTime", ""),
                            t.optString("color", "#e3f2fd")));
                }
            }
            List<TodoItem> todos = new ArrayList<>();
            JSONArray todoArr = obj.optJSONArray("todos");
            if (todoArr != null) {
                for (int i = 0; i < todoArr.length(); i++) {
                    JSONObject td = todoArr.getJSONObject(i);
                    todos.add(new TodoItem(
                            td.optLong("id", 0),
                            td.optString("title", ""),
                            td.optString("todoDate", "")));
                }
            }
            long updatedAt = obj.optLong("updatedAtMillis", 0L);
            return new WidgetSnapshot(dateStr, tasks, todos, updatedAt, null);
        } catch (Exception ignored) {
            return new WidgetSnapshot(dateStr, new ArrayList<>(), new ArrayList<>(), 0L, null);
        }
    }

    public static WidgetSnapshot fetchAndCacheToday(Context context) {
        return fetchAndCacheForDate(context, todayDateStr());
    }

    public static WidgetSnapshot fetchAndCacheForDate(Context context, String dateStr) {
        String baseUrl = BuildConfig.TURSO_HTTP_URL;
        String authToken = BuildConfig.TURSO_AUTH_TOKEN;

        if (baseUrl == null || baseUrl.isEmpty() || authToken == null || authToken.isEmpty()) {
            WidgetSnapshot cached = loadCached(context, dateStr);
            return new WidgetSnapshot(
                    dateStr, cached.tasks, cached.todos, cached.updatedAtMillis, "Missing Turso config");
        }

        HttpURLConnection conn = null;
        try {
            JSONObject reqBody = buildPipelineRequest(dateStr);
            URL url = new URL(baseUrl + "/v2/pipeline");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setDoOutput(true);
            conn.setRequestProperty("Authorization", "Bearer " + authToken);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");

            byte[] payload = reqBody.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }

            int status = conn.getResponseCode();
            if (status < 200 || status >= 300) {
                WidgetSnapshot cached = loadCached(context, dateStr);
                return new WidgetSnapshot(
                        dateStr, cached.tasks, cached.todos, cached.updatedAtMillis, "HTTP " + status);
            }

            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }

            JSONObject resp = new JSONObject(sb.toString());
            JSONArray results = resp.getJSONArray("results");

            List<TaskItem> tasks = parseTasks(results.getJSONObject(0));
            List<TodoItem> todos = parseTodos(results.getJSONObject(1));

            WidgetSnapshot snapshot = new WidgetSnapshot(
                    dateStr, tasks, todos, System.currentTimeMillis(), null);
            saveSnapshot(context, snapshot);
            return snapshot;
        } catch (Exception e) {
            WidgetSnapshot cached = loadCached(context, dateStr);
            return new WidgetSnapshot(
                    dateStr, cached.tasks, cached.todos, cached.updatedAtMillis, e.getMessage());
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static String addDaysToDateStr(String dateStr, int days) {
        try {
            SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Calendar cal = Calendar.getInstance();
            cal.setTime(fmt.parse(dateStr));
            cal.add(Calendar.DAY_OF_YEAR, days);
            return fmt.format(cal.getTime());
        } catch (Exception e) {
            return dateStrForOffset(days);
        }
    }

    private static JSONObject buildPipelineRequest(String dateStr) throws Exception {
        JSONObject taskArg = new JSONObject().put("type", "text").put("value", dateStr);
        JSONObject taskStmt = new JSONObject()
                .put("sql", "SELECT id, title, from_time, to_time, color FROM calendar_tasks "
                        + "WHERE task_date = ? AND (is_hidden IS NULL OR is_hidden = 0) "
                        + "ORDER BY from_time ASC")
                .put("args", new JSONArray().put(taskArg));

        String maxRecurringDateStr = addDaysToDateStr(dateStr, 3);
        JSONObject todoMaxDateArg = new JSONObject().put("type", "text").put("value", maxRecurringDateStr);
        JSONObject todoStmt = new JSONObject()
                .put("sql", "SELECT id, title, todo_date FROM todo_items "
                        + "WHERE completed = 0 "
                        + "AND ("
                        + "todo_date IS NULL "
                        + "OR todo_date = '' "
                        + "OR todo_date <= ? "
                        + "OR ((is_recurring IS NULL OR is_recurring = 0) "
                        + "AND (recurrence_type IS NULL OR recurrence_type = '' OR recurrence_type = 'none'))"
                        + ") "
                        + "ORDER BY CASE WHEN todo_date IS NULL OR todo_date = '' THEN 1 ELSE 0 END ASC, "
                        + "todo_date ASC, created_at DESC, id DESC LIMIT 30")
                .put("args", new JSONArray().put(todoMaxDateArg));

        JSONArray requests = new JSONArray()
                .put(new JSONObject().put("type", "execute").put("stmt", taskStmt))
                .put(new JSONObject().put("type", "execute").put("stmt", todoStmt))
                .put(new JSONObject().put("type", "close"));

        return new JSONObject().put("requests", requests);
    }

    private static List<TaskItem> parseTasks(JSONObject resultEntry) throws Exception {
        List<TaskItem> out = new ArrayList<>();
        JSONObject result = resultEntry.getJSONObject("response").getJSONObject("result");
        JSONArray rows = result.getJSONArray("rows");
        for (int i = 0; i < rows.length(); i++) {
            JSONArray row = rows.getJSONArray(i);
            long id = parseLongCell(row.getJSONObject(0));
            String title = parseStringCell(row.getJSONObject(1), "");
            String fromTime = parseStringCell(row.getJSONObject(2), "");
            String toTime = parseStringCell(row.getJSONObject(3), "");
            String color = parseStringCell(row.getJSONObject(4), "#e3f2fd");
            out.add(new TaskItem(id, title, fromTime, toTime, color));
        }
        return out;
    }

    private static List<TodoItem> parseTodos(JSONObject resultEntry) throws Exception {
        List<TodoItem> out = new ArrayList<>();
        JSONObject result = resultEntry.getJSONObject("response").getJSONObject("result");
        JSONArray rows = result.getJSONArray("rows");
        for (int i = 0; i < rows.length(); i++) {
            JSONArray row = rows.getJSONArray(i);
            long id = parseLongCell(row.getJSONObject(0));
            String title = parseStringCell(row.getJSONObject(1), "");
            String todoDate = parseStringCell(row.getJSONObject(2), "");
            out.add(new TodoItem(id, title, todoDate));
        }
        return out;
    }

    private static String parseStringCell(JSONObject cell, String fallback) {
        if (cell == null || "null".equals(cell.optString("type"))) {
            return fallback;
        }
        String val = cell.optString("value", fallback);
        return val == null ? fallback : val;
    }

    private static long parseLongCell(JSONObject cell) {
        if (cell == null || "null".equals(cell.optString("type"))) {
            return 0L;
        }
        try {
            return Long.parseLong(cell.optString("value", "0"));
        } catch (NumberFormatException e) {
            return 0L;
        }
    }

    private static void saveSnapshot(Context context, WidgetSnapshot snapshot) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("dateStr", snapshot.dateStr);
            obj.put("updatedAtMillis", snapshot.updatedAtMillis);

            JSONArray taskArr = new JSONArray();
            for (TaskItem t : snapshot.tasks) {
                taskArr.put(new JSONObject()
                        .put("id", t.id)
                        .put("title", t.title)
                        .put("fromTime", t.fromTime)
                        .put("toTime", t.toTime)
                        .put("color", t.color));
            }
            obj.put("tasks", taskArr);

            JSONArray todoArr = new JSONArray();
            for (TodoItem td : snapshot.todos) {
                todoArr.put(new JSONObject()
                        .put("id", td.id)
                        .put("title", td.title)
                        .put("todoDate", td.todoDate));
            }
            obj.put("todos", todoArr);

            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_SNAPSHOT_PREFIX + snapshot.dateStr, obj.toString())
                    .apply();
        } catch (Exception ignored) {
            // Best-effort cache write
        }
    }
}
