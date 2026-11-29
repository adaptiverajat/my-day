const { createClient } = require('@libsql/client');
require('dotenv').config();

let client = null;
let tablesReadyPromise = null;

function createTursoClient() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN must be set in .env');
  }

  return createClient({ url, authToken });
}

async function ensureCalendarTursoTables(turso) {
  await turso.execute(`
    CREATE TABLE IF NOT EXISTS calendar_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      task_date TEXT NOT NULL,
      from_time TEXT NOT NULL,
      to_time TEXT NOT NULL,
      is_recurring INTEGER DEFAULT 0,
      recurrence_type TEXT DEFAULT 'none',
      recurrence_end_date TEXT,
      parent_task_id INTEGER,
      color TEXT DEFAULT '#e3f2fd',
      is_hidden INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  await turso.execute(`
    CREATE TABLE IF NOT EXISTS todo_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      completed INTEGER DEFAULT 0,
      todo_date TEXT,
      is_recurring INTEGER DEFAULT 0,
      recurrence_type TEXT DEFAULT 'none',
      recurrence_end_date TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  await turso.execute(`
    CREATE INDEX IF NOT EXISTS idx_calendar_tasks_date ON calendar_tasks (task_date, from_time)
  `);
}

async function getTursoClient() {
  if (!client) {
    client = createTursoClient();
  }
  if (!tablesReadyPromise) {
    tablesReadyPromise = ensureCalendarTursoTables(client).catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  await tablesReadyPromise;
  return client;
}

module.exports = {
  getTursoClient,
  ensureCalendarTursoTables
};
