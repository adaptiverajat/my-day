import { createClient } from '@libsql/client/web';

let client = null;

function getClient() {
  if (client) return client;
  const url = import.meta.env.VITE_TURSO_DATABASE_URL;
  const authToken = import.meta.env.VITE_TURSO_AUTH_TOKEN;
  if (!url || !authToken) {
    throw new Error('Missing Turso configuration (VITE_TURSO_DATABASE_URL / VITE_TURSO_AUTH_TOKEN)');
  }
  client = createClient({ url, authToken });
  return client;
}

export function formatDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr) {
  const [y, m, d] = String(dateStr).split('T')[0].split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function generateRecurringDates(taskDateStr, recurrenceType, recurrenceEndDateStr, maxTasks = 365) {
  const dates = [];
  const currentDate = parseLocalDate(taskDateStr);
  const endDate = recurrenceEndDateStr ? parseLocalDate(recurrenceEndDateStr) : new Date();
  if (!recurrenceEndDateStr) {
    endDate.setMonth(endDate.getMonth() + 12);
  }

  while (currentDate <= endDate && dates.length < maxTasks) {
    dates.push(formatDateStr(currentDate));
    switch (recurrenceType) {
      case 'daily':
        currentDate.setDate(currentDate.getDate() + 1);
        break;
      case 'weekly':
        currentDate.setDate(currentDate.getDate() + 7);
        break;
      case 'monthly':
        currentDate.setMonth(currentDate.getMonth() + 1);
        break;
      case 'yearly':
        currentDate.setFullYear(currentDate.getFullYear() + 1);
        break;
      default:
        return dates;
    }
  }
  return dates;
}

function buildSeriesWhere(task, includeFutureOnly) {
  const args = [task.title];
  let whereClause = 'WHERE title = ?';

  if (task.description === null || task.description === undefined) {
    whereClause += ' AND description IS NULL';
  } else {
    whereClause += ' AND description = ?';
    args.push(task.description);
  }

  if (includeFutureOnly) {
    whereClause += ' AND task_date >= ?';
    args.push(task.task_date);
  }

  return { whereClause, args };
}

export async function fetchTasksRange(startDate, endDate) {
  const turso = getClient();
  const rs = await turso.execute({
    sql: 'SELECT * FROM calendar_tasks WHERE task_date BETWEEN ? AND ? ORDER BY task_date, from_time',
    args: [startDate, endDate]
  });
  return rs.rows.map((row) => ({
    ...row,
    id: Number(row.id),
    is_recurring: Boolean(row.is_recurring),
    is_hidden: Boolean(row.is_hidden)
  }));
}

export async function createTask(taskData) {
  const turso = getClient();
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

  const descVal = description || '';
  const endVal = recurrence_end_date || null;
  const hiddenVal = is_hidden ? 1 : 0;
  const colorVal = color || '#e3f2fd';

  if (is_recurring && recurrence_type && recurrence_type !== 'none') {
    const dates = generateRecurringDates(task_date, recurrence_type, endVal);
    await turso.batch(
      dates.map((dateStr) => ({
        sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, color, is_hidden) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
        args: [title, descVal, dateStr, from_time, to_time, recurrence_type, endVal, colorVal, hiddenVal]
      })),
      'write'
    );
    return;
  }

  await turso.execute({
    sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, color, is_hidden) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)',
    args: [title, descVal, task_date, from_time, to_time, 'none', colorVal, hiddenVal]
  });
}

export async function updateTask(id, taskData, editMode = 'single') {
  const turso = getClient();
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

  const descVal = description || '';
  const endVal = recurrence_end_date || null;
  const hiddenVal = is_hidden ? 1 : 0;
  const recVal = is_recurring ? 1 : 0;
  const recType = recurrence_type || 'none';
  const colorVal = color || '#e3f2fd';

  if (editMode === 'all' || editMode === 'future') {
    const current = await turso.execute({
      sql: 'SELECT * FROM calendar_tasks WHERE id = ?',
      args: [id]
    });
    if (current.rows.length === 0) return;

    const task = current.rows[0];
    const { whereClause, args } = buildSeriesWhere(task, editMode === 'future');

    if (task.is_recurring && is_recurring && task.recurrence_type !== recType) {
      await turso.execute({ sql: `DELETE FROM calendar_tasks ${whereClause}`, args });
      const dates = generateRecurringDates(task_date, recType, endVal);
      await turso.batch(
        dates.map((dateStr) => ({
          sql: 'INSERT INTO calendar_tasks (title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, color, is_hidden) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
          args: [title, descVal, dateStr, from_time, to_time, recType, endVal, colorVal, hiddenVal]
        })),
        'write'
      );
      return;
    }

    await turso.execute({
      sql: `UPDATE calendar_tasks SET title = ?, description = ?, from_time = ?, to_time = ?, is_recurring = ?, recurrence_type = ?, recurrence_end_date = ?, color = ?, is_hidden = ? ${whereClause}`,
      args: [title, descVal, from_time, to_time, recVal, recType, endVal, colorVal, hiddenVal, ...args]
    });
    return;
  }

  await turso.execute({
    sql: 'UPDATE calendar_tasks SET title = ?, description = ?, task_date = ?, from_time = ?, to_time = ?, is_recurring = ?, recurrence_type = ?, recurrence_end_date = ?, color = ?, is_hidden = ? WHERE id = ?',
    args: [title, descVal, task_date, from_time, to_time, recVal, recType, endVal, colorVal, hiddenVal, id]
  });
}

export async function deleteTask(id, mode = 'single') {
  const turso = getClient();
  if (mode === 'all' || mode === 'future') {
    const current = await turso.execute({
      sql: 'SELECT * FROM calendar_tasks WHERE id = ?',
      args: [id]
    });
    if (current.rows.length === 0) return;
    const { whereClause, args } = buildSeriesWhere(current.rows[0], mode === 'future');
    await turso.execute({ sql: `DELETE FROM calendar_tasks ${whereClause}`, args });
    return;
  }

  await turso.execute({ sql: 'DELETE FROM calendar_tasks WHERE id = ?', args: [id] });
}

export async function fetchTodos() {
  const turso = getClient();
  const rs = await turso.execute('SELECT * FROM todo_items ORDER BY created_at DESC, id DESC');
  return rs.rows.map((row) => ({
    ...row,
    id: Number(row.id),
    completed: Boolean(row.completed),
    is_recurring: Boolean(row.is_recurring)
  }));
}

export async function createTodo({ title, todo_date }) {
  const turso = getClient();
  await turso.execute({
    sql: 'INSERT INTO todo_items (title, completed, todo_date, is_recurring, recurrence_type, recurrence_end_date) VALUES (?, 0, ?, 0, ?, NULL)',
    args: [title, todo_date || null, 'none']
  });
}

export async function toggleTodo(id, completed) {
  const turso = getClient();
  await turso.execute({
    sql: 'UPDATE todo_items SET completed = ? WHERE id = ?',
    args: [completed ? 1 : 0, id]
  });
}

export async function deleteTodo(id) {
  const turso = getClient();
  await turso.execute({
    sql: 'DELETE FROM todo_items WHERE id = ?',
    args: [id]
  });
}
