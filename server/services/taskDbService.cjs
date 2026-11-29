const { formatDateOnly } = require('../db.cjs');
const { getTursoClient } = require('../tursoDb.cjs');
const { generateRecurringDates } = require('./recurrenceService.cjs');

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
    is_hidden: Boolean(task.is_hidden)
  }));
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
    is_hidden
  } = taskData;

  const descVal = description ?? null;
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
        sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, color, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [title, descVal, dateStr, from_time, to_time, 1, recurrence_type, formattedEndDate, taskColor, hiddenVal]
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
    sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, color, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    args: [title, descVal, task_date, from_time, to_time, 0, 'none', taskColor, hiddenVal]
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
    is_hidden
  } = taskData;

  const descVal = description ?? null;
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
          sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, color, is_hidden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          args: [title, descVal, dateStr, from_time, to_time, 1, recurrence_type, formattedEndDate, taskColor, hiddenVal]
        })),
        'write'
      );
      return { message: `Regenerated ${dates.length} tasks with new recurrence pattern` };
    }

    const res = await turso.execute({
      sql: `UPDATE calendar_tasks SET title = ?, description = ?, from_time = ?, to_time = ?, is_recurring = ?, recurrence_type = ?, recurrence_end_date = ?, color = ?, is_hidden = ? ${whereClause}`,
      args: [title, descVal, from_time, to_time, recurringVal, recTypeVal, formattedEndDate, taskColor, hiddenVal, ...params]
    });
    return { affectedRows: res.rowsAffected };
  }

  const res = await turso.execute({
    sql: 'UPDATE calendar_tasks SET title = ?, description = ?, task_date = ?, from_time = ?, to_time = ?, is_recurring = ?, recurrence_type = ?, recurrence_end_date = ?, color = ?, is_hidden = ? WHERE id = ?',
    args: [title, descVal, task_date, from_time, to_time, recurringVal, recTypeVal, formattedEndDate, taskColor, hiddenVal, id]
  });
  return { affectedRows: res.rowsAffected };
};

module.exports = {
  fetchCalendarTasks,
  createCalendarTask,
  deleteCalendarTask,
  updateCalendarTask
};
