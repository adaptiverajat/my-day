import React, { useMemo } from 'react';
import { formatDateStr, parseLocalDate } from '../mobileCalendarApi';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function MobileMonthView({
  selectedDate,
  tasks,
  now,
  onSelectDay,
  onTaskClick
}) {
  const anchor = parseLocalDate(selectedDate);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const todayStr = formatDateStr(now);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + idx);
      return d;
    });
  }, [year, month]);

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      if (t.is_hidden) continue;
      if (!map[t.task_date]) map[t.task_date] = [];
      map[t.task_date].push(t);
    }
    return map;
  }, [tasks]);

  return (
    <div className="m-month-view">
      <div className="m-month-weekdays">
        {WEEKDAYS.map((w) => (
          <div key={w} className="m-month-weekday">
            {w}
          </div>
        ))}
      </div>

      <div className="m-month-grid">
        {cells.map((d) => {
          const ds = formatDateStr(d);
          const inMonth = d.getMonth() === month;
          const isToday = ds === todayStr;
          const isSelected = ds === selectedDate;
          const dayTasks = tasksByDate[ds] || [];

          return (
            <div
              key={ds}
              className={`m-month-cell ${inMonth ? '' : 'outside'} ${isToday ? 'today' : ''} ${
                isSelected ? 'selected' : ''
              }`}
              onClick={() => onSelectDay(ds)}
            >
              <span className="m-month-cell-num">{d.getDate()}</span>
              <div className="m-month-cell-events">
                {dayTasks.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="m-month-pill"
                    style={{ backgroundColor: t.color || '#e3f2fd' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTaskClick(t);
                    }}
                  >
                    {t.title}
                  </div>
                ))}
                {dayTasks.length > 3 && (
                  <span className="m-month-more">+{dayTasks.length - 3}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
