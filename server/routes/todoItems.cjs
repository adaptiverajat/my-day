const express = require('express');
const { formatDateOnly } = require('../db.cjs');
const { getTursoClient } = require('../tursoDb.cjs');
const { generateRecurringDates } = require('../services/recurrenceService.cjs');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const turso = await getTursoClient();
    const rs = await turso.execute('SELECT * FROM todo_items ORDER BY created_at DESC, id DESC');
    const items = rs.rows.map((row) => ({
      ...row,
      completed: Boolean(row.completed),
      is_recurring: Boolean(row.is_recurring),
      todo_date: row.todo_date ? formatDateOnly(row.todo_date) : null,
      recurrence_end_date: row.recurrence_end_date ? formatDateOnly(row.recurrence_end_date) : null
    }));
    res.json({ success: true, items });
  } catch (error) {
    console.error('Error fetching todo items:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const turso = await getTursoClient();

    const { title, todo_date, is_recurring, recurrence_type, recurrence_end_date } = req.body;
    const formattedDate = todo_date ? formatDateOnly(todo_date) : null;
    const formattedEndDate = recurrence_end_date ? formatDateOnly(recurrence_end_date) : null;

    if (formattedDate && is_recurring && recurrence_type && recurrence_type !== 'none') {
      const dates = generateRecurringDates(formattedDate, recurrence_type, formattedEndDate);
      const results = await turso.batch(
        dates.map((dateStr) => ({
          sql: 'INSERT INTO todo_items (title, completed, todo_date, is_recurring, recurrence_type, recurrence_end_date) VALUES (?, 0, ?, 1, ?, ?)',
          args: [title, dateStr, recurrence_type, formattedEndDate]
        })),
        'write'
      );
      const createdIds = results.map((r) => Number(r.lastInsertRowid));
      return res.json({ success: true, ids: createdIds, count: createdIds.length });
    }

    const result = await turso.execute({
      sql: 'INSERT INTO todo_items (title, completed, todo_date, is_recurring, recurrence_type, recurrence_end_date) VALUES (?, 0, ?, 0, ?, NULL)',
      args: [title, formattedDate, 'none']
    });
    res.json({ success: true, id: Number(result.lastInsertRowid) });
  } catch (error) {
    console.error('Error adding todo item:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const turso = await getTursoClient();

    const { id } = req.params;
    const { completed, title } = req.body;

    if (title !== undefined) {
      await turso.execute({
        sql: 'UPDATE todo_items SET title = ? WHERE id = ?',
        args: [title, id]
      });
    } else {
      await turso.execute({
        sql: 'UPDATE todo_items SET completed = ? WHERE id = ?',
        args: [completed ? 1 : 0, id]
      });
    }

    res.json({ success: true, message: 'Todo item updated successfully' });
  } catch (error) {
    console.error('Error updating todo item:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const turso = await getTursoClient();

    const { id } = req.params;
    await turso.execute({
      sql: 'DELETE FROM todo_items WHERE id = ?',
      args: [id]
    });
    res.json({ success: true, message: 'Todo item deleted successfully' });
  } catch (error) {
    console.error('Error deleting todo item:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
