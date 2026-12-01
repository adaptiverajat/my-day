const { formatDateOnly } = require('../db.cjs');
const { getTursoClient } = require('../tursoDb.cjs');
const { generateRecurringDates } = require('./recurrenceService.cjs');

function normalizeTag(tag) {
  if (typeof tag !== 'string') return null;
  const trimmed = tag.trim();
  return trimmed || null;
}

function toMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = String(timeStr).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

const fetchCalendarTasks = async (startDate, endDate) => {
  const turso = await getTursoClient();

  let sql = 'SELECT * FROM calendar_tasks';
  let args = [];

  if (startDate && endDate) {
    sql += ' WHERE task_date BETWEEN ? AND ? ORDER BY task_date, from_time';
    args = [startDate, endDate];
  } else {
    sql += ' ORDER BY task_date, from_time';
  }

  const rs = await turso.execute({ sql, args });
  return rs.rows.map((task) => ({
    ...task,
    task_date: task.task_date ? formatDateOnly(task.task_date) : task.task_date,
    tag: task.tag || '',
    is_hidden: Boolean(task.is_hidden)
  }));
};

const fetchDistinctTags = async () => {
  const turso = await getTursoClient();
  const rs = await turso.execute(
    "SELECT DISTINCT tag FROM calendar_tasks WHERE tag IS NOT NULL AND TRIM(tag) != '' ORDER BY LOWER(tag)"
  );
  return rs.rows.map((r) => r.tag);
};

