require('dotenv').config();
const { initDatabase, formatDateOnly } = require('../db.cjs');
const { getTursoClient } = require('../tursoDb.cjs');

async function migrate() {
  const turso = await getTursoClient();
  console.log('Connected to Turso and ensured lectures & lecture_player_state tables.');

  const mysqlPool = await initDatabase();
  if (!mysqlPool) {
    console.log('MySQL not available — skipping lectures copy.');
    process.exit(0);
  }

  const [rows] = await mysqlPool.query('SELECT * FROM lectures ORDER BY id ASC');
  console.log(`MySQL lectures found: ${rows.length}`);

  const chunkSize = 100;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    await turso.batch(
      chunk.map((r) => ({
        sql: `INSERT OR IGNORE INTO lectures
          (id, lecture_id, title, year, duration, duration_seconds, section_no, section, sub_section, status, scheduled_date, completed_date, notes, transcript, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          r.id,
          r.lecture_id ?? null,
          r.title,
          r.year ?? null,
          r.duration ?? null,
          r.duration_seconds ?? 0,
          r.section_no ?? null,
          r.section ?? null,
          r.sub_section ?? null,
          r.status || 'pending',
          r.scheduled_date ? formatDateOnly(r.scheduled_date) : null,
          r.completed_date ? formatDateOnly(r.completed_date) : null,
          r.notes ?? null,
          r.transcript ?? null,
          r.created_at ? String(r.created_at) : null,
          r.updated_at ? String(r.updated_at) : null
        ]
      })),
      'write'
    );
  }

  const cnt = await turso.execute('SELECT COUNT(*) AS cnt FROM lectures');
  console.log(`Turso lectures count now: ${cnt.rows[0].cnt}`);
  process.exit(0);
}

migrate().catch((err) => {
  console.error('Lectures migration failed:', err);
  process.exit(1);
});
