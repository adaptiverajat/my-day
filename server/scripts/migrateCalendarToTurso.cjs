require('dotenv').config();
const { initDatabase, formatDateOnly } = require('../db.cjs');
const { getTursoClient } = require('../tursoDb.cjs');

async function migrate() {
  const turso = await getTursoClient();
  console.log('Connected to Turso and ensured calendar_tasks & todo_items tables.');

  const mysqlPool = await initDatabase();
  if (!mysqlPool) {
    console.log('MySQL not available — skipping data copy. Turso tables are ready.');
    process.exit(0);
  }

  const [mysqlTasks] = await mysqlPool.query('SELECT * FROM calendar_tasks ORDER BY id ASC');
  const [mysqlTodos] = await mysqlPool.query('SELECT * FROM todo_items ORDER BY id ASC');
  console.log(`MySQL rows found -> calendar_tasks: ${mysqlTasks.length}, todo_items: ${mysqlTodos.length}`);

  if (mysqlTasks.length > 0) {
    await turso.batch(
      mysqlTasks.map((t) => ({
        sql: `INSERT OR IGNORE INTO calendar_tasks
          (id, title, description, task_date, from_time, to_time, is_recurring, recurrence_type, recurrence_end_date, parent_task_id, color, is_hidden, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          t.id,
          t.title,
          t.description ?? null,
          t.task_date ? formatDateOnly(t.task_date) : '',
          t.from_time,
          t.to_time,
          t.is_recurring ? 1 : 0,
          t.recurrence_type || 'none',
          t.recurrence_end_date ? formatDateOnly(t.recurrence_end_date) : null,
          t.parent_task_id ?? null,
          t.color || '#e3f2fd',
          t.is_hidden ? 1 : 0,
          t.created_at ? String(t.created_at) : null
        ]
      })),
      'write'
    );
  }

  if (mysqlTodos.length > 0) {
    await turso.batch(
      mysqlTodos.map((item) => ({
        sql: `INSERT OR IGNORE INTO todo_items
          (id, title, completed, todo_date, is_recurring, recurrence_type, recurrence_end_date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          item.id,
          item.title,
          item.completed ? 1 : 0,
          item.todo_date ? formatDateOnly(item.todo_date) : null,
          item.is_recurring ? 1 : 0,
          item.recurrence_type || 'none',
          item.recurrence_end_date ? formatDateOnly(item.recurrence_end_date) : null,
          item.created_at ? String(item.created_at) : null
        ]
      })),
      'write'
    );
  }

  const tursoTaskCount = await turso.execute('SELECT COUNT(*) AS cnt FROM calendar_tasks');
  const tursoTodoCount = await turso.execute('SELECT COUNT(*) AS cnt FROM todo_items');
  console.log(
    `Turso rows now -> calendar_tasks: ${tursoTaskCount.rows[0].cnt}, todo_items: ${tursoTodoCount.rows[0].cnt}`
  );
  process.exit(0);
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
