import React, { useMemo } from 'react';
import { formatDateStr, parseLocalDate } from '../mobileCalendarApi';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function MobileYearView({ selectedDate, tasks, now, onSelectMonth }) {
  const year = parseLocalDate(selectedDate).getFullYear();
  const todayStr = formatDateStr(now);

  const daysWithTasks = useMemo(() => {
    const set = new Set();
    for (const t of tasks) {
      if (!t.is_hidden) set.add(t.task_date);
    }
    return set;
  }, [tasks]);

  return (
    <div className="m-year-view">
      <div className="m-year-grid">
        {MONTHS.map((label, monthIdx) => {
          const firstDay = new Date(year, monthIdx, 1).getDay();
          const totalDays = new Date(year, monthIdx + 1, 0).getDate();
          const blanks = Array.from({ length: firstDay }, (_, i) => i);
          const days = Array.from({ length: totalDays }, (_, i) => i + 1);

          return (
            <button
              key={label}
              type="button"
              className="m-year-card"
              onClick={() => onSelectMonth(year, monthIdx)}
            >
              <div className="m-year-card-title">{label}</div>
              <div className="m-year-mini-weekdays">
                {DAY_INITIALS.map((d, i) => (
                  <span key={i}>{d}</span>
                ))}
              </div>
              <div className="m-year-mini-days">
                {blanks.map((b) => (
                  <span key={`b-${b}`} className="m-year-day empty" />
                ))}
                {days.map((dayNum) => {
                  const ds = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                  const isToday = ds === todayStr;
                  const hasTask = daysWithTasks.has(ds);
                  return (
                    <span
                      key={dayNum}
                      className={`m-year-day ${isToday ? 'today' : ''} ${hasTask ? 'has-task' : ''}`}
                    >
                      {dayNum}
                    </span>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