const fetchTagHoursReport = async (startDate, endDate) => {
  const turso = await getTursoClient();
  const rs = await turso.execute({
    sql: 'SELECT id, title, task_date, from_time, to_time, tag, color, is_hidden FROM calendar_tasks WHERE task_date BETWEEN ? AND ? AND (is_hidden IS NULL OR is_hidden = 0) ORDER BY task_date, from_time',
    args: [startDate, endDate]
  });

  const groups = new Map();
  let totalMinutes = 0;
  let taggedMinutes = 0;

  for (const row of rs.rows) {
    const startMin = toMinutes(row.from_time);
    const endMin = toMinutes(row.to_time);
    const durationMin = Math.max(0, endMin - startMin);
    const tagLabel = normalizeTag(row.tag) || 'Untagged';

    totalMinutes += durationMin;
    if (tagLabel !== 'Untagged') taggedMinutes += durationMin;

    if (!groups.has(tagLabel)) {
      groups.set(tagLabel, {
        tag: tagLabel,
        minutes: 0,
        taskCount: 0,
        tasks: []
      });
    }
    const g = groups.get(tagLabel);
    g.minutes += durationMin;
    g.taskCount += 1;
    g.tasks.push({
      id: Number(row.id),
      title: row.title,
      task_date: row.task_date,
      from_time: row.from_time,
      to_time: row.to_time,
      durationMinutes: durationMin,
      color: row.color || '#e3f2fd'
    });
  }

  const breakdown = Array.from(groups.values())
    .map((g) => ({
      ...g,
      hours: Math.round((g.minutes / 60) * 100) / 100,
      percent: totalMinutes > 0 ? Math.round((g.minutes / totalMinutes) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.minutes - a.minutes);

  return {
    startDate,
    endDate,
    totalMinutes,
    totalHours: Math.round((totalMinutes / 60) * 100) / 100,
    taggedMinutes,
    taggedHours: Math.round((taggedMinutes / 60) * 100) / 100,
    taskCount: rs.rows.length,
    breakdown
  };
};

const createCalendarTask = async (taskData) => {
  const turso = await getTursoClient();

  const {
    title,
    description,
    task_date,
    from_time,
    to_time,
    is_recurring,
    recurrence_type,
    recurrence_end_date,
    color,
    tag,
    is_hidden
  } = taskData;

  const descVal = description ?? null;
  const tagVal = normalizeTag(tag);
  const formattedEndDate = recurrence_end_date
    ? recurrence_end_date.includes('T')
      ? recurrence_end_date.split('T')[0]
      : recurrence_end_date
    : null;
  const hiddenVal = is_hidden ? 1 : 0;
  const taskColor = color || '#e3f2fd';

  if (is_recurring && recurrence_type && recurrence_type !== 'none') {
    const dates = generateRecurringDates(task_date, recurrence_type, formattedEndDate);
    const results = await turso.batch(
      dates.map((dateStr) => ({
        sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, color, tag, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [
          title,
          descVal,
          dateStr,
          from_time,
          to_time,
          1,
          recurrence_type,
          formattedEndDate,
          taskColor,
          tagVal,
          hiddenVal
        ]
      })),
      'write'
    );

    const createdTasks = dates.map((dateStr, idx) => ({
      id: Number(results[idx]?.lastInsertRowid),
      date: dateStr
    }));

    return { tasks: createdTasks, message: `Created ${dates.length} recurring tasks` };
  }

  const res = await turso.execute({
    sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, color, tag, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    args: [title, descVal, task_date, from_time, to_time, 0, 'none', taskColor, tagVal, hiddenVal]
  });
  return { id: Number(res.lastInsertRowid) };
};

function buildSeriesWhere(task, includeFutureOnly) {
  const params = [task.title];
  let whereClause = 'WHERE title = ?';

  if (task.description === null || task.description === undefined) {
    whereClause += ' AND description IS NULL';
  } else {
    whereClause += ' AND description = ?';
    params.push(task.description);
  }

  if (includeFutureOnly) {
    whereClause += ' AND task_date >= ?';
    params.push(task.task_date);
  }

  return { whereClause, params };
}

const deleteCalendarTask = async (id, mode) => {
  const turso = await getTursoClient();

  if (mode === 'all' || mode === 'future') {
    const current = await turso.execute({
      sql: 'SELECT * FROM calendar_tasks WHERE id = ?',
      args: [id]
    });
    if (current.rows.length === 0) return { notFound: true };

    const { whereClause, params } = buildSeriesWhere(current.rows[0], mode === 'future');
    const res = await turso.execute({
      sql: `DELETE FROM calendar_tasks ${whereClause}`,
      args: params
    });
    return { affectedRows: res.rowsAffected };
  }

  const res = await turso.execute({
    sql: 'DELETE FROM calendar_tasks WHERE id = ?',
    args: [id]
  });
  return { affectedRows: res.rowsAffected };
};

const updateCalendarTask = async (id, taskData) => {
  const turso = await getTursoClient();

  const {
    title,
    description,
    task_date,
    from_time,
    to_time,
    editMode,
    is_recurring,
    recurrence_type,
    recurrence_end_date,
    color,
    tag,
    is_hidden
  } = taskData;

  const descVal = description ?? null;
  const tagVal = normalizeTag(tag);
  const formattedEndDate = recurrence_end_date
    ? recurrence_end_date.includes('T')
      ? recurrence_end_date.split('T')[0]
      : recurrence_end_date
    : null;
  const hiddenVal = is_hidden !== undefined ? (is_hidden ? 1 : 0) : 0;
  const recurringVal = is_recurring ? 1 : 0;
  const recTypeVal = recurrence_type || 'none';
  const taskColor = color || '#e3f2fd';

  if (editMode === 'all' || editMode === 'future') {
    const current = await turso.execute({
      sql: 'SELECT * FROM calendar_tasks WHERE id = ?',
      args: [id]
    });
    if (current.rows.length === 0) return { notFound: true };

    const task = current.rows[0];
    const { whereClause, params } = buildSeriesWhere(task, editMode === 'future');

    if (task.is_recurring && is_recurring && task.recurrence_type !== recurrence_type) {
      await turso.execute({ sql: `DELETE FROM calendar_tasks ${whereClause}`, args: params });
      const dates = generateRecurringDates(task_date, recurrence_type, formattedEndDate);
      await turso.batch(
        dates.map((dateStr) => ({
          sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, color, tag, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          args: [
            title,
            descVal,
            dateStr,
            from_time,
            to_time,
            1,
            recurrence_type,
            formattedEndDate,
            taskColor,
            tagVal,
            hiddenVal
          ]
        })),
        'write'
      );
      return { message: `Regenerated ${dates.length} tasks with new recurrence pattern` };
    }

    const res = await turso.execute({
      sql: `UPDATE calendar_tasks SET title = ?, description = ?, from_time = ?, to_time = ?, is_recurring = ?, recurrence_type = ?, recurrence_end_date = ?, color = ?, tag = ?, is_hidden = ? ${whereClause}`,
      args: [
        title,
        descVal,
        from_time,
        to_time,
        recurringVal,
        recTypeVal,
        formattedEndDate,
        taskColor,
        tagVal,
        hiddenVal,
        ...params
      ]
    });
    return { affectedRows: res.rowsAffected };
  }

  const res = await turso.execute({
    sql: 'UPDATE calendar_tasks SET title = ?, description = ?, task_date = ?, from_time = ?, to_time = ?, is_recurring = ?, recurrence_type = ?, recurrence_end_date = ?, color = ?, tag = ?, is_hidden = ? WHERE id = ?',
    args: [
      title,
      descVal,
      task_date,
      from_time,
      to_time,
      recurringVal,
      recTypeVal,
      formattedEndDate,
      taskColor,
      tagVal,
      hiddenVal,
      id
    ]
  });
  return { affectedRows: res.rowsAffected };
};

module.exports = {
  fetchCalendarTasks,
  fetchDistinctTags,
  fetchTagHoursReport,
  createCalendarTask,
  deleteCalendarTask,
  updateCalendarTask
};
