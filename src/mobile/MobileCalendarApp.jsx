import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  formatDateStr,
  parseLocalDate,
  fetchTasksRange,
  createTask,
  updateTask,
  deleteTask,
  fetchTodos,
  createTodo,
  toggleTodo,
  deleteTodo
} from './mobileCalendarApi';
import MobileDayView from './views/MobileDayView';
import MobileWeekView from './views/MobileWeekView';
import MobileMonthView from './views/MobileMonthView';
import MobileYearView from './views/MobileYearView';

const COLOR_OPTIONS = ['#e3f2fd', '#dcfce7', '#fef3c7', '#fce7f3', '#ede9fe', '#fee2e2', '#f1f5f9'];
const VIEW_OPTIONS = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' }
];

function getWeekDays(anchorDate) {
  const start = new Date(anchorDate);
  start.setDate(start.getDate() - start.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function getFetchRange(calendarView, selectedDate) {
  const anchor = parseLocalDate(selectedDate);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();

  if (calendarView === 'day') {
    return [selectedDate, selectedDate];
  }
  if (calendarView === 'week') {
    const days = getWeekDays(anchor);
    return [formatDateStr(days[0]), formatDateStr(days[6])];
  }
  if (calendarView === 'month') {
    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - first.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 41);
    return [formatDateStr(start), formatDateStr(end)];
  }
  return [`${year}-01-01`, `${year}-12-31`];
}

function formatTimeShort(t) {
  if (!t) return '';
  return String(t).slice(0, 5);
}

function addOneHour(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  const nextH = ((h || 0) + 1) % 24;
  return `${String(nextH).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`;
}

const EMPTY_FORM = {
  title: '',
  description: '',
  task_date: '',
  from_time: '09:00',
  to_time: '10:00',
  color: '#e3f2fd',
  is_recurring: false,
  recurrence_type: 'none',
  recurrence_end_date: ''
};

export default function MobileCalendarApp() {
  const [activeTab, setActiveTab] = useState('calendar');
  const [calendarView, setCalendarView] = useState('week');
  const [selectedDate, setSelectedDate] = useState(() => formatDateStr(new Date()));
  const [clock, setClock] = useState(() => new Date());
  const [tasks, setTasks] = useState([]);
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Task Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [seriesMode, setSeriesMode] = useState('single');
  const [saving, setSaving] = useState(false);

  // To-Do input state
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoDate, setNewTodoDate] = useState('');

  // Swipe tracking
  const touchStartRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const weekDays = useMemo(() => getWeekDays(parseLocalDate(selectedDate)), [selectedDate]);
  const [rangeStart, rangeEnd] = useMemo(
    () => getFetchRange(calendarView, selectedDate),
    [calendarView, selectedDate]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [taskRows, todoRows] = await Promise.all([
        fetchTasksRange(rangeStart, rangeEnd),
        fetchTodos()
      ]);
      setTasks(taskRows);
      setTodos(todoRows);
    } catch (err) {
      setError(err.message || 'Failed to sync with Turso');
    } finally {
      setLoading(false);
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const shiftPeriod = useCallback(
    (delta) => {
      const d = parseLocalDate(selectedDate);
      if (calendarView === 'day') {
        d.setDate(d.getDate() + delta);
      } else if (calendarView === 'week') {
        d.setDate(d.getDate() + delta * 7);
      } else if (calendarView === 'month') {
        d.setMonth(d.getMonth() + delta);
      } else {
        d.setFullYear(d.getFullYear() + delta);
      }
      setSelectedDate(formatDateStr(d));
    },
    [calendarView, selectedDate]
  );

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY
    };
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      shiftPeriod(dx < 0 ? 1 : -1);
    }
  };

  const openAddModal = (dateOverride, timeOverride) => {
    const startTime = timeOverride || '09:00';
    setEditingTask(null);
    setSeriesMode('single');
    setForm({
      ...EMPTY_FORM,
      task_date: dateOverride || selectedDate,
      from_time: startTime,
      to_time: addOneHour(startTime)
    });
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setSeriesMode('single');
    setForm({
      title: task.title || '',
      description: task.description || '',
      task_date: task.task_date || selectedDate,
      from_time: formatTimeShort(task.from_time) || '09:00',
      to_time: formatTimeShort(task.to_time) || '10:00',
      color: task.color || '#e3f2fd',
      is_recurring: Boolean(task.is_recurring),
      recurrence_type: task.recurrence_type || 'none',
      recurrence_end_date: task.recurrence_end_date || ''
    });
    setModalOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        from_time: form.from_time.length === 5 ? `${form.from_time}:00` : form.from_time,
        to_time: form.to_time.length === 5 ? `${form.to_time}:00` : form.to_time,
        is_recurring: form.recurrence_type !== 'none',
        is_hidden: editingTask ? editingTask.is_hidden : false
      };
      if (editingTask) {
        await updateTask(editingTask.id, payload, editingTask.is_recurring ? seriesMode : 'single');
      } else {
        await createTask(payload);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async (mode) => {
    if (!editingTask) return;
    setSaving(true);
    setError('');
    try {
      await deleteTask(editingTask.id, mode);
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete task');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (!newTodoTitle.trim()) return;
    try {
      await createTodo({ title: newTodoTitle.trim(), todo_date: newTodoDate || null });
      setNewTodoTitle('');
      setNewTodoDate('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to add to-do');
    }
  };

  const handleToggleTodo = async (item) => {
    try {
      setTodos((prev) =>
        prev.map((t) => (t.id === item.id ? { ...t, completed: !t.completed } : t))
      );
      await toggleTodo(item.id, !item.completed);
    } catch (err) {
      setError(err.message || 'Failed to update to-do');
      loadData();
    }
  };

  const handleDeleteTodo = async (id) => {
    try {
      setTodos((prev) => prev.filter((t) => t.id !== id));
      await deleteTodo(id);
    } catch (err) {
      setError(err.message || 'Failed to delete to-do');
      loadData();
    }
  };

  const todayStr = formatDateStr(new Date());
  const selectedObj = parseLocalDate(selectedDate);

  const periodLabel = useMemo(() => {
    if (calendarView === 'day') {
      return selectedObj.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    }
    if (calendarView === 'week') {
      const s = weekDays[0];
      const e = weekDays[6];
      const sLabel = s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const eLabel = e.toLocaleDateString('en-US', {
        month: s.getMonth() === e.getMonth() ? undefined : 'short',
        day: 'numeric',
        year: 'numeric'
      });
      return `${sLabel} – ${eLabel}`;
    }
    if (calendarView === 'month') {
      return selectedObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
    return String(selectedObj.getFullYear());
  }, [calendarView, selectedObj, weekDays]);

  const pendingTodos = todos.filter((t) => !t.completed);
  const completedTodos = todos.filter((t) => t.completed);

  return (
    <div className="m-app">
      <header className="m-header">
        <div className="m-header-left">
          <span className="m-logo">📅</span>
          <span className="m-title">My Day</span>
        </div>
        <div className="m-header-right">
          <span className="m-clock">
            {clock.toLocaleTimeString('en-US', {
              hour12: false,
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            })}
          </span>
          <button
            type="button"
            className="m-icon-btn"
            onClick={() => {
              setSelectedDate(todayStr);
              setActiveTab('calendar');
            }}
            title="Jump to current day"
          >
            Current
          </button>
          <button
            type="button"
            className="m-icon-btn"
            onClick={loadData}
            disabled={loading}
            title="Refresh"
          >
            {loading ? '…' : '↻'}
          </button>
        </div>
      </header>

      {error && <div className="m-error-banner">⚠️ {error}</div>}

      {activeTab === 'calendar' && (
        <main
          className="m-calendar-shell"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="m-cal-controls">
            <div className="m-view-tabs">
              {VIEW_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`m-view-tab ${calendarView === v.id ? 'active' : ''}`}
                  onClick={() => setCalendarView(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div className="m-period-bar">
              <button type="button" className="m-week-nav" onClick={() => shiftPeriod(-1)}>
                ‹
              </button>
              <label className="m-month-picker">
                <span>{periodLabel}</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                />
              </label>
              <button type="button" className="m-week-nav" onClick={() => shiftPeriod(1)}>
                ›
              </button>
            </div>
          </div>

          <div className="m-cal-body">
            {calendarView === 'day' && (
              <MobileDayView
                selectedDate={selectedDate}
                tasks={tasks}
                now={clock}
                onTaskClick={openEditModal}
                onSlotClick={(d, t) => openAddModal(d, t)}
              />
            )}

            {calendarView === 'week' && (
              <MobileWeekView
                weekDays={weekDays}
                selectedDate={selectedDate}
                tasks={tasks}
                now={clock}
                onSelectDay={(ds) => {
                  setSelectedDate(ds);
                  setCalendarView('day');
                }}
                onTaskClick={openEditModal}
                onSlotClick={(d, t) => openAddModal(d, t)}
              />
            )}

            {calendarView === 'month' && (
              <MobileMonthView
                selectedDate={selectedDate}
                tasks={tasks}
                now={clock}
                onSelectDay={(ds) => {
                  setSelectedDate(ds);
                  setCalendarView('day');
                }}
                onTaskClick={openEditModal}
              />
            )}

            {calendarView === 'year' && (
              <MobileYearView
                selectedDate={selectedDate}
                tasks={tasks}
                now={clock}
                onSelectMonth={(yr, mo) => {
                  setSelectedDate(`${yr}-${String(mo + 1).padStart(2, '0')}-01`);
                  setCalendarView('month');
                }}
              />
            )}
          </div>

          <button
            type="button"
            className="m-fab"
            onClick={() => openAddModal()}
            aria-label="Add Task"
          >
            +
          </button>
        </main>
      )}

      {activeTab === 'todo' && (
        <main className="m-main">
          <form className="m-todo-form" onSubmit={handleAddTodo}>
            <input
              type="text"
              className="m-input"
              placeholder="New to-do item..."
              value={newTodoTitle}
              onChange={(e) => setNewTodoTitle(e.target.value)}
            />
            <div className="m-todo-form-row">
              <input
                type="date"
                className="m-input m-todo-date-input"
                value={newTodoDate}
                onChange={(e) => setNewTodoDate(e.target.value)}
              />
              <button type="submit" className="m-btn-primary" disabled={!newTodoTitle.trim()}>
                Add
              </button>
            </div>
          </form>

          <section className="m-todo-section">
            <h3 className="m-section-title">Pending ({pendingTodos.length})</h3>
            {pendingTodos.length === 0 && <div className="m-empty-small">All caught up!</div>}
            {pendingTodos.map((item) => (
              <div key={item.id} className="m-todo-item">
                <button
                  type="button"
                  className="m-todo-check"
                  onClick={() => handleToggleTodo(item)}
                  aria-label="Mark completed"
                />
                <div className="m-todo-text">
                  <span>{item.title}</span>
                  {item.todo_date && <small>{item.todo_date}</small>}
                </div>
                <button
                  type="button"
                  className="m-todo-del"
                  onClick={() => handleDeleteTodo(item.id)}
                  aria-label="Delete"
                >
                  ✕
                </button>
              </div>
            ))}
          </section>

          {completedTodos.length > 0 && (
            <section className="m-todo-section">
              <h3 className="m-section-title">Completed ({completedTodos.length})</h3>
              {completedTodos.map((item) => (
                <div key={item.id} className="m-todo-item done">
                  <button
                    type="button"
                    className="m-todo-check checked"
                    onClick={() => handleToggleTodo(item)}
                    aria-label="Mark pending"
                  >
                    ✓
                  </button>
                  <div className="m-todo-text">
                    <span>{item.title}</span>
                    {item.todo_date && <small>{item.todo_date}</small>}
                  </div>
                  <button
                    type="button"
                    className="m-todo-del"
                    onClick={() => handleDeleteTodo(item.id)}
                    aria-label="Delete"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </section>
          )}
        </main>
      )}

      <nav className="m-bottom-nav">
        <button
          type="button"
          className={`m-nav-item ${activeTab === 'calendar' ? 'active' : ''}`}
          onClick={() => setActiveTab('calendar')}
        >
          <span>📅</span>
          <small>Calendar</small>
        </button>
        <button
          type="button"
          className={`m-nav-item ${activeTab === 'todo' ? 'active' : ''}`}
          onClick={() => setActiveTab('todo')}
        >
          <span>✅</span>
          <small>To-Do ({pendingTodos.length})</small>
        </button>
      </nav>

      {modalOpen && (
        <div className="m-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="m-modal" onClick={(e) => e.stopPropagation()}>
            <div className="m-modal-header">
              <h3>{editingTask ? 'Edit Task' : 'New Task'}</h3>
              <button type="button" className="m-close-x" onClick={() => setModalOpen(false)}>
                ✕
              </button>
            </div>

            <form className="m-modal-form" onSubmit={handleSaveTask}>
              <label className="m-field">
                <span>Title</span>
                <input
                  type="text"
                  className="m-input"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                  autoFocus
                />
              </label>

              <label className="m-field">
                <span>Description</span>
                <textarea
                  className="m-input"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>

              <div className="m-row-2">
                <label className="m-field">
                  <span>Date</span>
                  <input
                    type="date"
                    className="m-input"
                    value={form.task_date}
                    onChange={(e) => setForm({ ...form, task_date: e.target.value })}
                    required
                  />
                </label>
                <label className="m-field">
                  <span>Repeat</span>
                  <select
                    className="m-input"
                    value={form.recurrence_type}
                    onChange={(e) => setForm({ ...form, recurrence_type: e.target.value })}
                  >
                    <option value="none">None</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </label>
              </div>

              <div className="m-row-2">
                <label className="m-field">
                  <span>From</span>
                  <input
                    type="time"
                    className="m-input"
                    value={form.from_time}
                    onChange={(e) => setForm({ ...form, from_time: e.target.value })}
                    required
                  />
                </label>
                <label className="m-field">
                  <span>To</span>
                  <input
                    type="time"
                    className="m-input"
                    value={form.to_time}
                    onChange={(e) => setForm({ ...form, to_time: e.target.value })}
                    required
                  />
                </label>
              </div>

              {form.recurrence_type !== 'none' && (
                <label className="m-field">
                  <span>Repeat Until (optional)</span>
                  <input
                    type="date"
                    className="m-input"
                    value={form.recurrence_end_date}
                    onChange={(e) => setForm({ ...form, recurrence_end_date: e.target.value })}
                  />
                </label>
              )}

              <div className="m-field">
                <span>Color</span>
                <div className="m-color-row">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`m-color-swatch ${form.color === c ? 'active' : ''}`}
                      style={{ background: c }}
                      onClick={() => setForm({ ...form, color: c })}
                    />
                  ))}
                </div>
              </div>

              {editingTask?.is_recurring && (
                <div className="m-field">
                  <span>Apply changes to</span>
                  <select
                    className="m-input"
                    value={seriesMode}
                    onChange={(e) => setSeriesMode(e.target.value)}
                  >
                    <option value="single">This event only</option>
                    <option value="future">This & future events</option>
                    <option value="all">All events in series</option>
                  </select>
                </div>
              )}

              <div className="m-modal-actions">
                {editingTask && (
                  <button
                    type="button"
                    className="m-btn-danger"
                    disabled={saving}
                    onClick={() =>
                      handleDeleteTask(editingTask.is_recurring ? seriesMode : 'single')
                    }
                  >
                    Delete
                  </button>
                )}
                <button type="submit" className="m-btn-primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
